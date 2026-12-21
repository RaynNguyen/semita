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

test('BKT discounts a lucky answer', () => {
  expect(updateMastery(wrong)).toBeLessThan(0.3)
  expect(updateMastery(unsure)).toBeGreaterThan(0.3)
  expect(updateMastery(unsure)).toBeLessThan(0.6)
  expect(updateMastery(unsure)).toBeLessThan(updateMastery(right))
})

test('FSRS schedules Again before Hard before Good', () => {
  const due = (a: typeof right) => nextReview(a, new Date(0)).due.getTime()
  expect(due(wrong)).toBeLessThan(due(unsure))
  expect(due(unsure)).toBeLessThan(due(right))
})
