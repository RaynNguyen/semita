import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterAll, expect, test, vi } from 'vitest'
import { connect } from './connect'

// What the app may ask the local helper, and the shape of every answer.
const dir = mkdtempSync(join(tmpdir(), 'semita-')), links = join(dir, 'connections.json')
process.env.SEMITA_CONNECTIONS = links
process.env.SEMITA_TOOLS = join(dir, 'tools.json') // without this the server would open the private list
writeFileSync(process.env.SEMITA_TOOLS, '{}')
let google = () => new Response('BEGIN:VCALENDAR')
vi.stubGlobal('fetch', async () => google())
afterAll(() => { rmSync(dir, { recursive: true }); vi.unstubAllGlobals() })

type Handler = (req: unknown, res: unknown) => Promise<void>
let handler: Handler
;(connect.configureServer as (s: unknown) => void)({ middlewares: { use: (_: string, f: Handler) => { handler = f } } })

async function ask(method: string, url: string, body = '', headers: Record<string, string> = { 'sec-fetch-site': 'same-origin', host: 'localhost:5192' }) {
  const sent: Record<string, string> = {}
  const res = { statusCode: 0, setHeader: (k: string, v: string) => { sent[k] = v }, text: '', end(t: string) { this.text = t } }
  await handler(Object.assign(Readable.from(body ? [body] : []), { method, url, headers }), res)
  expect(sent).toEqual({ 'content-type': 'application/json', 'cache-control': 'no-store' })
  return [res.statusCode, JSON.parse(res.text)]
}
const link = 'https://calendar.google.com/calendar/ical/student-a/private-x/basic.ics'
const error = expect.objectContaining({ error: expect.any(String) })

test('only this page on this computer is answered, and a refused request writes nothing', async () => {
  for (const headers of [{ host: 'localhost' }, { host: 'localhost', 'sec-fetch-site': 'cross-site' }, { host: 'localhost', 'sec-fetch-site': 'same-site' }, { host: 'localhost.evil.test', 'sec-fetch-site': 'same-origin' }])
    expect(await ask('POST', '/google', link, headers)).toEqual([403, error])
  expect(existsSync(links)).toBe(false)
})

test('a link is saved only when it works, and unknown names are not found', async () => {
  expect(await ask('GET', '/google')).toEqual([404, { error: 'Not connected.' }])
  for (const url of ['/nothing', '/toString']) expect(await ask('GET', url)).toEqual([404, { error: 'Not found.' }])
  google = () => new Response('', { status: 500 })
  expect(await ask('POST', '/google', link)).toEqual([502, error])
  expect(existsSync(links)).toBe(false)
  google = () => new Response('BEGIN:VCALENDAR')
  expect(await ask('POST', '/google', link)).toEqual([200, { text: 'BEGIN:VCALENDAR' }])
  expect(await ask('GET', '/')).toEqual([200, ['google']])
  expect(await ask('DELETE', '/google')).toEqual([200, true])
  expect(JSON.parse(readFileSync(links, 'utf8'))).toEqual({})
})

test('a damaged list answers with an error, and delete everything still clears it', async () => {
  writeFileSync(links, '{ damaged')
  expect(await ask('DELETE', '/google')).toEqual([502, error])
  expect(readFileSync(links, 'utf8')).toBe('{ damaged')
  expect(await ask('DELETE', '/')).toEqual([200, true])
  expect(readFileSync(links, 'utf8')).toBe('{}')
})
