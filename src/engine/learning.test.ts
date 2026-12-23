import { expect, test } from 'vitest'
import { catchUpScore, updateMastery, nextReview } from './learning'

const wrong = { correct: false, sure: true }
const right = { correct: true, sure: true }
const unsure = { correct: true, sure: false }

test('catch-up weights urgency and dependencies', () => {
  const task = { due: 0, gradeWeight: 5, dependentTopics: 2 }
  const overdue = catchUpScore(task, 1)
  expect(overdue.score).toBe(15)
  expect(overdue.score).toBeGreaterThan(catchUpScore({ ...task, due: 20, gradeWeight: 1 }, 1).score)
})

test('mastery makes small updates from Linh’s 0.41', () => {
  expect([wrong, right, unsure].map(a => updateMastery(a, 0.41))).toEqual([0.33, 0.49, 0.43])
})

test('uncertain answers cannot earn mastery or erase it', () => {
  let prior = 0.41
  for (let i = 0; i < 100; i++) prior = updateMastery(unsure, prior)
  expect(prior).toBe(0.59)
  expect(updateMastery(unsure, 0.81)).toBe(0.81)
  expect(updateMastery(wrong, 0)).toBe(0)
  expect(updateMastery(right, 1)).toBe(1)
})

test('FSRS schedules ordered whole days on new and reviewed cards', () => {
  const now = new Date('2027-01-11T16:00:00Z')
  const first = nextReview(right, now)
  for (const card of [undefined, first]) {
    const at = card?.due ?? now
    const days = [wrong, unsure, right].map(a => {
      const next = nextReview(a, at, card)
      expect(next.due.getTime() - at.getTime()).toBe(next.scheduled_days * 86400000)
      return next.scheduled_days
    })
    if (!card) expect(days).toEqual([1, 2, 3])
    expect(days[0]).toBeGreaterThanOrEqual(1)
    expect(days[1]).toBeGreaterThanOrEqual(days[0])
    expect(days[2]).toBeGreaterThanOrEqual(days[1])
  }
})

test('only a sure right answer can pass the weak line, and an unsure wrong one goes down', () => {
  expect(updateMastery(right, 0.58)).toBeGreaterThan(0.6)
  expect(updateMastery({ correct: false, sure: false }, 0.41)).toBeLessThan(0.41)
})

test('work due today is not scored as overdue', () => {
  const at = (due: number) => catchUpScore({ id: 't', title: 't', due, gradeWeight: 10, dependentTopics: 0 } as Parameters<typeof catchUpScore>[0], 3)
  expect([at(2).score, at(3).score, at(4).score]).toEqual([15, 10, 5])
  expect(at(3).reason).toMatch(/^Due today/)
})
