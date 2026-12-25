import { beforeEach, expect, test, vi } from 'vitest'
import { applyEmail } from './applyEmail'
import { addCourse, dayOf, home, isoOf, planFor, setCourses, TODAY, type Taken } from './data'
import { rollWeek } from './mine'
import saves from './old-saves.fixture.json'
import { addPlan } from './planWork'
import { place } from './school'
import { exportAll, importAll, load, save, type Snapshot } from './store'
import { syncSchoology } from './sync'

// The optional fields every later release builds on. The fixture entry "shared-base" carries all of them.
const raw = JSON.stringify((saves as { name: string; save: unknown }[]).find((s) => s.name === 'shared-base')!.save)
const box = new Map<string, string>()
beforeEach(() => {
  box.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } })
  setCourses()
})
const full = () => { importAll(raw); return load()! }

/** Every new field, read back from a save. */
const fields = (s: Snapshot) => {
  const session = s.plan.find((x) => x.id === 'b')!, question = s.topics!['Chemistry 6.4'].questions![0]
  return {
    from: session.from, locked: session.locked, caughtUp: s.caughtUp, dayLimit: s.dayLimit, opensAt: s.opensAt,
    last: s.plans!.chem!.last, sum: s.plans!.chem!.sum, course: s.courses!.find((c) => c.id === 'c2'),
    kind: s.deadlines.find((d) => d.title === 'Lab report due')!.kind,
    bank: question.bank, open: question.open, src: question.src, ref: question.ref, mistake: question.choices[0].mistake,
  }
}
const want = {
  from: { day: 1, start: 960 }, locked: true, caughtUp: '2026-12-22', dayLimit: 150, opensAt: [960, 600],
  last: '2026-12-17', sum: '812:44', course: { id: 'c2', name: 'Macro', inside: 'econ', second: 'Macroeconomics 3.1' },
  kind: 'reading', bank: true, open: true, src: 'uwg', ref: 'Exam 2, question 4', mistake: '',
}

test('every new field is saved and comes back', () => {
  save(full())
  expect(fields(load()!)).toEqual(want)
  importAll(exportAll())
  expect(fields(load()!)).toEqual(want)
})

test('the mark on a shared class the switch made is saved and comes back', () => {
  for (const added of ['new', 'back'] as const) {
    const state = full()
    state.courses = [{ id: 'econ', name: 'AP Economics', added }, { id: 'c1', name: 'Micro', inside: 'econ' }]
    save(state)
    importAll(exportAll())
    expect(load()!.courses).toEqual(state.courses)
  }
})

test('a new week keeps them, but for the lock and the old place', () => {
  // The roll drops work more than four weeks overdue; this row is still ahead. A lock and an old place last one week.
  expect(fields(rollWeek(full(), 1))).toEqual({ ...want, from: undefined, locked: undefined })
})

test('a Schoology sync keeps the type of work it rebuilds', () => {
  const state = full()
  state.deadlines = [{ day: TODAY + 2, title: 'Old', course: 'chem', src: 'q', kind: 'practice' }]
  const item = { uid: 'q', title: 'Chemistry sheet', course: 'AP Chemistry', dueDate: isoOf(TODAY + 3), dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology' as const] }
  expect(syncSchoology(state, [item])).toEqual([{ day: TODAY + 3, title: 'Chemistry sheet', course: 'chem', src: 'q', kind: 'practice' }])
})

test('an email that moves work keeps its type', () => {
  const state = full()
  state.deadlines = [{ day: TODAY + 2, title: 'Lab report', course: 'chem', kind: 'ahead' }]
  const patch = applyEmail(state, { kind: 'moved', title: 'Lab report', course: 'chem', date: isoOf(TODAY + 3), quote: '' })
  expect(patch.deadlines).toEqual([{ day: dayOf(isoOf(TODAY + 3)), title: 'Lab report', course: 'chem', kind: 'ahead' }])
})

test('a course added again keeps where it sits, and a reused slot does not', () => {
  const list: Taken[] = [{ id: 'c1', name: 'Macro', off: true, inside: 'econ', second: 'x' }]
  expect(addCourse(list, 'Macro')).toEqual([{ id: 'c1', name: 'Macro', inside: 'econ', second: 'x' }])
  const taken: Taken[] = Array.from({ length: 12 }, (_, i) => ({ id: `c${i + 1}` as Taken['id'], name: `N${i}`, ...(i === 0 && { off: true, inside: 'econ' as const, second: 'x' }) }))
  expect(addCourse(taken, 'Pottery', () => false).at(-1)).toEqual({ id: 'c1', name: 'Pottery' })
})

test('a course added from school or added again keeps added, inside and second', () => {
  const marked: Taken[] = [{ id: 'econ', name: 'AP Economics', added: 'new', second: 'Macroeconomics 1' }, { id: 'c1', name: 'Macro', inside: 'econ' }]
  const next = place({ courses: marked } as Snapshot, [{ name: 'Art', names: ['Art'], suggest: 'new' }], {}).courses
  expect(next.slice(0, 2)).toEqual(marked)
  expect(addCourse(marked.map((c) => ({ ...c, off: true })), 'AP Economics')).toContainEqual(marked[0])
})

test('a plan that was read again keeps the last date and fingerprint it is given', () => {
  const patch = addPlan(full(), 'chem', { days: [] } as never, { days: [] } as never, [], [], [], { last: '2026-12-18', sum: 'new' }, 5)
  expect(patch.plans!.chem).toEqual({ read: 5, last: '2026-12-18', sum: 'new', lessons: [], work: [] })
})

const session = (s: Record<string, any>) => s.plan[1], plan = (s: Record<string, any>) => s.plans.chem, course = (s: Record<string, any>) => s.courses.at(-1)
const work = (s: Record<string, any>) => s.deadlines[0], question = (s: Record<string, any>) => s.topics['Chemistry 6.4'].questions[0]
const whole = (s: Record<string, any>) => s
test.each([
  [session, 'from', [null, 'Thu', {}, { day: 7, start: 0 }, { day: 0, start: 1440 }, { day: -1, start: -1 }, { day: 1.5, start: 0 }]],
  [session, 'locked', [false, 'yes', 1]],
  [whole, 'caughtUp', ['today', '2026-02-30', '2026-13-01', 5]],
  [whole, 'dayLimit', [29, 301, 90.5, '100', null]],
  [whole, 'opensAt', [[960], [960, 600, 1], [-1, 600], [960, 1440], [1.5, 600], '16:00', ['960', '600']]],
  [plan, 'last', ['Dec 17', '2026-02-30', 17]],
  [plan, 'sum', [5, null]],
  [course, 'inside', ['micro', 'c2', 5, null]],
  [course, 'second', [3, null]],
  [work, 'kind', ['quiz', '', 1, null]],
  [question, 'bank', [false, 'yes']],
  [question, 'open', [false, 'yes']],
  [question, 'src', [5, null]],
  [question, 'ref', [5, null]],
] as const)('a wrong %# value is refused (%s)', (at, field, values) => {
  for (const value of values) {
    const bad = JSON.parse(raw)
    at(bad)[field] = value
    expect(() => importAll(JSON.stringify(bad)), `${field} = ${JSON.stringify(value)}`).toThrow('Corrupt Semita save')
  }
  expect(box.size).toBe(0)
})

const state = (courses: Taken[], plans: Snapshot['plans']) => ({ courses, plans }) as Snapshot
const read = (at: number) => ({ read: at, lessons: [], work: [] })
const econ: Taken[] = [{ id: 'econ', name: 'AP Economics' }, { id: 'c1', name: 'Micro', inside: 'econ' }, { id: 'c2', name: 'Macro', inside: 'econ' }, { id: 'chem', name: 'AP Chemistry' }]

test('home gives the shared class a course sits inside', () => {
  setCourses(econ)
  expect([home('c1'), home('c2'), home('econ'), home('chem')]).toEqual(['econ', 'econ', 'econ', 'chem'])
  setCourses(econ.map(({ inside: _, ...c }) => c))
  expect([home('c1'), home('c2')]).toEqual(['c1', 'c2'])
})

test('planFor gives the shared plan, else the newest one inside it, else the course’s own', () => {
  const inside = { c1: read(2), c2: read(3), chem: read(9) }
  for (const id of ['econ', 'c1', 'c2'] as const) {
    expect(planFor(state(econ, { ...inside, econ: read(1) }), id), id).toEqual(read(1))
    expect(planFor(state(econ, inside), id), id).toEqual(read(3))
  }
  expect(planFor(state(econ, inside), 'chem')).toEqual(read(9))
  expect(planFor(state(econ.map(({ inside: _, ...c }) => c), inside), 'c1')).toEqual(read(2))
  expect(planFor(state(econ, undefined), 'c1')).toBeUndefined()
  // A removed course no longer speaks for the shared class.
  expect(planFor(state(econ.map((c) => (c.id === 'c2' ? { ...c, off: true } : c)), inside), 'econ')).toEqual(read(2))
})
