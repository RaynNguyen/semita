import { afterEach, expect, test, vi } from 'vitest'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

afterEach(() => { vi.useRealTimers(); vi.doUnmock('./mode'); vi.unstubAllGlobals() })

const memory = new Map<string, string>()
/** A signed-in student on a given morning or evening. Dec 23, 2026 is a Wednesday, day 2. */
async function on(now = new Date(2026, 11, 23, 8), real = true) {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['Date'], now })
  vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } })
  if (real) vi.doMock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
  else vi.doUnmock('./mode')
  return { ...await import('./busy'), ...await import('./data') }
}
const s = (id: string, day: number, more: Partial<Study> = {}): Study => ({ id, title: id, course: 'lit', day, start: 960, dur: 45, ...more })
const week = (plan: Study[], more: Partial<Snapshot> = {}): Snapshot => ({ plan, answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 365, ready: true, startPlan: false, explain: 'text', weekStart: '2026-12-21', ...more })
const byId = (plan: Study[]) => Object.fromEntries(plan.map((x) => [x.id, x]))
const NO_ROOM = 'No room this week. New times on Monday.'

test('unfinished sessions from earlier days move, and nothing else does', async () => {
  const { catchUp } = await on()
  const old = week([s('missed', 0), s('done', 0, { start: 1100 }), s('locked', 1, { locked: true }), s('today', 2, { start: 400 }), s('later', 3), s('loose', -1, { start: -1 })], { history: [{ id: 'done', day: 0, start: 1100, done: true }] })
  const patch = catchUp(old)!, now = byId(patch.plan!)
  expect(patch.caughtUp).toBe('2026-12-23')
  expect(now.missed.day).toBeGreaterThanOrEqual(2)
  expect([now.missed.dur, now.missed.from, now.missed.moved]).toEqual([45, { day: 0, start: 960 }, true])
  for (const id of ['done', 'locked', 'today', 'later', 'loose']) expect(now[id]).toBe(byId(old.plan)[id])
  expect(catchUp({ ...old, ...patch })).toBeNull()
})

test('they spread out within the day limit', async () => {
  const { catchUp, dayMinutes } = await on()
  const plan = catchUp(week([s('a', 0), s('b', 0, { start: 1020 }), s('c', 1), s('d', 1, { start: 1020 }), s('e', 3, { dur: 90 })]))!.plan!
  expect(plan.filter((x) => x.day < 2)).toEqual([])
  expect(Math.max(...dayMinutes(plan))).toBeLessThanOrEqual(100)
  expect(plan.map((x) => x.dur).sort()).toEqual([45, 45, 45, 45, 90])
})

test('with no room it stays and says so, and saying so again changes nothing', async () => {
  const { catchUp } = await on()
  const old = week([s('a', 0)], { blocked: [2, 3, 4, 5, 6] })
  const patch = catchUp(old)!
  expect(patch.plan).toEqual([{ ...old.plan[0], why: NO_ROOM }])
  expect(catchUp({ ...old, plan: patch.plan! })).toBeNull()
})

test('work due later this week is not placed after its date, or cut short', async () => {
  const { catchUp } = await on()
  const full = week([s('a', 0, { beforeDay: 4 }), s('x', 2, { dur: 90 }), s('y', 3, { dur: 90 })])
  expect(byId(catchUp(full)!.plan!).a).toEqual({ ...full.plan[0], why: NO_ROOM })
})

test('overdue work is placed over the day limit, at full length, and drops the date that passed', async () => {
  const { catchUp } = await on()
  const full = [2, 3, 4, 5, 6].map((d) => s('x' + d, d, { dur: 90 }))
  const now = byId(catchUp(week([s('a', 0, { beforeDay: 1 }), ...full]))!.plan!)
  expect([now.a.day, now.a.dur, now.a.beforeDay]).toEqual([2, 45, undefined])
  expect(now.a.why).toBe('It was missed and it is due now.') // not the engine's sentence, which names a date that is not one
  // Homework due today or before, planned without a date of its own.
  const due = byId(catchUp(week([s('a', 0), ...full], { deadlines: [{ day: 2, title: 'a', course: 'lit' }] }))!.plan!)
  expect([due.a.day, due.a.dur]).toEqual([2, 45])
})

test('topics of a class keep their order', async () => {
  const { catchUp } = await on()
  const t = (n: string, day: number) => s(n, day, { course: 'chem', topic: `Chemistry ${n}`, dur: 30 })
  const plan = catchUp(week([t('6.1', 0), t('6.2', 1), s('x', 2, { dur: 15 }), ...[4, 5, 6].map((d) => s('y' + d, d, { dur: 60 }))]))!.plan!
  const at = (id: string) => { const x = byId(plan)[id]; return x.day * 1440 + x.start }
  expect(at('6.1')).toBeLessThan(at('6.2'))
})

test('the demo, an older week and a finished week are left alone', async () => {
  const { catchUp } = await on()
  expect(catchUp(week([s('a', 0)], { weekStart: '2026-12-14' }))).toBeNull()
  expect(catchUp(week([s('a', 0)], { history: [{ id: 'a', day: 0, start: 960, done: true }] }))).toBeNull()
  const demo = await on(undefined, false)
  expect(demo.catchUp(week([s('a', 0)], { weekStart: undefined }))).toBeNull()
})

test('Undo gives the old plan back once, and only while the plan is what the catch-up made', async () => {
  const { catchUp, caughtUpCount, undoCatchUp } = await on()
  const old = week([s('a', 0), s('b', 1)])
  const next = { ...old, ...catchUp(old)! }
  expect(caughtUpCount(next)).toBe(2)
  expect(caughtUpCount({ ...next, plan: [...next.plan] })).toBe(0)
  expect(caughtUpCount({ ...next, history: [{ id: 'z', day: 2, start: 0, done: true }] })).toBe(0)
  const back = undoCatchUp(next)!
  expect(back).toEqual({ plan: old.plan, caughtUp: '2026-12-23' })
  expect(back.plan).toBe(old.plan)
  expect([caughtUpCount(next), undoCatchUp(next), catchUp({ ...old, ...back })]).toEqual([0, null, null])
})

test('it runs when the page loads, and writes nothing when nothing changes', async () => {
  const { key } = await (await on(), import('./store'))
  const saved = (plan: Study[]) => JSON.stringify({ ...week(plan), version: 1 })
  const load = async (raw: string) => { memory.set(key, raw); await on(); const { getState, roll } = await import('./state'); roll(); return { state: getState(), raw: memory.get(key)! } }
  const moved = await load(saved([s('a', 0)]))
  expect([moved.state.plan[0].day >= 2, JSON.parse(moved.raw).caughtUp]).toEqual([true, '2026-12-23'])
  const still = saved([s('a', 3)])
  expect((await load(still)).raw).toBe(still)
  memory.clear()
})

test('homework ticked as handed in does not come back', async () => {
  const { catchUp } = await on()
  const old = week([s('a', 0), s('b', 1)], { deadlines: [{ day: 0, title: 'a', course: 'lit', done: true }] })
  const now = byId(catchUp(old)!.plan!)
  expect(now.a).toBe(old.plan[0])
  expect(now.b.day).toBeGreaterThanOrEqual(2)
})

test('a missed topic goes before the later topics of its class', async () => {
  const { catchUp, caughtUpCount, undoCatchUp } = await on()
  const t = (n: string, day: number, more: Partial<Study> = {}) => s(n, day, { course: 'chem', topic: `Chemistry ${n}`, dur: 30, ...more })
  // 1.1 was missed. 1.2 to 1.4 are still ahead, 1.5 is locked, and a review stays where it is.
  const old = week([t('1.1', 0), t('1.2', 2), t('1.3', 3), t('1.4', 4, { locked: true }), t('Review 1', 5, { title: 'Review: 1' })])
  const next = { ...old, ...catchUp(old)! }, now = byId(next.plan)
  const order = ['1.1', '1.2', '1.3'].map((id) => now[id].day * 1440 + now[id].start)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(now['1.4']).toEqual(old.plan[3])
  expect(now['Review 1']).toEqual(old.plan[4])
  expect(caughtUpCount(next)).toBe(1) // only the missed one is counted
  expect(undoCatchUp(next)!.plan).toBe(old.plan)
})
