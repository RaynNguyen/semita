import { expect, test, vi } from 'vitest'
// A signed-in student, on a Monday at 4 PM.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 0, 11, 16)) })
vi.mock('./mode', () => ({ ACCOUNT: true, REAL: true }))
import { matchesDeadline, planTime, planTopics, refusal, squeezeWeek } from './busy'
import { addCourse, LAST_DATE_DAY, setCourses, type Taken } from './data'
import { sessionOf } from './due'
import type { Study } from './engine/types'
import { nextTest, practiceSkill } from './progress'
import type { Snapshot } from './store'
import { classes, firstStep, makeTest, testsFor, topicOfSkill } from './topics'

const base = (patch: Partial<Snapshot> = {}): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, courses: [], testDay: LAST_DATE_DAY, ready: true, startPlan: false, explain: 'text', ...patch })
const topic = (id: string): Study => ({ id, title: id, topic: 'Statistics 1.1', course: 'stats', day: -1, start: -1, dur: 30 })

test('an empty account has no classes, no planned review and no test', () => {
  expect(classes(base())).toEqual([])
  expect(practiceSkill(base())).toBeUndefined()
  expect(testsFor(base(), 'Statistics')).toEqual([])
  expect(nextTest(base())).toBeUndefined()
})

test('the countdown takes the nearest test still to come', () => {
  const d = (title: string, day: number, done?: boolean) => ({ title, day, course: 'stats' as const, done })
  const found = nextTest(base({ deadlines: [d('Essay', 1), d('Old test', -1), d('Quiz test', 2, true), d('Final exam', 9), d('Unit 2 test', 4), makeTest('Statistics', '1.1', '1.2', 6)] }))
  expect(found.title).toBe('Unit 2 test')
  for (const title of ['Midterm', 'Unit tests']) expect(nextTest(base({ deadlines: [d(title, 3)] }))?.title).toBe(title)
  expect(nextTest(base({ deadlines: [makeTest('Statistics', '1.1', '1.2', 6)] }))?.day).toBe(6)
})

test('with no test day, stats sessions are planned on any day of the week', () => {
  const { plan, added } = planTopics(base(), [topic('a'), topic('b')])
  expect(added).toBe(2)
  expect(squeezeWeek(base({ plan }), [0, 1, 2], LAST_DATE_DAY).plan.every((s) => s.day > 2)).toBe(true)
})

test('words about a test do not set a test day in an account', () => {
  expect(refusal('my stats test is Friday', { type: 'deadline', date: 4 })).toBe('Add tests in Classes and due dates in Homework.')
})

test('work ticked done no longer counts as a test on a class page', () => {
  const t = makeTest('Statistics', '1.1', '1.2', 6)
  expect(testsFor(base({ deadlines: [t] }), 'Statistics')).toHaveLength(1)
  expect(testsFor(base({ deadlines: [{ ...t, done: true }] }), 'Statistics')).toEqual([])
})

test("the demo's late homework belongs to its catch-up session", () => {
  const session = { ...topic('hw'), title: 'Catch-up: Unit 5 HW', course: 'chem' as const }
  expect(matchesDeadline(session, { day: -3, title: 'Unit 5 HW', course: 'chem' })).toBe(true)
})

test('a backup without a course list brings the courses it uses into an account', async () => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) }, removeItem: (k: string) => { kept.delete(k) } })
  const { getState, restore } = await import('./state')
  restore(JSON.stringify({ ...base({ courses: undefined, plan: [{ ...topic('a'), day: 1, start: 1080 }], grades: { calc: 'A' } }), version: 1 }))
  expect(getState().courses?.map((c) => c.id)).toEqual(['stats', 'calc'])
  expect([...kept.values()].join()).toContain('Pre-Calculus') // saved, so it is sent online too
  restore(JSON.stringify({ ...base(), version: 1 }))
  expect(getState().courses).toEqual([])
  expect(getState().weekStart).toBe('2027-01-11') // or the week would never move on to the next
  restore(JSON.stringify({ ...base({ weekStart: '2027-01-04' }), version: 1 }))
  expect(getState().weekStart).toBe('2027-01-04')
  vi.unstubAllGlobals()
})

test('a full schedule of typed-in courses fits', () => {
  let list: Taken[] = []
  for (const name of ['US History', 'Physics', 'Orchestra', 'PE', 'Ceramics', 'Art', 'Biology', 'Health']) list = addCourse(list, name)
  expect(list).toHaveLength(8)
})

test('the next step fits what the student has', () => {
  setCourses([])
  expect(firstStep(base()).text).toBe('Add your courses')
  setCourses([{ id: 'c1', name: 'Ceramics' }])
  expect(firstStep(base()).text).toBe('Add homework')
  expect(firstStep(base({ deadlines: [{ title: 'Bowl', day: 1, course: 'c1' }] })).text).toBe('Plan your homework')
  setCourses([])
})

test('work due today or overdue is planned today when it fits, and still matches its due date', () => {
  for (const day of [0, -3]) {
    const work = { title: 'Essay', day, course: 'lit' as const }
    const state = base({ deadlines: [work], plan: [{ ...topic('a'), day: 0, start: 960, dur: 45 }] }), plan = planTime(state, work)!
    expect(sessionOf({ ...state, plan }, work)?.day).toBe(0)
  }
})

test('Classes lists every AP course, whatever class was added last, and an imported review opens its topic', () => {
  setCourses([{ id: 'stats', name: 'AP Statistics' }, { id: 'chem', name: 'AP Chemistry' }, { id: 'lit', name: 'World Literature' }, { id: 'calc', name: 'Pre-Calculus' }, { id: 'c1', name: 'AP Macroeconomics' }])
  expect(classes(base({ aps: ['Macroeconomics', 'Biology'] }))).toEqual(['Statistics', 'Chemistry', 'Macroeconomics', 'Biology'])
  const state = base({ plan: [{ ...topic('a'), topic: undefined, skill: 'Probability', day: 0, start: 960 }] })
  expect(practiceSkill(state), 'its questions are only in the private copy').toBeUndefined()
  expect(topicOfSkill('Probability')).toBe('Statistics 2.4')
  setCourses([])
})

test('a damaged class list shows no class instead of breaking the page', () => {
  expect(classes(base({ aps: ['__proto__', 'Chemistry'] }))).toEqual(['Chemistry'])
})
