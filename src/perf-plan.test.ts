import { expect, test } from 'vitest'
import { createEmptyCard } from 'ts-fsrs'
import { makeRoom, missSession, planTopics, squeezeWeek } from './busy'
import { opens } from './data'
import { reviewSessions } from './engine/planner'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

// Replanning answers as the student types. The limits are far above what it takes today (a few ms), so only a real slowdown fails.
/** Up to `n` 15-minute sessions, ten minutes apart, filling the week from the start of each day. */
function week(n: number): Snapshot {
  const plan: Study[] = []
  for (let day = 0; day < 7; day++) for (let start = opens(day); start + 15 <= 1320 && plan.length < n; start += 25) plan.push({ id: 's' + plan.length, title: 's', course: 'lit', day, start, dur: 15 })
  return { plan, answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text' }
}
const quickly = <T,>(what: string, work: () => T) => { const t = performance.now(); const result = work(); expect(performance.now() - t, what).toBeLessThan(1000); return result }

test('busy days, a missed session and calendar events replan a full week quickly', () => {
  for (const n of [40, 112]) {
    const full = week(n)
    expect(full.plan).toHaveLength(n)
    const squeezed = quickly(`squeeze ${n}`, () => squeezeWeek(full, [0, 1, 2], 7))
    expect(squeezed.plan).toHaveLength(n)
    expect(squeezed.moved + squeezed.unplaced).toBeGreaterThan(0)
    expect(quickly(`missed ${n}`, () => missSession(full, 's0')).plan).toHaveLength(n)
  }
  const events = Array.from({ length: 100 }, (_, i) => ({ title: 'e', day: i % 7, start: 910 + (i % 16) * 25, dur: 15 }))
  expect(quickly('events', () => makeRoom({ ...week(40), events })).moved).toBeGreaterThan(0)
})

test('a unit of 28 topics and 50 reviews are placed quickly', () => {
  const topics = Array.from({ length: 28 }, (_, i): Study => ({ id: 't' + i, title: 'x', course: 'chem', topic: 'Chemistry 6.' + i, day: -1, start: -1, dur: 25 }))
  expect(quickly('topics', () => planTopics(week(0), topics)).added).toBe(28)
  const skills = Array.from({ length: 50 }, (_, i) => ({ skill: 's' + i, course: 'stats' as const, mastery: 0.4, card: createEmptyCard(new Date(Date.UTC(2027, 0, 10))) }))
  expect(quickly('reviews', () => reviewSessions(skills, new Date(Date.UTC(2027, 0, 11, 16)))).plan.length).toBeGreaterThan(0)
})
