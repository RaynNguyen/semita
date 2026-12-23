import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import { dropDeadline } from './applyEmail'
import { setCourses } from './data'
import { groupsOf, sessionOf } from './due'
import saves from './old-saves.fixture.json'
import { isDone, nextTest } from './progress'
import { exportAll, importAll, key, load, save, type Snapshot } from './store'
import { classes, firstStep, testsFor } from './topics'

// A backup that was edited or damaged, field by field, so it gets past the JSON reader and reaches the field rules.
const data = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
const good = JSON.stringify((saves as unknown as { name: string; save: object }[]).find((s) => s.name === 'school')!.save)

type Path = (string | number)[]
const paths = (v: unknown, at: Path = []): Path[] => v && typeof v === 'object'
  ? Object.entries(v).flatMap(([k, x]) => { const p = [...at, Array.isArray(v) ? Number(k) : k]; return [p, ...paths(x, p)] }) : []
const odd = fc.constantFrom<unknown>(null, true, -1, 0.5, 1e20, '', 'x', [], {}, '2027-02-31', '2027-01-11T09:00:00.000Z', 'x'.repeat(10_000))
const edit = fc.record({ path: fc.constantFrom(...paths(JSON.parse(good))), how: fc.constantFrom('delete', 'twice', 'replace', 'add'), value: odd, name: fc.constantFrom('at', 'due', 'last_review', '__proto__') })
function damage(edits: (typeof edit extends fc.Arbitrary<infer T> ? T : never)[]) {
  const root = JSON.parse(good)
  for (const { path, how, value, name } of edits) {
    const last = path.at(-1)!, parent = path.slice(0, -1).reduce((o, k) => o?.[k], root)
    if (!parent || typeof parent !== 'object') continue
    // A huge day has its own test below.
    const put = value === 1e20 && (last === 'day' || last === 'testDay') ? 1 : value
    if (how === 'replace') parent[last] = put
    else if (how === 'add') Object.defineProperty(parent, name, { value: put, enumerable: true, writable: true, configurable: true })
    else if (Array.isArray(parent)) parent.splice(last as number, how === 'delete' ? 1 : 0, ...(how === 'twice' ? [parent[last as number]] : []))
    else if (how === 'delete') delete parent[last]
  }
  return JSON.stringify(root)
}

/** What the screens do with a week they have just opened. */
function show(s: Snapshot) {
  setCourses(s.courses)
  groupsOf(s.deadlines); nextTest(s); firstStep(s)
  for (const c of classes(s)) testsFor(s, c)
  for (const d of s.deadlines) { sessionOf(s, d); dropDeadline(s, d) }
  for (const x of s.plan) isDone(s, x)
}

function check(text: string) {
  data.clear()
  importAll(good)
  const before = data.get(key)
  try { importAll(text) } catch (e) {
    expect((e as Error).message).toMatch(/^(Semita save contains|Unsupported Semita|Corrupt Semita)/)
    expect(data.get(key)).toBe(before)
    return
  }
  const opened = load()!
  save(opened)
  expect(load()).toEqual(opened)
  expect(exportAll()).not.toBe('null')
  expect(opened.blocked.every((d) => d >= 0 && d <= 6) && opened.plan.every((s) => s.dur >= 1)).toBe(true)
  show(opened)
}

test('a damaged backup is refused whole, or opens and works', async () => {
  check(good)
  for (const text of ['', 'null', '[]', 'true', '{}', good.replace('"version":1', '"version":0'), good.replace('"version":1', '"version":2'), good.replace('"version":1', '"version":"1"'), '['.repeat(100_000)]) check(text)
  await fc.assert(fc.asyncProperty(fc.array(edit, { minLength: 1, maxLength: 2 }), async (edits) => check(damage(edits))), { numRuns: Number(process.env.RUNS ?? 1500) })
}, 50_000)

test('a backup with a date no calendar has is refused', () => {
  const week = JSON.parse(good)
  week.deadlines = [{ day: 1e20, title: 'Lab', course: 'chem' }]
  expect(() => importAll(JSON.stringify(week))).toThrow('Corrupt')
})
