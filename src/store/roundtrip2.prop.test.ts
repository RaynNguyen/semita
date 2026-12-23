import * as fc from 'fast-check'
import { afterAll, expect, test, vi } from 'vitest'
import { reversed } from '../cloud.fake'
import { nextReview } from '../engine/learning'
import { exportAll, importAll, key, load, save, type Snapshot } from './index'

const data = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
afterAll(() => vi.unstubAllGlobals())

const course = fc.constantFrom('chem' as const, 'stats' as const, 'c1' as const)
// Names a student or a school can give. The three date field names are the ones the reader treats specially.
const name = fc.oneof(fc.constantFrom('due', 'at', 'last_review'), fc.string({ maxLength: 8 }).filter((s) => s !== '__proto__'))
const names = <T,>(value: fc.Arbitrary<T>) => fc.dictionary(name, value, { maxKeys: 4 })
const date = fc.date({ min: new Date('2026-01-01'), max: new Date('2028-01-01'), noInvalidDate: true })
const time = { day: fc.nat(6), start: fc.nat(1439), dur: fc.integer({ min: 1, max: 1440 }) }
const card = fc.tuple(fc.boolean(), date).map(([correct, at]) => nextReview({ correct, sure: true }, at))
const week: fc.Arbitrary<Snapshot> = fc.record({
  plan: fc.array(fc.record({ id: fc.uuid(), title: name, course, ...time, why: name }, { requiredKeys: ['id', 'title', 'course', 'day', 'start', 'dur'] }), { maxLength: 3 }),
  answers: fc.array(fc.record({ correct: fc.boolean(), sure: fc.boolean(), at: date, q: name }, { requiredKeys: ['correct', 'sure'] }), { maxLength: 3 }),
  cards: names(card),
  history: fc.array(fc.record({ day: fc.integer({ min: -30, max: 6 }), start: fc.nat(1439), done: fc.boolean() }), { maxLength: 3 }),
  blocked: fc.uniqueArray(fc.nat(6)),
  deadlines: fc.array(fc.record({ day: fc.integer({ min: -40, max: 365 }), title: name, course }), { maxLength: 3 }),
  mastery: names(fc.integer({ min: 0, max: 100 }).map((n) => n / 100)),
  testDay: fc.integer({ min: 0, max: 365 }), ready: fc.boolean(), startPlan: fc.boolean(), explain: fc.constantFrom('text' as const, 'diagram' as const),
  events: fc.array(fc.record({ title: name, ...time }), { maxLength: 3 }),
  picks: names(fc.constantFrom('skip' as const, 'chem' as const)),
  grades: fc.record({ chem: name }, { requiredKeys: [] }),
  courses: fc.constant([{ id: 'c1' as const, name: 'due' }]),
  topics: names(fc.record({ notes: name, known: fc.boolean(), card }, { requiredKeys: [] })),
  markers: names(name), aps: fc.array(name, { maxLength: 3 }), later: fc.array(name, { maxLength: 3 }),
  school: fc.record({ who: names(name), at: names(fc.nat()), from: names(name), courses: fc.constant([]), work: fc.array(fc.record({ id: name, title: name, course: name }), { maxLength: 2 }), history: fc.array(fc.record({ course: name, grade: name }), { maxLength: 2 }) }),
  weekStart: fc.constant('2027-01-11'),
}, { requiredKeys: ['plan', 'answers', 'cards', 'history', 'blocked', 'deadlines', 'mastery', 'testDay', 'ready', 'startPlan', 'explain'] })

// A field that is missing and one that is undefined are the same week.
const same = (a: unknown, b: unknown) => expect(a).toEqual(b)

test('a saved week opens as the same week, from a backup file and with its keys in another order', async () => {
  await fc.assert(fc.asyncProperty(week, async (w) => {
    data.clear()
    save(w)
    const first = load()!
    same(first, w)
    save(first)
    const text = exportAll()
    save(load()!)
    expect(data.get(key), 'saving again changes nothing').toBe(text)
    data.clear()
    importAll(text)
    expect(data.get(key)).toBe(text)
    importAll(JSON.stringify(reversed(JSON.parse(text))))
    same(load(), w)
  }), { numRuns: Number(process.env.RUNS ?? 300) })
}, 50_000)
