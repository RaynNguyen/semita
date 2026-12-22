import { expect, test } from 'vitest'
import { demoWeek } from '../data'
import { catchUpPlan, rebuildMissed } from './planner'

const now = { day: 1, start: 900 }

test('Tuesday 3 pm recovers only Monday’s lab and review', () => {
  const result = rebuildMissed(demoWeek, ['se', 'lab'], now)
  expect(result.moved.map(m => [m.id, m.fromDay, m.toDay])).toEqual([['lab', 0, 2], ['se', 0, 3]])
  expect(result.plan.find(s => s.id === 'lab')).toMatchObject({ start: 1070, dur: 40 })
  expect(result.plan.find(s => s.id === 'se')).toMatchObject({ start: 1000, dur: 40 })
  expect(result.plan.filter(s => !s.moved)).toEqual(demoWeek.slice(2))
  expect(result.warnings).toEqual([])
})

test('recovery respects the current minute and retains work after the last window', () => {
  const plan = demoWeek.slice(0, 2)
  const late = rebuildMissed(plan, ['se'], { day: 6, start: 1247 })
  expect(late.plan[0]).toEqual(plan[1])
  expect(late.plan[1]).toMatchObject({ id: 'se', day: 6, start: 1247 })
  const full = rebuildMissed(plan, ['se'], { day: 6, start: 1310 })
  expect(full.plan).toHaveLength(2)
  expect(full.plan[0]).toMatchObject({ id: 'se', day: -1, start: -1 })
  expect(full.warnings).toEqual(['Review · SE needs a free slot.'])
})

test('catch-up ranks and explains late assignments before placing them', () => {
  const task = { course: 'stats' as const, dur: 30, due: 0, dependentTopics: 0 }
  const result = catchUpPlan([
    { ...task, id: 'notes', title: 'Notes', gradeWeight: 1 },
    { ...task, id: 'quiz', title: 'Quiz', gradeWeight: 5, dependentTopics: 2 },
  ], [], now)
  expect(result.ranked).toEqual([
    { id: 'quiz', score: 15, reason: 'Overdue. Grade weight 5. Dependent topics 2.' },
    { id: 'notes', score: 1.5, reason: 'Overdue. Grade weight 1. Dependent topics 0.' },
  ])
  expect(result.plan.map(s => [s.id, s.day, s.start])).toEqual([['quiz', 1, 960], ['notes', 2, 960]])
})
