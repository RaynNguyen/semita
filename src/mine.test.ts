import { expect, test, vi } from 'vitest'
import { NOW } from './data'
import { nextReview } from './engine/learning'
import type { Study } from './engine/types'
import { pickQuestions, rollWeek, starterWeek } from './mine'
import type { Snapshot } from './store'
import { keyOf, maps, planKeys } from './topics'

const ago = (days: number) => new Date(NOW.getTime() - days * 86400000)
const base = (patch: Partial<Snapshot> = {}): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text', ...patch })

test('a first week holds every topic once, on more than one day and never double-booked', () => {
  const plan = starterWeek(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
  expect(plan.map((s) => s.skill).sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
  expect(new Set(plan.map((s) => s.day)).size).toBeGreaterThan(5)
  for (const a of plan) for (const b of plan) if (a !== b && a.day === b.day) expect(a.start + a.dur <= b.start || b.start + b.dur <= a.start).toBe(true)
})

test('questions: new ones first, then misses, then the oldest; today never changes the set', () => {
  const items = ['q1', 'q2', 'q3', 'q4', 'other'].map((id) => ({ id, skill: id === 'other' ? 'B' : 'A' }))
  const a = (q: string, correct: boolean, days: number) => ({ q, skill: 'A', correct, sure: true, at: ago(days) })
  const past = [a('q1', true, 9), a('q2', false, 2), a('q3', true, 3)]
  expect(pickQuestions(items, past, 'A').map((i) => i.id)).toEqual(['q4', 'q2', 'q1', 'q3'])
  expect(pickQuestions(items, [...past, a('q4', false, 0)], 'A').map((i) => i.id)).toEqual(['q4', 'q2', 'q1', 'q3'])
})

test('a new week drops finished work, keeps the rest and never calls new work done', () => {
  const s = (id: string, day: number, extra: Partial<Study> = {}): Study => ({ id, title: id, course: 'stats', day, start: 960, dur: 30, ...extra })
  const old = base({
    plan: [s('done', 0), s('left', 2, { skill: 'A', beforeDay: 7 }), s('own', 6)], history: [{ day: 0, start: 960, done: true }],
    blocked: [1], deadlines: [{ day: 3, title: 'past', course: 'chem' }, { day: 9, title: 'next', course: 'chem' }],
  })
  const next = rollWeek(old, 1)
  expect(next.plan.map((x) => x.id).sort()).toEqual(['left', 'own'])
  expect(next.plan.every((x) => x.day >= 0)).toBe(true)
  expect(next.plan.find((x) => x.id === 'left')?.skill).toBe('A')
  expect(next.history).toEqual([{ day: -7, start: 960, done: true }])
  expect([next.blocked, next.deadlines, next.testDay]).toEqual([[], [{ day: -4, title: 'past', course: 'chem' }, { day: 2, title: 'next', course: 'chem' }], 133])
  expect(rollWeek(old, 3).testDay).toBe(119)
})

test('a new week adds reviews that are due in it, and only those', () => {
  const sure = { correct: true, sure: true }
  const soon = nextReview(sure, ago(2)), later = { ...soon, due: ago(-20) }
  const plan = rollWeek(base({ cards: { A: soon, B: later }, mastery: { A: 0.4, B: 0.9 } }), 1).plan
  expect(plan.map((x) => x.skill)).toEqual(['A'])
})

test('topics that do not fit this week are planned in order when the next one starts', () => {
  const keys = maps.Chemistry![5].topics.map((t) => keyOf('Chemistry', t.n))
  const full = base({ blocked: [0, 1, 2, 3, 4, 5] }) // only Sunday is left
  const { plan, later, added } = planKeys(full, 'Chemistry', keys)
  expect([added + later.length, added > 0, later.length > 1]).toEqual([keys.length, true, true])
  expect(later).toEqual(keys.slice(added))
  const known = later[0], next = rollWeek({ ...full, plan, later: [...later, 'Chemistry 99.9'], topics: { [known]: { known: true } } }, 1)
  expect(next.later).toEqual([])
  const waited = next.plan.filter((s) => later.includes(s.topic!)).sort((a, b) => a.day - b.day || a.start - b.start)
  expect(waited.map((s) => s.topic)).toEqual(later.slice(1))
  for (const a of next.plan) for (const b of next.plan) if (a !== b && a.day === b.day) expect(a.start + a.dur <= b.start || b.start + b.dur <= a.start).toBe(true)
})

test('a new week moves calendar events, due dates and task dates on by seven days', () => {
  const event = (day: number) => ({ day, start: 1020, dur: 60, title: 'Match ' + day })
  const task: Study = { id: 'task', title: 'Essay', course: 'lit', day: 5, start: 960, dur: 30, beforeDay: 9, task: { due: 9 } as unknown as Study['task'] }
  const next = rollWeek(base({ plan: [task], events: [event(6), event(7), event(13)], deadlines: [{ title: 'Past', course: 'lit', day: 6 }, { title: 'Next', course: 'lit', day: 7 + 9 }] }), 1)
  expect(next.events!.map((e) => [e.title, e.day])).toEqual([['Match 7', 0], ['Match 13', 6]])
  expect(next.deadlines.map((d) => [d.title, d.day])).toEqual([['Past', -1], ['Next', 9]])
  const s = next.plan.find((x) => x.id === 'task')!
  expect([s.task!.due, s.beforeDay]).toEqual([2, 2])
  for (const e of next.events!) expect(next.plan.every((x) => x.day !== e.day || x.start + x.dur <= e.start || x.start >= e.start + e.dur)).toBe(true)
})

test('a new week keeps overdue work for four weeks and finished work until its week is over', () => {
  const d = (title: string, day: number, done?: boolean) => ({ title, day, course: 'chem' as const, done })
  const next = rollWeek(base({ deadlines: [d('owed', -21), d('too old', -22), d('finished', 6, true), d('finished, still ahead', 7, true)] }), 1)
  expect(next.deadlines.map((x) => [x.title, x.day])).toEqual([['owed', -28], ['finished, still ahead', 0]])
})

test('homework the school site says was handed in does not come back in a new week', () => {
  const s = (id: string): Study => ({ id, title: id, course: 'chem', day: 2, start: 960, dur: 30 })
  const next = rollWeek(base({ plan: [s('handed in'), s('owed')], deadlines: [{ title: 'handed in', day: 3, course: 'chem', done: true }, { title: 'owed', day: 3, course: 'chem' }] }), 1)
  expect(next.plan.map((x) => x.id)).toEqual(['owed'])
})

test('a new week leaves an account’s missing test date alone', async () => {
  vi.resetModules()
  vi.doMock('./mode', () => ({ ACCOUNT: true, REAL: true }))
  const account = await import('./mine')
  expect(account.rollWeek(base({ testDay: 365 }), 2).testDay).toBe(365)
  vi.doUnmock('./mode')
})

test('an account’s topics stay in class order when a new week starts, waiting ones last', async () => {
  vi.resetModules()
  vi.setSystemTime(new Date(2026, 11, 21, 16)) // a Monday: on a weekend the last two would keep waiting
  vi.doMock('./mode', () => ({ ACCOUNT: true, REAL: true }))
  const account = await import('./mine')
  const keys = maps.Chemistry![0].topics.map((t) => keyOf('Chemistry', t.n))
  const plan: Study[] = keys.slice(0, -2).map((topic, i) => ({ id: 't' + i, title: topic, topic, course: 'chem', day: 1 + (i % 6), start: 900 + i, dur: 30 }))
  plan.sort((a, b) => a.day - b.day || a.start - b.start)
  const order = plan.map((s) => s.topic)
  const next = account.rollWeek(base({ plan, later: keys.slice(-2), courses: [{ id: 'chem', name: 'AP Chemistry' }] }), 1)
  expect([...next.plan].sort((a, b) => a.day - b.day || a.start - b.start).map((s) => s.topic)).toEqual([...order, ...keys.slice(-2)])
  vi.useRealTimers()
  vi.doUnmock('./mode')
})

test('class order never puts a topic on the day it must come before', async () => {
  vi.resetModules()
  vi.setSystemTime(new Date(2026, 11, 23, 16)) // a Wednesday: class order would put 6.2 on Thursday, its own deadline
  vi.doMock('./mode', () => ({ ACCOUNT: true, REAL: true }))
  const account = await import('./mine')
  const topic = (n: string, day: number, more: Partial<Study> = {}): Study => ({ id: n, title: n, topic: `Chemistry ${n}`, course: 'chem', day, start: 960, dur: 30, ...more })
  const { plan } = account.rollWeek(base({ plan: [topic('6.1', 1), topic('6.2', 2, { beforeDay: 10 })], courses: [{ id: 'chem', name: 'AP Chemistry' }] }), 1)
  expect(plan.find((s) => s.id === '6.2')!.beforeDay).toBe(3)
  expect(plan.find((s) => s.id === '6.2')!.day).toBeLessThan(3)
  vi.useRealTimers()
  vi.doUnmock('./mode')
})
