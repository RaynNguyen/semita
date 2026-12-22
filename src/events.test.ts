import { expect, test } from 'vitest'
import { makeRoom, missSession, squeezeWeek } from './busy'
import { DAYS, dayMinutes } from './data'
import { addSession, moveSession } from './engine/edits'
import { reviewSessions } from './engine/planner'
import type { Study } from './engine/types'
import { starterWeek } from './mine'
import type { Snapshot } from './store'

const s = (id: string, day: number, start: number, extra: Partial<Study> = {}): Study => ({ id, title: id, course: 'chem', day, start, dur: 30, ...extra })
const e = (day: number, start: number, dur: number) => ({ day, start, dur, title: 'Dentist' })
const base = (patch: Partial<Snapshot>): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text', ...patch })
const clash = (plan: Study[], events: ReturnType<typeof e>[]) => plan.filter((x) => events.some((v) => v.day === x.day && x.start < v.start + v.dur && x.start + x.dur > v.start))

test('no way of planning puts a session on a calendar event', () => {
  // Overlapping events, with free time only from 8 PM on.
  const events = DAYS.flatMap((_, d) => [e(d, 540, 660), e(d, 960, 60)])
  const state = base({ events, plan: [s('a', 0, 1200), s('b', 0, 1240)] })
  for (const plan of [squeezeWeek(state, [0], 140).plan, missSession(state, 'a').plan, starterWeek(['A', 'B'], events)]) {
    expect(plan.every((x) => x.day >= 0)).toBe(true)
    expect(clash(plan, events)).toEqual([])
  }
  const card = { due: new Date(0) } as never
  expect(clash(reviewSessions([{ skill: 'A', course: 'stats', mastery: 0.5, card }], new Date('2027-01-11T16:00Z'), events).plan, events)).toEqual([])
})

test('a new event moves only what it covers, and leaves finished and past work alone', () => {
  const events = [e(0, 960, 30), e(1, 960, 60), e(2, 1080, 30)]
  const state = base({ events, plan: [s('past', 0, 930), s('hit', 1, 990), s('done', 2, 1080), s('safe', 1, 1200)], history: [{ day: 2, start: 1080, done: true }] })
  const { plan, moved } = makeRoom(state)
  expect(moved).toBe(1)
  expect(clash(plan.filter((x) => x.id === 'hit'), events)).toEqual([])
  for (const id of ['past', 'done', 'safe']) expect(plan.find((x) => x.id === id)).toMatchObject({ day: state.plan.find((x) => x.id === id)!.day, start: state.plan.find((x) => x.id === id)!.start })
})

test('events do not count as study minutes, and a full day has no slot', () => {
  const free = squeezeWeek(base({ events: [e(1, 960, 200)], plan: [s('a', 0, 1200, { beforeDay: 2 })] }), [0], 140)
  expect([free.warnings, dayMinutes(free.plan)[1]]).toEqual([[], 30])
  const full = squeezeWeek(base({ events: [e(1, 0, 1440)], plan: [s('a', 0, 1200, { beforeDay: 2 })] }), [0], 140)
  expect(full.unplaced).toBe(1)
})

test('a session cannot be dropped on an event by hand', () => {
  const events = [e(1, 960, 60)]
  expect(addSession([], s('a', 1, 990), [], events)).toEqual({ ok: false, reason: 'Overlaps Dentist.' })
  expect(moveSession([s('a', 1, 1200)], 'a', { start: 945 }, [], events).ok).toBe(false)
  expect(addSession([], s('a', 1, 1020), [], events).ok).toBe(true)
})

test('covered reviews spread over the week and keep their topic', () => {
  const skills = ['A', 'B', 'C', 'D']
  const { plan } = makeRoom(base({ events: [e(3, 0, 1440)], plan: skills.map((skill, i) => s(skill, 3, 960 + i * 45, { skill, course: 'stats' })) }))
  expect(new Set(plan.map((x) => x.day)).size).toBe(4)
  expect(plan.map((x) => x.skill).sort()).toEqual(skills)
})
