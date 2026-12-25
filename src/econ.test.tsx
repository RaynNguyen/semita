import { beforeEach, expect, test, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { addCourse, combineEcon, courseId, courseIds, courseName, dayOf, dot, isoOf, econSwitch, home, separateEcon, setCourses, sharedEcon, TODAY, tone, type Taken } from './data'
import { Classes } from './Classes'
import { Courses } from './Courses'
import { picked, syncSchoology } from './sync'
import { applyEmail, findDeadline } from './applyEmail'
import { apsOf } from './channels'
import { readGrades } from './connect/tools'
import { removeWork } from './due'
import { Homework } from './Homework'
import { addSchoolwork } from './imports'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels } from './plans'
import { addPlan, keepPlan, lessonsOn, newWork } from './planWork'
import { merge, toAdd, type Read } from './school'
import { apClass, apsFor, classes, courseFor, testsFor } from './topics'
import saves from './old-saves.fixture.json'
import type { Snapshot } from './store'

let study: Snapshot
vi.mock('./state', () => ({ useStudy: () => study, getState: () => study, update: () => {}, subscribe: () => () => {}, useStorageError: () => null, restore: () => {}, roll: () => {}, reset: () => {} }))
vi.mock('./TopicPage', () => ({ TopicPage: () => null })) // not under test
vi.mock('./DailyPlans', () => ({ DailyPlans: () => null, span: () => '' }))

const linh: Taken[] = [{ id: 'chem', name: 'AP Chemistry' }, { id: 'c1', name: 'AP Microeconomics' }, { id: 'c2', name: 'AP Macroeconomics' }]
const unused = () => false
const base = (courses?: Taken[]): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, courses, testDay: 7, ready: false, startPlan: false, explain: 'text' })
const page = (courses: Taken[] | undefined, ...path: string[]) => { study = base(courses); setCourses(courses); return renderToStaticMarkup(<Classes path={path} />) }
beforeEach(() => setCourses())

test('combine then separate is the list from before', () => {
  for (const before of [linh, [...linh, { id: 'econ', name: 'AP Economics' }], [...linh, { id: 'econ', name: 'AP Economics', off: true }], [...linh, { id: 'c3', name: 'AP Economics' }]] as Taken[][]) {
    const combined = combineEcon(before, unused)
    expect(sharedEcon(combined)).toBeDefined()
    expect(separateEcon(combined, unused)).toEqual(before)
  }
})

test('a shared course that Semita added stays when something was saved under it', () => {
  const combined = combineEcon(linh, unused)
  expect(separateEcon(combined, (id) => id === 'econ')).toEqual([...linh, { id: 'econ', name: 'AP Economics', added: 'new' }])
})

test('the inside courses leave the list and take the shared name and colour, until separated', () => {
  const combined = combineEcon(linh, unused)
  setCourses(combined)
  expect(courseIds).toEqual(['chem', 'econ'])
  expect([courseName.c1, courseName.c2, tone.c1, dot.c2]).toEqual(['AP Economics', 'AP Economics', tone.econ, dot.econ])
  expect([home('c1'), courseId('AP Microeconomics'), courseId('Macroeconomics'), courseId('Economics')]).toEqual(['econ', 'econ', 'econ', 'econ'])
  setCourses(separateEcon(combined, unused))
  expect([courseName.c1, tone.c1, courseId('AP Macroeconomics')]).toEqual(['AP Microeconomics', 'bg-stats-wash text-stats border-stats-dot', 'c2'])
})

test('a course the student typed as AP Economics is the shared one', () => {
  const typed = addCourse([...linh, { id: 'econ', name: 'Home Economics' }], 'AP Economics')
  const combined = combineEcon(typed, unused), top = sharedEcon(combined)!
  expect(top.id).toBe('c3')
  setCourses(combined)
  expect([home('c1'), courseId('AP Microeconomics'), courseId('AP Economics')]).toEqual(['c3', 'c3', 'c3'])
  expect(separateEcon(combined, unused)).toEqual(typed)
})

test('the switch shows only when there is something to join', () => {
  expect(econSwitch(linh)).toBe(true)
  expect(econSwitch([linh[0], linh[1]])).toBe(false)
  expect(econSwitch([linh[1], { id: 'econ', name: 'AP Economics' }])).toBe(true)
  expect(econSwitch([{ id: 'econ', name: 'AP Economics' }, { id: 'c1', name: 'Macro photography' }])).toBe(false)
  study = base(linh); setCourses(linh)
  expect(renderToStaticMarkup(<Courses />)).toContain('Micro and Macro are one class')
})

test('old saves give the same courses as before', () => {
  for (const { save } of saves as unknown as { save: { courses?: Taken[] } }[]) {
    if (save.courses?.some((c) => c.inside)) continue
    setCourses(save.courses)
    if (save.courses) expect(courseIds).toEqual(save.courses.filter((c) => !c.off).map((c) => c.id))
  }
})

test('one class page shows both courses by semester, with the start the student picked', () => {
  const combined = combineEcon(linh, unused)
  const semesters = (html: string) => html.split('Semester 2</h2>').map((part) => [...part.matchAll(/href="#classes\/(Micro|Macro)economics\/(\d)"/g)].map((m) => m[1] + m[2]))
  for (const path of ['Economics', 'Macroeconomics']) {
    const [first, last] = semesters(page(combined, path))
    expect(first).toEqual(['Micro1', 'Micro2', 'Micro3', 'Micro4', 'Micro5', 'Micro6', 'Macro1', 'Macro2'])
    expect(last).toEqual(['Macro3', 'Macro4', 'Macro5', 'Macro6'])
  }
  const picked = combined.map((c) => (c.id === 'econ' ? { ...c, second: 'Macroeconomics 1' } : c))
  expect(semesters(page(picked, 'Economics'))[1]).toEqual(['Macro1', 'Macro2', 'Macro3', 'Macro4', 'Macro5', 'Macro6'])
  const list = page(combined)
  expect(list).toContain('href="#classes/Economics"')
  expect(list).not.toContain('AP Microeconomics')
})

test('without the switch the classes are as before', () => {
  const list = page(undefined)
  expect(list).toContain('AP Microeconomics')
  expect(list).not.toContain('href="#plans"') // the menu has Daily plans
  expect(page(linh, 'Microeconomics')).not.toContain('Semester')
})

test('a typed AP Economics covers both APs, and a plain course is as before', () => {
  setCourses([linh[0], { id: 'c1', name: 'AP Economics' }])
  expect([apsFor('c1'), apClass('c1'), courseFor('Microeconomics')]).toEqual([apsOf.econ, apsOf.econ, 'c1'])
  setCourses([{ id: 'c1', name: 'Economics' }, { id: 'c2', name: 'Art' }, { id: 'econ', name: 'Home Economics' }])
  expect([apsFor('c1'), apsFor('c2'), apsFor('econ'), apClass('econ')]).toEqual([[], [], apsOf.econ, []])
})

test('combined courses keep their own AP, and the shared class covers them', () => {
  setCourses(combineEcon(linh, unused))
  expect([apsFor('c1'), apsFor('c2')]).toEqual([['Microeconomics'], ['Macroeconomics']])
  const state = { ...base(combineEcon(linh, unused)), deadlines: [{ title: 'Unit 2 test', day: 3, course: 'c1' as const }] }
  const tests = (ap: string) => testsFor(state, ap).filter((t) => t.title === 'Unit 2 test').length
  expect([tests('Microeconomics'), tests('Macroeconomics')]).toEqual([1, 0])
  // the student's own "Economics" as the shared class
  setCourses(combineEcon([...linh, { id: 'c3', name: 'Economics' }], unused))
  for (const ids of [apClass('c3'), classes(base())]) expect(ids).toEqual(expect.arrayContaining(['Microeconomics', 'Macroeconomics']))
  expect(courseFor('Microeconomics')).toBe('c3')
})

test('a saved pick of Micro or Macro goes to the shared class, and other picks are as before', () => {
  const picks = { Mi: 'c1', Ma: 'c2', Ch: 'chem', Gone: 'c3', No: 'skip' } as const
  const list: Taken[] = [...linh, { id: 'c3', name: 'Art', off: true }]
  const item = (uid: string, course: string) => ({ uid, title: `${course} sheet`, course, dueDate: isoOf(TODAY + 3), dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology' as const] })
  const all = () => ['Mi', 'Ma', 'Ch', 'Gone', 'No', 'New'].map((n) => picked({ ...base(), picks }, n))
  setCourses(list)
  expect(all()).toEqual(['c1', 'c2', 'chem', 'skip', 'skip', null])
  setCourses(combineEcon(list, unused))
  expect(all()).toEqual(['econ', 'econ', 'chem', 'skip', 'skip', null])
  const rows = syncSchoology({ ...base(), picks }, [item('a', 'Mi'), item('b', 'Gone')])
  expect(rows.map((d) => [d.src, d.course])).toEqual([['a', 'econ']])
  // the same work the student typed under Micro before combining is not added again
  const typed = { day: dayOf(isoOf(TODAY + 3)), title: 'Mi sheet', course: 'c1' as const }
  expect(syncSchoology({ ...base(), picks, deadlines: [typed] }, [item('a', 'Mi')])).toEqual([typed])
})

test('a removed course that is still marked inside stays left out', () => {
  const courses = combineEcon(linh, unused).map((c) => (c.id === 'c2' ? { ...c, off: true } : c))
  setCourses(courses)
  expect(picked({ ...base(courses), picks: { Ma: 'c2', Mi: 'c1' } }, 'Ma')).toBe('skip')
  expect(picked({ ...base(courses), picks: { Ma: 'c2', Mi: 'c1' } }, 'Mi')).toBe('econ')
})

// Made-up plans, one class day per row.
type Row = [on: string, lesson: string, work: string, due: string]
const microRows: Row[] = [['Jan 12', 'Elasticity', 'Elasticity sheet', 'Jan 15'], ['Jan 14', 'Surplus', 'Surplus problems', 'Jan 22']]
const macroRows: Row[] = [['Jan 13', 'Inflation', 'Inflation reading', 'Jan 19'], ['Jan 18', 'Money', 'Money worksheet', 'Jan 26']]
const reading = (rows: Row[]) => {
  const plan = readPlan(rows.map(([on, lesson, work, due]) => `${on}\n${lesson}\n${work} due ${due}\n`).join(''))!
  const part = brief(plan, 0, PLAN_INPUT)
  return { plan, part, items: takeLabels(rows.map((r, i) => `P|${2 * i + 2}|${r[2]}`).join('\n'), part) }
}
/** Press Update and agree to everything offered. */
const update = (state: Snapshot, id: 'c1' | 'c2' | 'econ', rows: Row[], now: number): Snapshot => {
  const { plan, part, items } = reading(rows)
  return { ...state, ...addPlan(state, id, plan, part, items, newWork(state, id, items), [], { link: `https://x.example/${id}` }, now) }
}
const used = (state: Snapshot) => (id: string) => [...state.plan, ...state.deadlines].some((x) => x.course === id) || Object.values(state.picks ?? {}).includes(id as never) || !!state.grades?.[id as 'c1'] || !!state.plans?.[id as 'c1']
const turn = (state: Snapshot, on: boolean): Snapshot => {
  const courses = (on ? combineEcon : separateEcon)(state.courses!, used(state))
  setCourses(courses)
  return { ...state, courses }
}
const twoPlans = () => { setCourses(linh); return update(update(base(linh), 'c1', microRows, 1), 'c2', macroRows, 2) }
const rowsOf = (state: Snapshot) => state.deadlines.map((d) => `${d.course} ${d.title} ${d.day}`).sort()

test.each([['the older plan', microRows, 'c1', 'Elasticity sheet'], ['the newer plan', macroRows, 'c2', 'Inflation reading']] as const)('combine, update with a change to %s, separate: nothing doubled or lost', (_, old, course, moved) => {
  const before = twoPlans()
  expect(before.deadlines).toHaveLength(4)
  const changed = old.map((r, i): Row => (i ? r : [r[0], r[1], r[2], 'Jan 20']))
  changed.push(['Jan 19', 'Trade', 'Trade essay', 'Jan 28'])
  const next = update(turn(before, true), 'econ', changed, 3)
  const expected = rowsOf({ ...before, deadlines: [...before.deadlines.map((d) => (d.title === moved ? { ...d, day: dayOf('2027-01-20') } : d)), { title: 'Trade essay', course: 'econ', day: dayOf('2027-01-28') }] })
  expect(rowsOf(next)).toEqual(expected)
  expect(next.deadlines.find((d) => d.title === moved)?.course).toBe(course)
  expect(newWork(next, 'econ', reading(changed).items)).toEqual([])
  // one plan for the shared class, so no lesson shows twice
  expect(lessonsOn(next, dayOf('2027-01-19'))).toEqual([{ course: 'econ', title: 'Trade' }])
  const apart = turn(next, false)
  expect(rowsOf(apart)).toEqual(expected)
  expect([apart.plans!.c1, apart.plans!.c2]).toEqual([before.plans!.c1, before.plans!.c2])
  expect(apart.courses).toEqual([...linh, { id: 'econ', name: 'AP Economics', added: 'new' }])
  // Micro and Macro have their own plans again: a lesson they list is not listed a second time under AP Economics
  const [on, title, id] = course === 'c1' ? ['2027-01-12', 'Elasticity', 'c1'] : ['2027-01-13', 'Inflation', 'c2']
  expect(lessonsOn(apart, dayOf(on))).toEqual([{ course: id, title }])
  expect(lessonsOn(apart, dayOf('2027-01-19'))).toEqual([{ course: 'econ', title: 'Trade' }])
})

test('an ended shared plan keeps the lessons and work already read', () => {
  const state = turn(twoPlans(), true)
  expect(keepPlan(state, 'econ', {}, 0, 3).plans!.econ).toMatchObject({ lessons: state.plans!.c2!.lessons, work: state.plans!.c2!.work })
})

test('work removed under Micro does not come back after combining', () => {
  setCourses(linh)
  const one = update(base(linh), 'c1', microRows, 1)
  const gone = one.deadlines.find((d) => d.title === 'Elasticity sheet')!
  const next = turn({ ...one, ...removeWork(one, gone) }, true)
  expect(newWork(next, 'econ', reading(microRows).items)).toEqual([])
  const item = { uid: 'x', title: 'Elasticity sheet', course: 'AP Microeconomics', dueDate: isoOf(gone.day), dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology' as const] }
  expect(addSchoolwork([item], next.deadlines, {}, next.picks).rows[0].status).toBe('known')
  expect(syncSchoology(next, [item])).toEqual(next.deadlines)
  const read: Read = { who: {}, at: {}, from: {}, state: {}, missed: [], name: {}, courses: [], history: [], work: [{ id: 's1', title: item.title, course: item.course, on: item.dueDate }] }
  expect(toAdd(next, read, {})).toBe(0)
})

test('work typed under Micro is not added again from a file or a school read', () => {
  const next = turn({ ...base(linh), deadlines: [{ title: 'Elasticity sheet', day: 4, course: 'c1' }] }, true)
  const item = { uid: 'x', title: 'Elasticity sheet', course: 'AP Microeconomics', dueDate: isoOf(4), dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology' as const] }
  expect(addSchoolwork([item], next.deadlines, {}).rows[0].status).toBe('known')
  const read: Read = { who: {}, at: {}, from: {}, state: {}, missed: [], name: {}, courses: [], history: [], work: [{ id: 's1', title: item.title, course: item.course, on: item.dueDate }] }
  expect(toAdd(next, read, {})).toBe(0)
})

test.each([['by name', undefined], ['by the saved choice', { 'Micro: 1': 'c1', 'Macro: 2': 'c2' }], ['chosen while combined', { 'Micro: 1': 'econ', 'Macro: 2': 'econ' }]] as const)('a PowerSchool grade for each half is kept, placed %s', (_, picks) => {
  const names = picks ? ['Micro: 1', 'Macro: 2'] : ['AP Microeconomics', 'AP Macroeconomics']
  const read: Read = { who: {}, at: { powerschool: 1 }, from: {}, state: {}, missed: [], name: {}, work: [], history: [], courses: names.map((name, i) => ({ name, from: 'powerschool' as const, terms: [{ term: 'S1', grade: i ? 'A-' : 'B+' }] })) }
  const state = turn({ ...base(linh), ...(picks && { picks: { ...picks } }) }, true)
  const next = { ...state, ...merge(state, read) }
  expect(next.grades).toEqual({ c1: 'B+ (S1)', c2: 'A- (S1)' })
  study = next
  expect(renderToStaticMarkup(<Classes path={[]} />)).toContain('Micro B+ (S1) · Macro A- (S1)')
  expect(turn(next, false).grades).toEqual(next.grades)
  // the next read changes the same two, and leaves no stale one behind
  const later = turn(next, true)
  expect(merge(later, { ...read, courses: read.courses.map((c) => ({ ...c, terms: [{ term: 'S2', grade: 'A' }] })) }).grades).toEqual({ c1: 'A (S2)', c2: 'A (S2)' })
})

test('Homework lists the combined class once', () => {
  study = turn({ ...base(linh), deadlines: [{ title: 'a', day: 3, course: 'c1' }, { title: 'b', day: 3, course: 'c2' }] }, true)
  const options = renderToStaticMarkup(<Homework />).split('data-filter="class"')[1].split('</select>')[0]
  expect(options.match(/AP Economics/g)).toHaveLength(1)
})

test('Daily plans shows the combined class with the plan saved under Micro or Macro', async () => {
  const { DailyPlans } = await vi.importActual<typeof import('./DailyPlans')>('./DailyPlans')
  study = turn(twoPlans(), true)
  const html = renderToStaticMarkup(<DailyPlans />)
  expect(html).toContain('href="https://x.example/c2"')
  expect(html).toContain('aria-label="Update the plan for AP Economics"')
})

test('a shared class made by the switch keeps the colour Micro had', () => {
  const demo = addCourse(addCourse([linh[0]], 'AP Microeconomics'), 'AP Macroeconomics') // as the form adds them in the demo
  for (const before of [demo, linh]) {
    setCourses(before)
    const [, micro, macro] = before.map((c) => c.id), own = [tone[micro], dot[micro], dot[macro]]
    const combined = combineEcon(before, unused), top = sharedEcon(combined)!.id
    setCourses(combined)
    for (const id of [top, micro, macro]) expect([tone[id], dot[id]]).toEqual([own[0], own[1]])
    expect(dot[top]).not.toBe(dot.chem)
    const apart = separateEcon(combined, (id) => id === top)
    setCourses(apart)
    expect([tone[micro], dot[micro], dot[macro]]).toEqual(own)
    // the kept AP Economics is still the switch's own when they are combined again
    setCourses(combineEcon(apart, unused))
    expect(dot[top]).toBe(own[1])
  }
  // the student's own AP Economics keeps its colour
  setCourses(combineEcon([...linh, { id: 'econ', name: 'AP Economics' }], unused))
  expect([dot.econ, dot.c1]).toEqual(['bg-econ-dot', 'bg-econ-dot'])
})

test('an email about work saved under Micro changes that row and leaves it under Micro', () => {
  const state = turn({ ...base(linh), deadlines: [{ title: 'Elasticity sheet', day: 4, course: 'c1' }] }, true)
  const email = { kind: 'new' as const, title: 'Elasticity sheet', course: 'econ' as const, date: isoOf(4), quote: 'q' }
  expect(applyEmail(state, email)).toEqual({})
  const moved = { ...email, kind: 'moved' as const, date: isoOf(5) }
  expect(findDeadline(state, moved)).toBe(state.deadlines[0])
  expect(applyEmail(state, moved).deadlines).toEqual([{ title: 'Elasticity sheet', day: 5, course: 'c1' }])
  expect(applyEmail(state, { ...email, kind: 'cancelled' }).deadlines).toEqual([])
})

test('pasted grades of the two halves are both kept', () => {
  const text = ['AP Microeconomics', 'AP Macroeconomics'].map((n, i) => `- **${n}** — Q1 ${i ? 'A-' : 'B+'}`).join('\n')
  turn(base(linh), true)
  expect(readGrades(text)).toEqual({ c1: 'B+ (Q1)', c2: 'A- (Q1)' })
  expect(readGrades('- **AP Economics** — Q1 A')).toEqual({ econ: 'A (Q1)' })
})
