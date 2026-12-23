import { expect, test, vi } from 'vitest'
import parse from '../extension/parse.js?raw'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { isoOf, TODAY } = await import('./data')
const { getState, reset, update } = await import('./state')
const { merge, readMessage } = await import('./school')

// The most one read can bring, from a student in many courses. The limits are wide: other programs run on this computer too.
const work = (letter: string, n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: letter + (from + i), title: `${letter} work ${from + i}`, course: 'AP Chemistry', due: isoOf(TODAY + 1 + ((from + i) % 200)) }))
const site = (more: object) => ({ site: 'https://school.test', who: 'aa', at: 1000, state: 'ok', courses: [{ name: 'AP Chemistry' }], ...more })
const message = (rows: number, courses: number) => ({ version: 1, ...Object.fromEntries((['schoology', 'powerschool'] as const).map((s) => [s, site({
  work: work(s[0], rows), materials: Object.fromEntries(Array.from({ length: courses }, (_, c) => [c, { items: work(s[0], 200, 10_000 + c * 200) }])),
})])) })
const time = (f: () => unknown) => [0, 1, 2].map(() => { const t = performance.now(); f(); return performance.now() - t }).sort((a, b) => a - b)[1]
const fresh = (more: object = {}) => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true, ...more }) }

test('ten times the school data takes about ten times as long to take in, and 900 items a site are kept', () => {
  const small = message(300, 4), big = message(3000, 40)
  const read = readMessage(big)!
  expect(read.work).toHaveLength(1800)
  expect(new Set(read.work.map((w) => w.id)).size).toBe(1800)
  const t = [time(() => readMessage(small)), time(() => readMessage(big))]
  console.log(`readMessage: ${t.map((x) => x.toFixed(1))} ms`)
  expect(t[1]).toBeLessThan(Math.max(t[0], 2) * 40)
}, 50_000)

test('a full read goes into an empty week, and again, and next to 900 items typed by hand, in a few seconds', () => {
  const read = readMessage(message(3000, 0))!
  fresh()
  const first = time(() => merge(getState(), read))
  update(merge(getState(), read))
  expect(getState().deadlines).toHaveLength(1800)
  expect(new Set(getState().deadlines.map((d) => d.src)).size).toBe(1800)
  const again = time(() => merge(getState(), read))
  fresh({ deadlines: Array.from({ length: 900 }, (_, i) => ({ day: TODAY + 1 + (i % 200), title: `Mine ${i}`, course: 'chem', done: true })) })
  const typed = time(() => merge(getState(), read))
  console.log(`merge: empty week ${first.toFixed(0)} ms, same read again ${again.toFixed(0)} ms, beside 900 typed items ${typed.toFixed(0)} ms`)
  expect(Math.max(first, again, typed)).toBeLessThan(8000)
}, 50_000)

test('a very long PowerSchool course is read in under a second', () => {
  ;(0, eval)(parse)
  const P = (globalThis as unknown as { SemitaParse: { powerSchoolWork(json: unknown, course: string): unknown[] } }).SemitaParse
  const json = Array.from({ length: 5000 }, (_, i) => ({ assignmentid: i, _assignmentsections: [{ name: 'Quiz ' + i, duedate: '2027-01-14', totalpointvalue: 20, _assignmentscores: [{ scorepoints: 1 }] }] }))
  expect(P.powerSchoolWork(json, 'x')).toHaveLength(5000)
  expect(time(() => P.powerSchoolWork(json, 'x'))).toBeLessThan(1000)
})
