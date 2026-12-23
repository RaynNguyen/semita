import { expect, test } from 'vitest'
import type { EmailChange } from './ai/types'
import { applyEmail, findDeadline, problems } from './applyEmail'
import { planTime, sessionFor, squeezeWeek } from './busy'
import { deadlines as demo, demoWeek } from './data'
import { squeeze } from './engine/planner'
import type { Snapshot } from './store'

const deadlines = demo.filter((d) => d.day >= 0) // the work still ahead
const state: Snapshot = { plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'diagram' }
const email = (patch: Partial<EmailChange>): EmailChange =>
  ({ kind: 'moved', title: 'Unit 4 Statistics test', course: 'stats', date: '2027-01-15', quote: '', ...patch })

test('moving the Unit 4 test to Friday lands every session before it, once', () => {
  const patch = applyEmail(state, email({}))
  expect(patch.testDay).toBe(4)
  expect(patch.plan).toHaveLength(11)
  expect(patch.plan!.every((s) => s.day >= 0 && s.day < 4)).toBe(true)
  expect(patch.plan!.filter((s) => s.day !== demoWeek.find((x) => x.id === s.id)!.day).map((s) => s.id).sort()).toEqual(['light', 'mixed', 'test'])
  expect(problems({ ...state, ...patch })).toEqual([])
  expect(applyEmail({ ...state, ...patch }, email({}))).toEqual({})
})

test('busy days stay free, and crowded or unplaced sessions are reported', () => {
  const plan = squeeze(demoWeek, { type: 'block', from: 0, to: 1 }, { today: 0 }).plan
  const busy = { ...state, plan, blocked: [0, 1] }
  const next = { ...busy, ...applyEmail(busy, email({})) }
  expect(next.plan).toHaveLength(11)
  expect(next.plan.some((s) => s.day < 2)).toBe(false)
  expect(problems(next)).toEqual([expect.stringMatching(/^Wed has 130 minutes/), expect.stringMatching(/^Thu has 120 minutes/)])
  expect(next.plan.find((s) => s.id === 'essay')).toEqual(plan.find((s) => s.id === 'essay')) // Literature can stay on the test day
  const full = { ...state, blocked: [0, 1, 2, 3] }
  const none = { ...full, ...applyEmail(full, email({})) }
  expect(problems(none)).toContain('Mixed practice has no free slot.')
  expect(problems(none)).toContain('Review · SE has no free slot.')
  expect(problems(full)).toContain('Review · SE is on Mon, a day you marked busy.')
})

test('ordinary deadlines are added, moved and cancelled without duplicates', () => {
  const lab = applyEmail(state, email({ title: 'Lab 3 report', course: 'chem', date: '2027-01-12' }))
  expect(lab.deadlines).toEqual([deadlines[1], { ...deadlines[0], day: 1 }])
  expect(lab.testDay).toBeUndefined()
  // The catch-up session follows its own deadline.
  expect(applyEmail(state, email({ title: 'Lab 3 report', course: 'chem', date: '2027-01-11' })).plan!.find((s) => s.id === 'lab')).toMatchObject({ day: -1, beforeDay: 0 })
  const added = email({ kind: 'new', title: 'Titration pre-lab', course: 'chem', date: '2027-01-14' })
  const next = { ...state, ...applyEmail(state, added) }
  expect(next.deadlines).toHaveLength(3)
  expect(applyEmail(next, added)).toEqual({})
  expect(applyEmail(state, email({ kind: 'cancelled', title: 'Vocabulary quiz', course: 'span', date: null })).deadlines).toEqual([deadlines[0]])
  expect(applyEmail(state, email({ kind: 'cancelled', title: 'Lab 4 report', course: 'chem', date: null }))).toEqual({})
  expect(applyEmail(state, email({ kind: 'cancelled', title: 'Grammar quiz', course: 'span', date: null }))).toEqual({}) // not the vocab quiz
  expect(applyEmail(state, email({ kind: 'new', title: 'Essay', course: null }))).toEqual({})
  expect(applyEmail(state, email({ title: 'Unit 5 test' })).testDay).toBeUndefined()
})

test('two chemistry assignments on Thursday keep separate sessions and dates', () => {
  const prelab = { course: 'chem' as const, title: 'Titration pre-lab', day: 3 }
  const week = { ...state, deadlines: [...deadlines, prelab] }
  expect(sessionFor(week, deadlines[0])?.id).toBe('lab')
  expect(sessionFor(week, prelab)).toBeUndefined()
  const plan = planTime(week, prelab)!
  expect(sessionFor({ ...week, plan }, prelab)).toMatchObject({ title: prelab.title, day: 2, dur: 40 })
  const changed = applyEmail({ ...week, plan }, email({ title: prelab.title, course: 'chem' }))
  expect(changed.plan!.find(s => s.title === prelab.title)?.beforeDay).toBe(4)
  expect(changed.plan!.find(s => s.id === 'lab')?.beforeDay).toBe(3)
})

test('Inbox and Plan give the same week for the same test date, and only stats work moves', () => {
  const plan = demoWeek.map((s) => (s.id === 'vocab' ? { ...s, day: 5, start: 1080 } : s))
  const own = { ...state, plan }
  const patch = applyEmail(own, email({}))
  expect(patch.plan).toEqual(squeezeWeek(own, [], 4).plan)
  expect(patch.plan!.find((s) => s.id === 'vocab')).toMatchObject({ day: 5, start: 1080 })
})

test('an email never moves finished work or calls it a problem', () => {
  const done = { ...state, blocked: [0], history: [{ day: 0, start: 960, done: true }, { day: 4, start: 960, done: true }] }
  const next = { ...done, ...applyEmail(done, email({})) }
  for (const id of ['se', 'mixed']) expect(next.plan.find((s) => s.id === id)).toEqual(demoWeek.find((s) => s.id === id))
  expect(problems(next).filter((x) => /SE|Mixed/.test(x))).toEqual([])
})

test('a date more than a year away changes nothing', () => {
  expect(applyEmail(state, email({ date: '2030-01-15' }))).toEqual({})
})

test('an email finds the right due date among several like it', () => {
  const quiz = (title: string, day: number, course: 'chem' | 'span' = 'chem') => ({ title, day, course })
  const all = { ...state, deadlines: [quiz('Unit 5 quiz', 2), quiz('Unit 6 quiz', 9), quiz('Lab report', 3), quiz('Vocab quiz', 4, 'span')] }
  const left = (patch: Partial<EmailChange>) => (applyEmail(all, email({ kind: 'cancelled', course: 'chem', ...patch })).deadlines ?? all.deadlines).map((d) => d.title)
  expect(left({ title: 'Unit 6 quiz', date: null })).toEqual(['Unit 5 quiz', 'Lab report', 'Vocab quiz'])
  expect(left({ title: 'Quiz', date: '2027-01-20' })).toEqual(['Unit 5 quiz', 'Lab report', 'Vocab quiz']) // the date says which one
  expect(left({ title: 'Quiz', date: '2027-01-13' })).toEqual(['Unit 6 quiz', 'Lab report', 'Vocab quiz'])
  expect(left({ title: 'Unit 7 quiz', date: null })).toHaveLength(4) // another unit is another quiz
  expect(left({ title: 'Essay', date: '2027-01-13' })).toHaveLength(4) // the same day is not enough
  expect(left({ title: 'Reports', date: null })).toEqual(['Unit 5 quiz', 'Unit 6 quiz', 'Vocab quiz']) // a plural still matches
})

test('when the test moves up, the light review stays last and the practice test comes before it', () => {
  const { plan } = applyEmail(state, email({}))
  const at = (id: string) => { const s = plan!.find((x) => x.id === id)!; return s.day * 1440 + s.start }
  expect(at('test')).toBeLessThan(at('light'))
  expect(at('mixed')).toBeLessThan(at('light'))
  expect(plan!.find((s) => s.id === 'light')).toMatchObject({ day: 3, dur: 30 })
})

test('new work with a short or non-Latin title does not take the place of other work', () => {
  for (const [a, b] of [['PE', 'QA'], ['数学', '化学']]) {
    const one: Snapshot = { ...state, deadlines: [{ day: 2, title: a, course: 'chem' }] }
    expect(findDeadline(one, email({ kind: 'new', title: b, course: 'chem' }))).toBeUndefined()
    expect(findDeadline(one, email({ kind: 'new', title: a, course: 'chem' }))).toBe(one.deadlines[0])
  }
})

test('an email about work exactly four weeks late still counts, a day later it does not', () => {
  const late = (date: string) => applyEmail(state, email({ kind: 'new', title: 'Titration pre-lab', course: 'chem', date }))
  expect(late('2026-12-14').deadlines).toContainEqual({ title: 'Titration pre-lab', course: 'chem', day: -28 })
  expect(late('2026-12-13')).toEqual({})
})

test('"Lab 3 report" is "Lab 3 report due", and "Unit 5 quiz" is not "Unit 5 chapter 2 quiz"', () => {
  const saved = (title: string) => ({ ...state, deadlines: [{ title, course: 'chem' as const, day: 3 }] })
  expect(applyEmail(saved('Lab 3 report due'), email({ kind: 'new', title: 'Lab 3 report', course: 'chem', date: '2027-01-14' }))).toEqual({})
  expect(findDeadline(saved('Unit 5 chapter 2 quiz'), email({ title: 'Unit 5 quiz', course: 'chem' }))).toBeUndefined()
})

test('work due today is still ahead, and a date a year away is the last one taken', () => {
  const late = { title: 'Chem worksheet', course: 'chem' as const, day: -3 }, today = { ...late, day: 0 }
  const both = { ...state, deadlines: [late, today] }
  expect(findDeadline(both, email({ title: 'Chem worksheet', course: 'chem' }))).toBe(today)
  expect(findDeadline(both, email({ kind: 'new', title: 'Chem worksheet', course: 'chem' }))).toBe(today)
  const far = (date: string) => applyEmail(state, email({ kind: 'new', title: 'Portfolio', course: 'chem', date })).deadlines?.at(-1)?.day
  expect([far('2028-01-11'), far('2028-01-12')]).toEqual([365, undefined])
})
