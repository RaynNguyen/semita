import { afterEach, expect, test, vi } from 'vitest'
import type { Course } from './data'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

const memory = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } } as Storage
afterEach(() => { vi.useRealTimers(); vi.doUnmock('./mode'); memory.clear() })

/** A real student's page on Monday, Dec 21, 2026 at 8 in the morning. */
async function open(real = true) {
  vi.resetModules()
  if (real) {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 8) })
    vi.doMock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
  }
  const data = await import('./data'), busy = await import('./busy'), state = await import('./state'), mine = await import('./mine'), topics = await import('./topics')
  data.setCourses([{ id: 'chem', name: 'AP Chemistry' }, { id: 'lit', name: 'World Literature' }])
  return { data, busy, state, mine, topics }
}
const week = (patch: Partial<Snapshot> = {}): Snapshot => ({
  plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 365, ready: true, startPlan: false, explain: 'text',
  courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'lit', name: 'World Literature' }], ...patch,
})
const s = (id: string, day: number, start: number, dur = 45, patch: Partial<Study> = {}): Study => ({ id, title: id, course: 'lit' as Course, day, start, dur, ...patch })
const at = (plan: Study[], id: string) => plan.find((x) => x.id === id)!

test('a locked session stays on a busy day and is counted; the others do not take its time', async () => {
  const { busy } = await open()
  const state = week({ plan: [s('a', 1, 960, 45, { locked: true }), s('b', 1, 1020)] })
  const squeezed = busy.squeezeWeek(state, [1], 365)
  expect(at(squeezed.plan, 'a')).toEqual(state.plan[0])
  expect(squeezed.stayed).toBe(1)
  expect(at(squeezed.plan, 'b').day).not.toBe(1)
  const covered = busy.addHours(state, [{ title: 'Busy', own: true, day: 1, start: 900, dur: 300 }])
  expect([at(covered.plan, 'a'), covered.stayed]).toEqual([state.plan[0], 1])
  expect(at(covered.plan, 'b')).not.toMatchObject({ day: 1, start: 1020 })
})

test('a list of busy times moves what any of them covers', async () => {
  const { busy } = await open()
  const state = week({ plan: [s('a', 1, 960), s('b', 2, 960)] })
  const hours = [1, 2].map((day) => ({ title: 'Busy', own: true as const, day, start: 900, dur: 200 }))
  expect(busy.addHours(state, hours).moved).toBe(2)
})

test('what Semita moves remembers where it was; missing a locked session unlocks it', async () => {
  const { busy } = await open()
  const state = week({ plan: [s('a', 0, 960, 45, { locked: true })] })
  const moved = at(busy.missSession(state, 'a').plan, 'a')
  expect(moved.from).toEqual({ day: 0, start: 960 })
  expect(moved).not.toHaveProperty('locked')
})

test('the demo keeps no old place', async () => {
  const { busy, data } = await open(false)
  expect(busy.squeezeWeek(week({ plan: data.demoWeek, testDay: 7 }), [0, 1], 7).plan.filter((x) => x.from)).toEqual([])
})

test('re-plan puts due work first, keeps lengths and holds locked and started work', async () => {
  const { busy, data } = await open()
  data.setHours({ dayLimit: 60 })
  const state = week({
    plan: [s('lock', 0, 960, 60, { locked: true }), s('due', 4, 960, 60, { beforeDay: 2 }), s('free', 1, 960, 60), s('big', 2, 960, 90)],
  })
  const before = JSON.stringify(state)
  const r = busy.replanWeek(state)
  expect(JSON.stringify(state)).toBe(before)
  expect(at(r.plan, 'lock')).toEqual(state.plan[0])
  expect(at(r.plan, 'due')).toMatchObject({ day: 1, dur: 60, from: { day: 4, start: 960 } })
  expect(at(r.plan, 'free').dur).toBe(60)
  expect(at(r.plan, 'big')).toEqual(state.plan[3])
  expect([r.unplaced, r.locked]).toEqual([0, 1])
  expect(r.moved).toBe(r.plan.filter((x) => x.day >= 0 && x.from).length)
})

test('re-plan never shortens: a gap that is too small is not a time', async () => {
  const { busy } = await open()
  const events = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ title: 'Full', day, start: day < 5 ? 960 : 0, dur: day < 5 ? 480 : 1440 })) // 40 free minutes each school day
  expect(at(busy.replanWeek(week({ events, plan: [s('a', 3, 960)] })).plan, 'a')).toMatchObject({ day: -1, dur: 45 })
})

test('re-plan keeps a five-minute session five minutes long', async () => {
  const { busy } = await open()
  expect(at(busy.replanWeek(week({ plan: [s('a', 3, 960, 5)] })).plan, 'a')).toMatchObject({ dur: 5, day: 0 })
})

test('the choices are homework without time, topics that waited and the next five of each AP class, once each', async () => {
  const { busy, topics } = await open()
  const lab = { day: 3, title: 'Lab', course: 'chem' as const }, essay = { day: 4, title: 'Essay', course: 'lit' as const }
  const choices = busy.weekChoices(week({
    deadlines: [essay, lab, { ...essay, title: 'Done', done: true }], plan: [s('x', 1, 960, 45, { title: 'Essay', beforeDay: 4 })],
    later: ['Chemistry 6.2'], markers: { Chemistry: '6.1' },
  }))
  expect(choices.map((c) => [c.title, c.dur])).toEqual([['Lab', 45], ...['6.2', '6.1', '6.3', '6.4', '6.5'].map((n) => [topics.sessionTitle('Chemistry ' + n), 30])])
  expect(choices[0].work).toBe(lab)
  expect(choices[1].key).toBe('Chemistry 6.2')
  expect(new Set(choices.map((c) => c.id)).size).toBe(choices.length)
})

test('adding to the week uses each length, says what waits and keeps waiting topics for later', async () => {
  const { busy, data } = await open()
  data.setHours({ dayLimit: 40 })
  const lab = { day: 6, title: 'Lab', course: 'chem' as const }
  const state = week({ deadlines: [lab], later: ['Chemistry 6.1'] })
  const picked = busy.weekChoices(state).slice(0, 3).map((c) => ({ ...c, dur: c.work ? 40 : 25 }))
  const blocked = { ...state, blocked: [1, 2, 3, 4, 5, 6] }
  const r = busy.planWeek(blocked, picked)
  expect([r.added, r.waits]).toEqual([1, 2])
  expect(r.plan.map((x) => x.dur)).toEqual([40])
  expect(r.later).toEqual(picked.slice(1).map((c) => c.key))
  const all = busy.planWeek(state, picked)
  expect([all.added, all.waits, all.later]).toEqual([3, 0, []])
  expect(all.plan.map((x) => x.dur).sort()).toEqual([25, 25, 40])
})

test('study hours and the day limit come from the save', async () => {
  const { data, state } = await open()
  expect([data.DAY_LIMIT, data.opens(0), data.opens(5)]).toEqual([100, 910, 540])
  state.update({ dayLimit: 150, opensAt: [960, 600] })
  expect([data.DAY_LIMIT, data.opens(0), data.opens(5)]).toEqual([150, 960, 600])
  state.reset()
  expect([data.DAY_LIMIT, data.opens(0), data.opens(5)]).toEqual([100, 910, 540])
})

test('a saved week opens with its hours before anything is moved on', async () => {
  // Not an account: the page rolls the week as soon as it loads.
  memory.set('semita.study', JSON.stringify({ version: 1, ...week({ weekStart: '2026-12-14', opensAt: [1200, 1200], plan: [s('a', 2, 960)] }) }))
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 8) })
  vi.doMock('./mode', () => ({ ME: null, ACCOUNT: false, REAL: true, SIGN_IN: false }))
  const { getState } = await import('./state')
  expect(getState().plan[0].start).toBeGreaterThanOrEqual(1200)
})

test('the demo opens as before', async () => {
  const { data } = await open(false)
  expect([data.DAY_LIMIT, data.opens(0), data.opens(5)]).toEqual([100, 910, 840])
})

test('a new week drops locks and old places', async () => {
  const { mine } = await open()
  const next = mine.rollWeek(week({ plan: [s('a', 2, 960, 45, { locked: true, from: { day: 1, start: 960 } })] }), 1)
  expect(next.plan[0]).not.toHaveProperty('locked')
  expect(next.plan[0]).not.toHaveProperty('from')
})

test('re-plan leaves a session longer than the day limit where it is', async () => {
  const { busy } = await open()
  const state = week({ plan: [s('long', 2, 960, 120)] })
  const r = busy.replanWeek(state)
  expect(at(r.plan, 'long')).toEqual(state.plan[0])
  expect([r.moved, r.unplaced]).toEqual([0, 0])
})
