import { afterEach, expect, test, vi } from 'vitest'
// An account, with the real store, week and saving code. Only the server is a stand-in.
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
vi.mock('./auth', () => ({ client: async () => ({}) }))

const data = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
const { browser, createCloud } = await import('./cloud')
const { update } = await import('./state')
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

async function week(size: number) {
  let rev = 0, row: unknown
  const cloud = createCloud({
    user: async () => 'a',
    read: async () => row === undefined ? null : { rev, data: row, at: new Date(0) },
    insert: async (_, value) => { row = value; return ++rev },
    update: async (_, value) => { row = value; return ++rev },
  }, browser)
  data.set('semita.owner', 'a') // or the first exchange takes the week for someone else's and removes it
  update({ topics: { 'Chemistry 6.4': { notes: 'n'.repeat(size) } } })
  await cloud.sync(true)
  expect(data.get('semita.account')!.length).toBeGreaterThan(size)
  return cloud
}
const edit = (day: number) => update({ history: [{ day: 0, start: day, done: true }] })

test('one small edit reads the whole week at most eight times, four before the pause', async () => {
  vi.useFakeTimers()
  const cloud = await week(60_000)
  const parse = vi.spyOn(JSON, 'parse')
  const reads = () => parse.mock.calls.filter(([text]) => text.length > 50_000).length
  edit(960)
  cloud.changed()
  expect(reads()).toBeLessThanOrEqual(4)
  await vi.advanceTimersByTimeAsync(1500)
  expect(cloud.getState().at).toBe('saved')
  expect(reads()).toBeLessThanOrEqual(8)
  expect(reads(), "the count counts").toBeGreaterThan(0)
})

// A gross limit only: other work is using this computer.
test('one edit of a week near the size limit does not freeze the page', async () => {
  const cloud = await week(980_000)
  const t = performance.now()
  edit(1000)
  cloud.changed()
  await cloud.sync()
  const ms = performance.now() - t
  console.log(`one edit of a 980 KB week: ${ms.toFixed(0)} ms`)
  expect(cloud.getState().at).toBe('saved')
  expect(ms).toBeLessThan(2000)
}, 30_000)
