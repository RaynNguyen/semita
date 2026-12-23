import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createCloud, supabaseNet } from './cloud'
import { computer, server } from './cloud.fake'

// The Supabase client: each request is written down, and `reply` says what the server answers to it.
type Call = { op: string; value?: unknown; columns?: string; eq: Record<string, unknown> }
const net = vi.hoisted(() => ({ calls: [] as Call[], reply: (_: Call): object => ({}) }))
vi.mock('./auth', () => {
  const from = () => {
    const call: Call = { op: 'select', eq: {} }
    const q: Record<string, unknown> = {
      select: (columns: string) => { call.columns = columns; return q },
      insert: (value: unknown) => { call.op = 'insert'; call.value = value; return q },
      update: (value: unknown) => { call.op = 'update'; call.value = value; return q },
      eq: (k: string, v: unknown) => { call.eq[k] = v; return q },
      retry: () => q,
      abortSignal: () => { net.calls.push(call); return Promise.resolve(net.reply(call)) },
    }
    return q
  }
  return { client: async () => ({ from, auth: { getSession: async () => ({ data: { session: { user: { id: 'a' } } }, error: null }) } }) }
})

const answer = (status: number, code?: string, data: unknown = null) => ({ status, data, error: code === undefined ? null : { code, message: 'm' } })
const requests = () => [supabaseNet.read('a'), supabaseNet.insert('a', {}), supabaseNet.update('a', {}, 1)]
beforeEach(() => { net.calls.length = 0; vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

test.each([
  [403, '', 'auth'],
  [400, '42501', 'auth'],
  [400, 'PGRST302', 'auth'],
  [400, '22P02', 'other'], // half an emoji: the database refuses it (tests/database), the app treats it as passing
])('status %i with code "%s" is %s, on every request', async (status, code, kind) => {
  net.reply = () => answer(status, code)
  for (const r of requests()) await expect(r).rejects.toMatchObject({ kind })
})

test('an unknown failure names the code, or the status when there is none', async () => {
  net.reply = () => answer(500, 'XX000')
  await expect(supabaseNet.read('a')).rejects.toThrow('XX000')
  net.reply = () => answer(503, '')
  await expect(supabaseNet.read('a')).rejects.toThrow('503')
})

test('no request waits longer than 15 seconds', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  net.reply = () => answer(200, undefined, [{ rev: 1, data: {}, updated_at: '2027-01-01T00:00:00Z' }])
  await Promise.all(requests())
  expect(timeout.mock.calls).toEqual([[15_000], [15_000], [15_000]])
})

test('an account deleted on another device is signed out, not tried for ever', async () => {
  const c = computer(server())
  net.reply = (q) => q.op === 'insert' ? answer(409, '23503') : answer(200, undefined, [])
  const tab = createCloud(supabaseNet, c.device)
  await tab.start(() => {})
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  expect(net.calls.filter((q) => q.op === 'insert')).toHaveLength(2) // the first read, then the send when the page has started
  expect(tab.getState().at).toBe('signed-out')
  expect(vi.getTimerCount()).toBe(0)
})
