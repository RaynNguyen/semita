import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CloudError, createCloud, type Net } from './cloud'
import { computer, open, server } from './cloud.fake'

beforeEach(() => { vi.useFakeTimers({ now: 0 }) })
afterEach(() => { vi.useRealTimers() })

test('a row that keeps moving is tried four times, then it is an error that retries', async () => {
  const c = computer(server())
  let rev = 0, updates = 0, taken = false
  const net: Net = {
    user: async () => 'a',
    read: async () => ({ rev: ++rev, data: { weekStart: 1, items: [] }, at: new Date(0) }),
    insert: async () => null,
    update: async (_, __, from) => { updates++; return taken ? from + 1 : null },
  }
  const tab = createCloud(net, c.device)
  await tab.start(() => {})
  c.edit('x')
  await expect(tab.flush()).rejects.toThrow('keeps changing')
  expect(tab.getState()).toMatchObject({ at: 'error', message: expect.stringContaining('keeps changing') })
  expect(updates).toBe(4)
  taken = true
  await vi.advanceTimersByTimeAsync(2000)
  expect(tab.getState().at).toBe('saved')
})

test('retries wait 2, 4, 8 up to 60 seconds, and after a good save start at 2 again', async () => {
  const c = computer(server())
  let online = false
  const tries: number[] = []
  const net: Net = {
    user: async () => 'a',
    read: async () => { tries.push(Date.now() / 1000); if (!online) throw new CloudError('offline'); return null },
    insert: async () => 1,
    update: async (_, __, from) => { tries.push(Date.now() / 1000); if (!online) throw new CloudError('offline'); return from + 1 },
  }
  const tab = createCloud(net, c.device)
  await tab.start(() => {})
  await vi.advanceTimersByTimeAsync(182_000)
  expect(tries).toEqual([0, 2, 6, 14, 30, 62, 122, 182])
  online = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(tab.getState().at).toBe('saved')
  online = false
  c.edit('x')
  tries.length = 0
  const from = Date.now() / 1000
  await tab.sync()
  await vi.advanceTimersByTimeAsync(2000)
  expect(tries.map((t) => t - from)).toEqual([0, 2])
})

test('quick edits are sent once, after the last one', async () => {
  const c = computer(server()), tab = await open(c)
  c.net.writes = 0
  c.edit('x'); tab.changed()
  await vi.advanceTimersByTimeAsync(1000)
  c.edit('y'); tab.changed()
  await vi.advanceTimersByTimeAsync(1499)
  expect(c.net.writes).toBe(0)
  await vi.advanceTimersByTimeAsync(1)
  expect(c.net.writes).toBe(1)
})
