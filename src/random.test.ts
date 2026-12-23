import * as fc from 'fast-check'
import { afterEach, expect, test, vi } from 'vitest'
import { machine, runs } from './random.steps'
afterEach(() => { vi.useRealTimers(); vi.doUnmock('./mode') })

test('any order of actions keeps a sound week', async () => {
  await fc.assert(await machine(), runs(300))
}, 60000)

// On the demo's Monday every day is still ahead, so a rule about the past is only really tested later in the week.
const days = { 'Tuesday morning': new Date(2026, 11, 22, 8), 'Friday afternoon': new Date(2026, 11, 25, 17, 15), 'Sunday night': new Date(2026, 11, 27, 20) }
test.each(Object.entries(days))('for a student who opens it on %s', async (_, now) => {
  await fc.assert(await machine(now), runs(100))
}, 60000)

test('with today busy, a review is planned exactly as if it were already tomorrow', async () => {
  const { reviewSessions } = await import('./engine/planner'), { createEmptyCard } = await import('ts-fsrs')
  await fc.assert(fc.asyncProperty(fc.integer({ min: 0, max: 5 }), fc.nat(95), fc.integer({ min: 2, max: 9 }), async (day, quarter, examDay) => {
    const start = Date.UTC(2027, 0, 11 + day), now = new Date(start + quarter * 900_000), tomorrow = new Date(start + 86400_000)
    const skill = { skill: 'SE', course: 'stats' as const, mastery: 0.41, card: createEmptyCard(new Date(start - 86400_000)) }
    expect(reviewSessions([skill], now, [], { examDay, blocked: [day] })).toEqual(reviewSessions([skill], tomorrow, [], { examDay }))
  }), runs(200))
})
