import { expect, test } from 'vitest'
import { demoWeek } from './data'
import { squeeze } from './engine/planner'
import { checkBusy, missSession, parseBusy, squeezeWeek } from './busy'

test('only plain "next N days", today and tomorrow are read without the model', () => {
  expect(parseBusy("I'm busy the next 2 days")).toEqual({ type: 'block', from: 0, to: 1 })
  expect(parseBusy('busy for the next 30 days.')).toEqual({ type: 'block', from: 0, to: 6 })
  expect(parseBusy('I’m busy tomorrow')).toEqual({ type: 'block', from: 1, to: 1 })
  for (const s of ["I'm not busy tomorrow", 'busy today after 6', 'my test is tomorrow', 'next 0 days', 'busy Friday', '']) expect(parseBusy(s)).toBeNull()
})

test('model answers outside the week or malformed are dropped', () => {
  expect(checkBusy({ type: 'block', from: -1, to: 9 })).toEqual({ type: 'block', from: 0, to: 6 })
  for (const c of [null, { type: 'block', from: 4, to: 2 }, { type: 'block', from: 8, to: 9 }, { type: 'block', from: 1.5, to: 2 }, { type: 'deadline', date: 0 }, { type: 'deadline', date: 1e12 }, { type: 'x' }])
    expect(checkBusy(c)).toBeNull()
  expect(checkBusy({ type: 'deadline', date: 4 })).toEqual({ type: 'deadline', date: 4 })
})

test('blocking Mon and Tue gives exactly the engine’s own squeeze', () => {
  const ours = squeezeWeek(demoWeek, [0, 1], 7)
  expect(ours).toEqual({ plan: squeeze(demoWeek, { type: 'block', from: 0, to: 1 }).plan, moved: 4, unplaced: 0, warnings: [] })
})

test('a second squeeze never uses a day blocked earlier, even when the days are not adjacent', () => {
  const first = squeezeWeek(demoWeek, [0, 1], 7)
  const second = squeezeWeek(first.plan, [0, 1, 4], 7)
  expect(second.plan).toHaveLength(11)
  expect(second.plan.filter(s => [0, 1, 4].includes(s.day))).toEqual([])
  expect(second.moved).toBe(2)
  const split = squeezeWeek(demoWeek, [1, 3], 7)
  expect(split.plan.filter(s => [1, 3].includes(s.day))).toEqual([])
  expect(split.moved).toBe(4)
})

test('an earlier test pulls only stats work before it, and a full week reports what does not fit', () => {
  const early = squeezeWeek(demoWeek, [], 5)
  expect(early.plan.filter(s => s.course === 'stats').every(s => s.day < 5)).toBe(true)
  expect(early.moved).toBe(2)
  expect(early.plan.find(s => s.id === 'mixed')).toEqual(demoWeek.find(s => s.id === 'mixed'))
  expect(early.plan.find(s => s.id === 'light')).not.toHaveProperty('beforeDay', 5)
  expect(squeezeWeek(demoWeek, [0, 1, 2, 3, 4, 5, 6], 7)).toMatchObject({ moved: 0, unplaced: 11 })
})

test('a missed session moves alone, later than itself and off blocked days', () => {
  const today = missSession(demoWeek, 'se', [], 7)
  expect(today.plan.find(s => s.id === 'se')).toMatchObject({ day: 0, start: 1000 })
  expect(today.plan.filter(s => s.id !== 'se')).toEqual(demoWeek.filter(s => s.id !== 'se'))
  const blocked = missSession(demoWeek, 'se', [0, 1, 2], 7)
  expect(blocked.plan.find(s => s.id === 'se')!.day).toBeGreaterThan(2)
  expect(blocked.warnings).toEqual([])
})
