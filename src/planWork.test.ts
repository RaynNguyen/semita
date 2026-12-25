import { beforeEach, expect, test } from 'vitest'
import { nextTest } from './progress'
import { testKind } from './due'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels, type PlanItem } from './plans'
import { addPlan, bestPiece, checkPlan, keepPlan, lastClass, lessonsOn, markPlan, newWork, stalePlans, sumOf, type ClassPlan } from './planWork'
import { rollWeek } from './mine'
import { exportAll, importAll, load, save, type Snapshot } from './store'

const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) } })
beforeEach(() => kept.clear())
const empty: Snapshot = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text', weekStart: '2027-01-11' }
const read = (state: Snapshot, text: string, answer: string) => {
  const plan = readPlan(text)!, part = brief(plan, 0, PLAN_INPUT), items = takeLabels(answer, part), list = newWork(state, 'lit', items)
  return { items, list, take: (yes = list, no: typeof list = []): Snapshot => ({ ...state, ...addPlan(state, 'lit', plan, part, items, yes, no, { link: 'https://x.example/plan', block: '1' }, 5) }) }
}
const text = 'Jan 12\nPoems\nEssay due Jan 19\nJan 14\nSocratic Seminar (graded)\nJan 19\nDrama\n', answer = 'P|2|Essay\nT|3|Socratic Seminar'

test('agreed work goes to Homework, keeps being a test, and is not offered again', () => {
  const next = read(empty, text, answer).take()
  expect(next.deadlines).toEqual([{ day: 3, title: 'Socratic Seminar', course: 'lit', test: true }, { day: 8, title: 'Essay', course: 'lit' }])
  expect(testKind(next.deadlines[0])).toBe('Test')
  expect(nextTest(next)?.title).toBe('Socratic Seminar')
  expect(read(next, text, answer).list).toEqual([])
})
test('work already there from school, under another name, is not offered', () => {
  const state = { ...empty, deadlines: [{ day: 8, title: 'Essay on two poems', course: 'lit' as const, src: 's1' }, { day: 3, title: 'Unit quiz', course: 'lit' as const }] }
  expect(read(state, text, answer).list).toEqual([])
})
test('unticked work stays away, also next week', () => {
  const first = read(empty, text, answer), next = first.take([first.list[0]], [first.list[1]])
  expect(read(next, text, answer).list).toEqual([])
  expect(next.deadlines).toHaveLength(1)
  save(next) // a refusal must not make the saved week unreadable
  expect(load()?.picks).toEqual(next.picks)
  expect(rollWeek(next, 1).picks).toEqual(next.picks) // the note names a date, not a day number
})
test('a date the teacher moves is shown as a move, and the work and its session follow', () => {
  const next = { ...read(empty, text, answer).take(), plan: [{ id: 'a', title: 'Essay', course: 'lit' as const, day: 5, start: 900, dur: 45, beforeDay: 8 }] }
  const again = read(next, text.replace('due Jan 19', 'due Jan 15'), answer)
  expect(again.list).toMatchObject([{ title: 'Essay', day: 4, was: { day: 8 } }])
  const after = again.take()
  expect(after.deadlines.filter((d) => d.title === 'Essay')).toEqual([{ day: 4, title: 'Essay', course: 'lit' }])
  expect(after.plan[0].beforeDay).toBe(4)
  expect(after.plan[0].day).toBeLessThan(4)
})
test('a school item moved by the plan keeps its id, so the next sync leaves it alone', () => {
  const next = read(empty, text, answer).take(), state = { ...next, deadlines: next.deadlines.map((d) => (d.title === 'Essay' ? { ...d, src: 's9' } : d)) }
  expect(read(state, text.replace('due Jan 19', 'due Jan 15'), answer).take().deadlines).toContainEqual({ day: 4, title: 'Essay', course: 'lit', src: 's9', edited: true })
})
test('a plan for a course the student named, or has since removed, never makes the saved week unreadable', () => {
  const next = read(empty, text, answer).take()
  for (const courses of [[{ id: 'c1' as const, name: 'Ceramics' }], []]) {
    const state = { ...next, deadlines: [], courses, plans: { c1: next.plans!.lit } }
    save(state)
    expect(load()?.plans).toEqual(state.plans)
  }
})
test('lessons are kept by date, through a save, an export and a new week', () => {
  const next = read(empty, text, answer).take()
  save(next)
  expect(load()).toEqual({ ...next, events: undefined })
  importAll(exportAll())
  expect(lessonsOn(load()!, 1)).toEqual([{ course: 'lit', title: 'Poems' }])
  expect(rollWeek(next, 1).plans).toEqual(next.plans)
  expect(() => importAll(exportAll().replace('https://x.example/plan', 'javascript:alert(1)'))).toThrow('Corrupt')
  expect(() => importAll(exportAll().replace('"on":"2027-01-12"', '"on":"soon"'))).toThrow('Corrupt')
})
test('an ended plan keeps its link, its last date, and the lessons and work already read', () => {
  const had = read(empty, text, answer).take(), next = { ...had, ...keepPlan(had, 'lit', { link: 'https://x.example/new', block: '2' }, -3, 9) }
  expect(next.plans!.lit).toEqual({ read: 9, link: 'https://x.example/new', block: '2', lessons: had.plans!.lit!.lessons, work: had.plans!.lit!.work, last: '2027-01-08' })
  save(next)
  expect(load()?.plans).toEqual(next.plans)
  expect(keepPlan(empty, 'lit', {}, -3, 9).plans!.lit).toEqual({ read: 9, lessons: [], work: [], last: '2027-01-08' })
})

// Items as the reader gives them; the demo clock's today is day 0, Monday Jan 11.
const item = (day: number, title: string, kind: PlanItem['kind'] = 'test'): PlanItem => ({ kind, title, day, quote: title })
const reads = (state: Snapshot, items: PlanItem[]) => {
  const list = newWork(state, 'lit', items), plan = readPlan(text)!
  return { list, rows: list.map((x) => [x.day, x.title, x.was?.day]), take: (yes = list, no: typeof list = []): Snapshot => ({ ...state, ...addPlan(state, 'lit', plan, brief(plan, 0, PLAN_INPUT), items, yes, no, {}, 5) }) }
}
const dates = (state: Snapshot) => state.deadlines.map((d) => d.day).sort((a, b) => a - b)
const weekly = [7, 14, 21, 28].map((day) => item(day, 'Vocab quiz'))

test('weekly work with one title is added week by week, and an old one that is over stays where it is', () => {
  const old = { ...empty, deadlines: [{ day: -7, title: 'Vocab quiz', course: 'lit' as const }], plans: { lit: { read: 1, lessons: [], work: [{ on: '2027-01-04', title: 'Vocab quiz' }] } } }
  const first = reads(old, weekly), next = first.take()
  expect(first.rows).toEqual([[7, 'Vocab quiz', undefined], [14, 'Vocab quiz', undefined], [21, 'Vocab quiz', undefined], [28, 'Vocab quiz', undefined]])
  expect(dates(next)).toEqual([-7, 7, 14, 21, 28])
  expect(reads(next, weekly).list).toEqual([])
})
test('one of four that really moved is one move, to the nearest new date, and the rest is added', () => {
  const next = reads(empty, weekly).take()
  const again = reads(next, [item(9, 'Vocab quiz'), ...weekly.slice(1), item(35, 'Vocab quiz')])
  expect(again.rows).toEqual([[9, 'Vocab quiz', 7], [35, 'Vocab quiz', undefined]])
  expect(dates(again.take())).toEqual([9, 14, 21, 28, 35])
})
test('two that are gone give at most one move each, and one that is gone alone moves once', () => {
  const next = reads(empty, weekly).take()
  expect(reads(next, [item(16, 'Vocab quiz'), item(23, 'Vocab quiz'), item(30, 'Vocab quiz'), weekly[3]]).rows).toEqual([[16, 'Vocab quiz', 14], [23, 'Vocab quiz', 21], [30, 'Vocab quiz', 7]])
  expect(reads(next, [...weekly.slice(1), item(30, 'Vocab quiz'), item(35, 'Vocab quiz')]).rows).toEqual([[30, 'Vocab quiz', 7], [35, 'Vocab quiz', undefined]])
})
test('done or left out work that the teacher moves a few days is not offered again, at any later read', () => {
  const first = reads(empty, weekly), took = first.take(first.list.slice(1), first.list.slice(0, 1))
  const state = { ...took, deadlines: took.deadlines.map((d) => (d.day === 14 ? { ...d, done: true } : d)) }
  const moved = [item(9, 'Vocab quiz'), item(16, 'Vocab quiz'), ...weekly.slice(2)], again = reads(state, moved)
  expect(again.list).toEqual([])
  const next = again.take()
  expect(next.deadlines).toEqual(state.deadlines)
  expect(reads(next, moved).list).toEqual([])
})
test('a done piece that is gone does not hide one that is added weeks later', () => {
  const took = reads(empty, weekly.slice(0, 1)).take()
  const state = { ...took, deadlines: took.deadlines.map((d) => ({ ...d, done: true })) }
  expect(reads(state, [item(42, 'Vocab quiz')]).rows).toEqual([[42, 'Vocab quiz', undefined]])
})
test('a test that takes the date of one that moved is offered, not hidden by it', () => {
  const next = reads(empty, [item(7, 'Vocab quiz')]).take()
  expect(reads(next, [item(7, 'Unit exam'), item(9, 'Vocab quiz')]).rows).toEqual([[7, 'Unit exam', undefined], [9, 'Vocab quiz', 7]])
})
test('the same words as a test and as homework on a day are one row, the test', () => {
  const both = reads(empty, [item(7, 'Vocab quiz', 'homework'), item(7, 'Vocab quiz')])
  expect(both.list).toMatchObject([{ kind: 'test' }])
  expect(both.take().deadlines).toEqual([{ day: 7, title: 'Vocab quiz', course: 'lit', test: true }])
})
test('a test the teacher removed long ago stays in Homework and does not hide another on its day', () => {
  const state = reads(reads(empty, [item(7, 'Vocab quiz')]).take(), []).take()
  expect(reads(state, [item(7, 'Unit exam')]).rows).toEqual([[7, 'Unit exam', undefined]])
})
test('nor does a school row that moved away from that day in this reading', () => {
  const next = reads(empty, [item(7, 'Vocab quiz')]).take(), school = { ...next, deadlines: [{ day: 7, title: 'Vocab quiz', course: 'lit' as const, src: 's1' }] }
  expect(reads(school, [item(7, 'Unit exam'), item(9, 'Vocab quiz')]).rows).toEqual([[7, 'Unit exam', undefined], [9, 'Vocab quiz', 7]])
})
test('a test the teacher words differently is still the same test, at any later reading', () => {
  const next = reads(empty, [item(7, 'Unit 2 Test')]).take(), renamed = reads(next, [item(7, 'Bonding summative')])
  expect(renamed.list).toEqual([])
  const after = renamed.take()
  expect(reads(after, [item(7, 'Bonding summative')]).list).toEqual([])
  expect(reads(reads(after, [item(7, 'Bonding summative')]).take(), [item(7, 'Bonding summative')]).list).toEqual([])
})
test('two quizzes that share only the word "quiz" are not one quiz that moved', () => {
  const saved = reads(empty, [item(7, 'Poem quiz')]).take(), was = (title: string) => newWork(saved, 'lit', [item(9, title)]).map((x) => x.was?.title)
  expect(was('Sonnet quiz')).toEqual([undefined])
  expect(was('Poem quiz (short)')).toEqual(['Poem quiz'])
  expect(was('Quiz')).toEqual(['Poem quiz'])
})
test('a quiz and a sheet about the same thing on one day are both offered', () => {
  expect(newWork(empty, 'lit', [item(9, 'Colour code sheet', 'project'), item(9, 'Quiz: Colour codes')]).map((x) => x.title)).toEqual(['Colour code sheet', 'Quiz: Colour codes'])
  const saved = reads(empty, [item(9, 'Colour code sheet', 'project')]).take()
  expect(newWork(saved, 'lit', [item(9, 'Colour code sheet', 'project'), item(9, 'Quiz: Colour codes')]).map((x) => x.title)).toEqual(['Quiz: Colour codes'])
})

// The demo clock's today is Monday Jan 11.
const table = (...rows: string[][]) => [['Date', 'Class', 'Homework'], ...rows].map((r) => r.join('\t')).join('\n')
const ahead = table(['Jan 12', 'Rivers', 'Draw a river'], ['Jan 14', 'Lakes']), over = table(['Jan 5', 'Rivers'], ['Jan 7', 'Lakes'])
const unreadAhead = table(['Jan 5', 'Rivers'], ['Jan 6', 'Hills'], ['Jan 7', 'Lakes'], ['Jan 18 visit to the pottery studio', 'Clay'])
const plan = (more: Partial<ClassPlan> = {}): ClassPlan => ({ read: 1, link: 'https://x.example/p', lessons: [], work: [], ...more })
test('a check says no change only for the very text that was saved', () => {
  expect(checkPlan(ahead, plan({ sum: sumOf(ahead) }), '')).toEqual({ is: 'same' })
  expect(checkPlan(ahead + '\nJan 19\tHills', plan({ sum: sumOf(ahead) }), '')).toEqual({ is: 'changed' })
  expect(checkPlan(ahead, plan(), '')).toEqual({ is: 'changed' }) // saved before plans had a fingerprint
  expect(sumOf('a\r\nb')).toBe(sumOf('a\nb'))
})
test('a check says a plan with no class ahead has ended, whatever was saved, unless dates ahead were not read', () => {
  expect(checkPlan(over, plan(), '')).toEqual({ is: 'ended', last: -4 })
  expect(checkPlan(unreadAhead, plan({ sum: sumOf(unreadAhead) }), '')).toEqual({ is: 'unread', unread: [7] })
})
test('the last class is saved only while it is ahead and no later date went unread', () => {
  expect(lastClass(readPlan(ahead)!)).toBe('2027-01-14')
  expect(lastClass(readPlan(over)!)).toBeUndefined()
  expect(lastClass({ ...readPlan(ahead)!, unread: [7] })).toBeUndefined()
})
test('the tab with classes ahead is the piece that is read', () => {
  expect(bestPiece([{ text: over }, { text: ahead, tab: 'B' }], '', '').tab).toBe('B')
})
const econ = { courses: [{ id: 'c1' as const, name: 'AP Economics' }, { id: 'c2' as const, name: 'AP Microeconomics', inside: 'c1' as const }], plans: { c2: plan() } }
test('a check is saved on the plan that was read, also one saved under Micro', () => {
  const state = { ...empty, ...econ }
  expect(markPlan(state, 'c1', 'https://x.example/p', { read: 9 }).plans).toEqual({ c2: plan({ read: 9 }) })
  expect(markPlan(state, 'c1', 'https://x.example/other', { read: 9 })).toEqual({}) // the link was changed while Google answered
})
test('a linked plan read over 7 days ago is due for a check', () => {
  const week = 7 * 864e5, state = { ...empty, plans: { lit: plan({ read: 0 }), chem: plan({ read: 0, link: undefined }), span: plan({ read: 2 }) } }
  expect(stalePlans(state, ['lit', 'chem', 'span', 'calc'], week + 1)).toEqual(['lit'])
  expect(stalePlans(state, ['lit'], week)).toEqual([])
  expect(stalePlans({ ...empty, ...econ }, ['c1'], week + 2)).toEqual(['c1'])
})
