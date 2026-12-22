import { expect, test } from 'vitest'
import { before, deadlines, demoWeek, mastery, NOW } from './data'
import { catchUpOrder, isDone, recordAnswer, sessionAnswers, toggleDone, TOTAL } from './progress'
import type { Snapshot } from './store'

const fresh = (): Snapshot => ({ plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: { [mastery[3][0]]: 0.41 }, testDay: 7, ready: true, startPlan: false, explain: 'diagram' })
const sure = { correct: true, sure: true }, wrong = { correct: false, sure: true }, unsure = { correct: true, sure: false }
const run = (answers: typeof sure[], s = fresh()) => answers.reduce((state, a) => ({ ...state, ...recordAnswer(state, a) }), s)
const days = (s: Snapshot) => (s.cards.SE.due.getTime() - NOW.getTime()) / 86400000

test('a session rates its card once, by its worst answer', () => {
  expect([[sure], [sure, unsure], [wrong, sure], [unsure, wrong]].map((a) => days(run(a)))).toEqual([3, 2, 1, 1])
  const done = run(Array(TOTAL).fill(sure))
  expect([done.cards.SE.reps, days(done)]).toEqual([1, 3])
})

test('an earlier session’s card is kept and moved on once', () => {
  const at = new Date(NOW.getTime() - 3 * 86400000)
  const s = run([sure, sure], { ...fresh(), answers: [{ ...sure, skill: 'SE', at }] })
  expect(sessionAnswers(s)).toHaveLength(2)
  expect(s.cards.SE.reps).toBe(2)
})

test('only the last answer marks today’s review done, and other skills do not count', () => {
  const seven = run(Array(TOTAL - 1).fill(sure), { ...fresh(), answers: [{ ...sure, skill: 'Other', at: NOW }] })
  expect(seven.history).toEqual([])
  expect(run([wrong], seven).history).toEqual([{ id: 'se', day: 0, start: 960, done: true }])
  expect(run(Array(TOTAL).fill(sure), { ...fresh(), plan: before.slice(1) }).history).toEqual([])
})

test('catch-up puts Lab 3 first, follows a moved deadline and drops finished work', () => {
  const order = (s: Snapshot) => catchUpOrder(s).map((t) => [t.name, t.reason])
  expect(order(fresh())).toEqual([['Lab 3', 'Due Thu · 10% of grade · 1 later topic'], ['Unit 5 HW', 'Late · 1% of grade · 2 later topics']])
  expect(order({ ...fresh(), deadlines: [{ day: 6, title: 'Lab 3 report due', course: 'chem' }] })).toMatchObject([['Unit 5 HW', /^Late/], ['Lab 3', /^Due Sun/]].map(([n, r]) => [n, expect.stringMatching(r)]))
  expect(order({ ...fresh(), history: [{ day: 0, start: 1140, done: true }] }).map((t) => t[0])).toEqual(['Unit 5 HW'])
})

test('a finished review is marked done wherever a squeeze put it, and the next one joins the plan', () => {
  const all = Array(TOTAL).fill(sure)
  const moved = demoWeek.map((s) => (s.id === 'se' ? { ...s, day: 3, start: 1000 } : s))
  expect(run(all, { ...fresh(), plan: moved }).history).toEqual([{ id: 'se', day: 3, start: 1000, done: true }])
  const back = (s: Snapshot) => s.plan.filter((x) => x.skill === 'SE' && x.id !== 'se').map((x) => [x.day, x.start])
  expect(back(run(all))).toEqual([[3, 1000]]) // due Thu 4:00, after Binomial
  expect(back(run([wrong, ...all.slice(1)]))).toEqual([[1, 1015]])
  expect(back(run(all, { ...fresh(), blocked: [3] }))[0][0]).toBe(4)
  expect(back(run(all.slice(1)))).toEqual([])
})

test('a new session in the place of a deleted finished one is not done', () => {
  const [first] = demoWeek
  const state = { ...fresh(), history: toggleDone(fresh(), first) }
  expect(isDone(state, first)).toBe(true)
  expect(isDone(state, { ...first, id: 'other' })).toBe(false)
  expect(toggleDone(state, first)).toEqual([])
  expect(isDone({ ...fresh(), history: [{ day: first.day, start: first.start, done: true }] }, first)).toBe(true) // a save from before sessions had ids
})
