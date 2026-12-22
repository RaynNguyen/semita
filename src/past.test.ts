import { expect, test, vi } from 'vitest'
import { squeezeWeek } from './busy'
import { demoWeek } from './data'
import { isDone } from './progress'
import type { Snapshot } from './store'

vi.mock('./data', async (load) => ({ ...await load<typeof import('./data')>(), TODAY: 2 })) // Wednesday

test('a squeeze later in the week leaves finished days alone', () => {
  const state: Snapshot = { plan: demoWeek, answers: [], cards: {}, history: [{ day: 0, start: 960, done: true }], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'diagram' }
  const { plan } = squeezeWeek(state, [3], 7)
  const se = plan.find((s) => s.id === 'se')!
  expect([se.day, se.start, isDone(state, se)]).toEqual([0, 960, true])
  expect(plan).toHaveLength(demoWeek.length)
})
