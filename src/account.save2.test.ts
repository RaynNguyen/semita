import { afterEach, expect, test, vi } from 'vitest'
// A signed-in student, on Monday 2027-01-11 at 4 PM.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 0, 11, 16)) })
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
// The hooks are read directly, outside a page.
vi.mock('react', async (load) => ({ ...await load<typeof import('react')>(), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }))

const data = new Map<string, string>()
let full = false
const week = (day: number, weekStart?: string) => JSON.stringify({ version: 1, plan: [], answers: [], cards: {}, history: [], blocked: [], mastery: {}, testDay: 365, ready: true, startPlan: false, explain: 'text', courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [{ day, title: 'Lab', course: 'chem' }], weekStart })
async function open(raw: string) {
  data.clear(); full = false; vi.resetModules(); data.set('semita.account', raw); data.set('other', 'keep')
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } })
  return import('./state')
}
afterEach(() => vi.unstubAllGlobals())
const stored = () => JSON.parse(data.get('semita.account')!)

test.each<[string, string | undefined, number, number]>([
  ['one week old', '2027-01-04', 9, 2],
  ['two weeks old', '2026-12-28', 16, 2],
  ['ahead, because this clock is behind', '2027-01-18', 3, 3],
  ['with no date', undefined, 3, 3],
])('a week %s moves on only when asked, and only once', async (_, weekStart, day, after) => {
  const s = await open(week(day, weekStart))
  expect(s.getState().deadlines[0].day, 'the online copy is read first').toBe(day)
  s.roll()
  s.roll()
  expect(s.getState().deadlines[0].day).toBe(after)
  expect(stored().deadlines[0].day).toBe(after)
  expect(stored().weekStart).toBe(day === after ? weekStart : '2027-01-11')
})

test('when storage is full the change stays on screen, and is saved once there is room', async () => {
  const s = await open(week(3, '2027-01-11')), before = data.get('semita.account'), seen = vi.fn()
  s.subscribe(seen)
  full = true
  s.update({ blocked: [1] })
  expect([s.getState().blocked, data.get('semita.account'), seen.mock.calls.length]).toEqual([[1], before, 1])
  expect(s.useStorageError()).toBe('This browser’s storage is full or turned off.')
  full = false
  s.update({ later: ['Chemistry 6.4'] })
  expect(stored()).toMatchObject({ blocked: [1], later: ['Chemistry 6.4'] })
  expect(s.useStorageError()).toBeNull()
})

test('starting over removes the week, says so, and leaves other things', async () => {
  const s = await open(week(3, '2027-01-11')), seen = vi.fn()
  s.subscribe(seen)
  s.reset()
  expect([data.has('semita.account'), data.get('other'), seen.mock.calls.length]).toEqual([false, 'keep', 1])
  expect(s.getState()).toMatchObject({ plan: [], deadlines: [], ready: false })
})
