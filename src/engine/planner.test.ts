import { expect, test } from 'vitest'
import { createEmptyCard } from 'ts-fsrs'
import { before } from '../data'
import { squeeze, reviewSessions } from './planner'

const block = { type: 'block', from: 0, to: 1 } as const
test('demo keeps all 11 sessions after Mon and Tue are blocked', () => {
  const result = squeeze(before, block)
  const { plan, warnings } = result
  expect(plan).toHaveLength(11)
  expect(plan.map(s => s.id).sort()).toEqual(before.map(s => s.id).sort())
  expect(result).toEqual(squeeze(before, block))
  expect(warnings.some(w => w.startsWith('Wed'))).toBe(true)
  for (const [i, s] of plan.entries()) {
    expect(s.day).toBeGreaterThanOrEqual(2)
    expect(s.day).toBeLessThan(7)
    expect(s.start).toBeGreaterThanOrEqual(s.day < 5 ? 910 : 840)
    expect(s.start + s.dur).toBeLessThanOrEqual(1320)
    const prev = plan[i - 1]
    if (prev?.day === s.day) expect(s.start - prev.start - prev.dur).toBeGreaterThanOrEqual(10)
  }
  expect(result.moved.every(m => m.reason.length > 0)).toBe(true)
})

test('earlier deadline compresses review spacing without dropping sessions', () => {
  const { plan } = squeeze(before, { type: 'deadline', date: 1 })
  expect(plan).toHaveLength(11)
  expect(plan.every(s => s.day === 0 && s.dur >= 15)).toBe(true)
  expect(plan.at(-1)!.start + plan.at(-1)!.dur).toBeLessThanOrEqual(1320)
  const span = (list: typeof before) => {
    const times = list.filter(s => /review/i.test(s.title)).map(s => s.day * 1440 + s.start)
    return Math.max(...times) - Math.min(...times)
  }
  expect(span(plan)).toBeLessThan(span(before))
  expect(plan[0].dur).toBeLessThan(before[0].dur)
})

test('mastery precedes catch-up score and impossible plans retain every id', () => {
  const input = before.slice(0, 3).map((s, i) => ({ ...s, mastery: i ? 0.2 : 0.8,
    task: { due: 0, gradeWeight: i + 1, dependentTopics: 0 } }))
  expect(squeeze(input, block).plan.map(s => s.id)).toEqual(['set', 'lab', 'se'])
  const full = squeeze(input, { ...block, to: 6 })
  expect(full.plan).toHaveLength(3)
  expect(full.warnings).toHaveLength(3)
})

test('preferred slots and three misses affect both planners', () => {
  const history = [{ day: 9, start: 960, done: true }]
  const now = new Date('2027-01-13T14:00Z')
  const skill = { skill: 'SE', course: 'stats', mastery: 0.3, card: createEmptyCard(now) } as const
  const start = () => [squeeze(before.slice(0, 1), block, { history }).plan[0].start,
    reviewSessions([skill], now, [], { history }).plan[0].start]
  expect(start()).toEqual([960, 960])
  for (let i = 0; i < 3; i++) history.push({ day: 2, start: 960, done: false })
  expect(start()).toEqual([910, 910])
})

test('weak skills due after the exam get distinct pre-exam slots', () => {
  const skills = ['SE', 'Binomial'].map(skill => ({ skill, course: 'stats' as const,
    mastery: 0.4, card: createEmptyCard(new Date('2027-01-20')) }))
  const { plan } = reviewSessions(skills, new Date('2027-01-13'), [], { examDay: 3 })
  expect(plan.map(s => s.day)).toEqual([2, 2])
  expect(plan[1].start - plan[0].start).toBeGreaterThanOrEqual(25)
})

test('a routine review cannot take the last pre-exam slot from a weak skill', () => {
  const now = new Date('2027-01-13T21:45Z')
  const card = createEmptyCard(now)
  const skills = [0.8, 0.3].map(mastery => ({
    skill: String(mastery), course: 'stats' as const, mastery, card,
  }))
  const result = reviewSessions(skills, now, [], { examDay: 3 })
  expect(result.warnings).toEqual([])
  expect(result.plan.find(s => s.mastery === 0.3)?.day).toBe(2)
})
