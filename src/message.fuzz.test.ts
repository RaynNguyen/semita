import * as fc from 'fast-check'
import { beforeEach, expect, test, vi } from 'vitest'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { isoOf } = await import('./data')
const { getState, reset, update } = await import('./state')
const { load } = await import('./store')
const { merge, place, readMessage, unplaced } = await import('./school')

// The extension passes on whatever a school wrote. One odd title must never make the whole week impossible to save.
let deep: unknown = 1
for (let i = 0; i < 50; i++) deep = { a: deep }
const wild = fc.oneof({ weight: 6, arbitrary: fc.constantFrom('AP Chemistry', 'Ceramics: Section 2', 'Ceramics', 'Lab report') }, { weight: 3, arbitrary: fc.constantFrom<unknown[]>('', 'constructor', '__proto__', 'toString', 'at', 'due', 'last_review', ' : ', ': x', '\u0000', '\u202Etest', '<img src=x onerror=alert(1)>', '化'.repeat(300), `${'a'.repeat(159)}😀`, 7, null, [], deep) }, fc.string({ unit: 'binary' }))
const maybe = <T,>(a: fc.Arbitrary<T>) => fc.option(a, { nil: undefined })
const work = fc.record({
  id: fc.oneof({ weight: 5, arbitrary: fc.tuple(fc.constantFrom('p', 's', 'm'), fc.nat(30)).map(([a, n]) => a + n) }, fc.constantFrom('p', 'x1', 'p1 ', '9'.repeat(30))),
  title: wild, course: wild, score: maybe(wild), group: maybe(wild), type: maybe(wild), time: maybe(fc.constantFrom('23:59', '99:99', '1')), flags: maybe(fc.array(wild, { maxLength: 8 })),
  due: fc.oneof({ weight: 5, arbitrary: fc.integer({ min: -30, max: 300 }).map((d) => isoOf(d)) }, fc.constantFrom('2027-02-30', '2027-13-01', '0000-00-00', '')),
  link: fc.constantFrom('/a', 'javascript:alert(1)', '//b.test/x', ...[199, 200, 201].map((n) => '/'.padEnd(n, 'a'))),
})
const list = <T,>(a: fc.Arbitrary<T>) => fc.oneof({ weight: 9, arbitrary: fc.array(a, { maxLength: 6 }) }, fc.constantFrom<never>(null as never, 'x' as never))
const term = fc.record({ term: wild, grade: fc.oneof(wild, fc.constantFrom('A 95', 'B-')) })
const site = fc.record({
  site: fc.constantFrom('https://school.test', 'http://school.test', 'x', null), who: fc.constantFrom('aa11', '', 5), name: wild, at: fc.constantFrom<unknown[]>(1000, 1000, 1000, null, '1'), state: fc.constantFrom('ok', 'signedOut', 'x'), missed: list(wild),
  courses: list(fc.record({ name: wild, grade: maybe(wild), teacher: maybe(wild), email: maybe(fc.constantFrom('a@b.test', 'a b@c', 'x')), terms: maybe(list(term)) })),
  work: list(work), history: list(fc.record({ course: wild, grade: wild, date: maybe(wild) })),
  materials: maybe(fc.dictionary(fc.constantFrom('at', 'due', '__proto__', '1'), fc.record({ items: list(work) }))),
})
const message = fc.record({ version: fc.oneof({ weight: 12, arbitrary: fc.constant<unknown>(1) }, fc.constantFrom<unknown[]>(0, 2, '1', null, undefined)), schoology: maybe(site), powerschool: maybe(site) }).map((m) => JSON.parse(JSON.stringify(m)) as { version: unknown })

/** Postgres refuses these two inside jsonb. */
const storable = (v: unknown): boolean => typeof v === 'string' ? !/[\0\p{Cs}]/u.test(v) : !v || typeof v !== 'object' || Object.entries(v).every(([k, x]) => storable(k) && storable(x))
beforeEach(() => { box.clear(); reset() })

function use(m: { version: unknown }, choices: ('skip' | 'new' | 'chem')[]) {
  box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], ready: true })
  const r = readMessage(m)
  if (m.version !== 1) { expect(r).toBeNull(); return }
  for (const from of ['schoology', 'powerschool'] as const) expect(r!.courses.filter((c) => c.from === from).length).toBeLessThanOrEqual(40)
  for (const mine of [true, false]) expect(r!.work.filter((w) => (w.id[0] === 'p') === mine).length).toBeLessThanOrEqual(mine ? 900 : 1800)
  expect(r!.history.length).toBeLessThanOrEqual(240)
  for (const w of r!.work) { expect(w.id).toMatch(/^[spm]\d+$/); expect(w.link ?? 'https://').toMatch(/^https:\/\//) }
  for (const c of r!.courses) expect(c.email ?? 'a@b').toMatch(/^[^@\s]+@[^@\s]+$/)
  const waiting = unplaced(getState(), r!)
  let placed
  try { placed = place(getState(), waiting, Object.fromEntries(waiting.map((w, i) => [w.name, choices[i % choices.length]]))) } catch (e) {
    expect((e as Error).message).toMatch(/is already in your list\.$|^Your list is full\./)
    return
  }
  update(placed); update(merge(getState(), r!))
  expect(JSON.parse(JSON.stringify(load())), 'the week was not saved').toEqual(JSON.parse(JSON.stringify(getState())))
  expect(storable(getState())).toBe(true)
}
const choices = fc.array(fc.constantFrom('skip' as const, 'new' as const, 'chem' as const), { minLength: 1, maxLength: 5 })
test('any message from the extension is refused, or gives a week that saves', async () => {
  await fc.assert(fc.property(message, choices, use), { numRuns: Number(process.env.RUNS ?? 400) })
}, 60_000)
test('a very long message is cut to size and still saves', () => {
  const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))
  const big = (p: string) => ({ site: 'https://school.test', who: 'aa11', at: 1000, state: 'ok', courses: many(41, (i) => ({ name: `Class ${p}${i}` })), work: many(901, (i) => ({ id: p + i, title: `Work ${i}`, course: `Class ${p}${i % 41}`, due: isoOf(i % 300) })), history: many(121, (i) => ({ course: `Old ${i}`, grade: 'A' })) })
  const start = performance.now()
  use({ version: 1, schoology: big('s'), powerschool: big('p') } as { version: unknown }, ['skip'])
  expect(getState().school!.work).toHaveLength(1800)
  expect(performance.now() - start).toBeLessThan(5000)
})
