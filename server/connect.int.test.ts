import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterAll, expect, test, vi } from 'vitest'
import { disconnect, disconnectAll, sync, useConnections } from '../src/links'
import { getState, update } from '../src/state'
import { load } from '../src/store'
import { connect } from './connect'

// The student's side of the app joined to the real local routes. Only Google and the school tool are made up.
const memory = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } } as Storage
vi.mock('react', async (actual) => ({ ...await actual<object>(), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }))

const dir = mkdtempSync(join(tmpdir(), 'semita-')), links = join(dir, 'connections.json'), tool = join(dir, 'work.md'), grades = join(dir, 'grades.md')
process.env.SEMITA_CONNECTIONS = links
process.env.SEMITA_TOOLS = join(dir, 'tools.json') // without this the server would open the private list
writeFileSync(process.env.SEMITA_TOOLS, JSON.stringify({ schoology: { run: [process.execPath, '-e', ''], cwd: dir, file: tool }, powerschool: { run: [process.execPath, '-e', ''], cwd: dir, file: grades } }))
afterAll(() => { rmSync(dir, { recursive: true }); vi.unstubAllGlobals() })

type Handler = (req: unknown, res: unknown) => Promise<void>
let handler: Handler
;(connect.configureServer as (s: unknown) => void)({ middlewares: { use: (_: string, f: Handler) => { handler = f } } })

const link = 'https://calendar.google.com/calendar/ical/student-a/private-x/basic.ics'
const football = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:f\nSUMMARY:Football\nDTSTART:20270112T160000\nDTEND:20270112T180000\nEND:VEVENT\nEND:VCALENDAR'
let google = () => new Response(football), up = true
vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
  if (String(url).startsWith('https://calendar.google.com/')) return google()
  if (!String(url).startsWith('/connect') || !up) throw new TypeError('offline')
  const req = Object.assign(Readable.from(init?.body ? [String(init.body)] : []), { method: init?.method ?? 'GET', url: String(url).slice('/connect'.length) || '/', headers: { 'sec-fetch-site': 'same-origin', host: 'localhost:5192' } })
  const res = { statusCode: 0, setHeader: () => {}, text: '', end(t: string) { this.text = t } }
  await handler(req, res)
  return new Response(res.text, { status: res.statusCode })
})

const titles = () => getState().events!.map((e) => e.title)

test('a calendar link moves study time out of the way, survives a refusal and can be taken back', async () => {
  update({ events: [{ title: 'Busy', own: true, day: 3, start: 1320, dur: 60 }] })
  await sync('google', link)
  expect(useConnections().google).toMatchObject({ on: true, busy: false, note: '1 session moved to make room.' })
  expect(titles()).toEqual(['Busy', 'Football'])
  expect(getState().plan.filter((s) => s.day === 1 && s.start < 1080 && s.start + s.dur > 960)).toEqual([])
  expect(JSON.parse(readFileSync(links, 'utf8'))).toEqual({ google: link })

  const before = JSON.stringify(getState())
  google = () => new Response('', { status: 403 })
  await sync('google')
  expect(useConnections().google).toMatchObject({ busy: false, error: expect.stringContaining('403') })
  expect(JSON.stringify(getState())).toBe(before)

  await disconnect()
  expect(titles()).toEqual(['Busy'])
  expect(JSON.parse(readFileSync(links, 'utf8'))).toEqual({})
})

test('when the helper does not answer, delete everything says so', async () => {
  up = false
  await expect(disconnectAll()).rejects.toThrow('did not answer')
  up = true
  await expect(disconnectAll()).resolves.toBeUndefined()
})

test('school work arrives from the tool’s file, and a line that cannot be read is counted', async () => {
  writeFileSync(tool, '## 2027-01-14\n- 08:00 **Chemistry worksheet**\n- something else\n')
  const before = getState().deadlines.length
  await sync('schoology')
  expect(useConnections().schoology).toMatchObject({ on: true, note: '1 item could not be read.' })
  expect(getState().deadlines).toHaveLength(before + 1)
  expect(load()!.deadlines.at(-1)).toMatchObject({ title: 'Chemistry worksheet', course: 'chem', day: 3 })
})

test('running the grades tool brings the newest grade', async () => {
  writeFileSync(grades, '- **AP Chemistry** — Q1 90 | Q2 93\n')
  await sync('powerschool', '')
  expect(getState().grades).toEqual({ chem: '93 (Q2)' })
})

test('an impossible date in the tool’s file does not stop later changes being saved', async () => {
  writeFileSync(tool, '## 2027-13-45\n- 08:00 **Chemistry lab**\n')
  await sync('schoology')
  update({ blocked: [2] })
  expect(load()!.blocked).toEqual([2])
})
