import { beforeEach, expect, test } from 'vitest'
import { nextTest } from './progress'
import { testKind } from './due'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels } from './plans'
import { addPlan, lessonsOn, newWork } from './planWork'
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
