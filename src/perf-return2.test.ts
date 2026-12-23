import { afterEach, beforeEach, expect, test, vi } from 'vitest'

// Students switch tabs all the time, and every read fetches the whole week. The real listeners of a signed-in page, with a counting server.
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const server = vi.hoisted(() => ({ reads: 0, writes: 0, row: null as null | { rev: number; data: unknown; updated_at: string } }))
vi.mock('./auth', () => {
  const from = () => {
    let op = 'read', value: { data: unknown; rev?: number }
    const q: Record<string, unknown> = {
      select: () => q, retry: () => q, eq: () => q,
      insert: (v: typeof value) => { op = 'write'; value = v; return q },
      update: (v: typeof value) => { op = 'write'; value = v; return q },
      abortSignal: async () => {
        if (op === 'read') { server.reads++; return { data: server.row ? [server.row] : [], error: null, status: 200 } }
        server.writes++; server.row = { rev: value.rev ?? 1, data: value.data, updated_at: '2027-01-11T00:00:00Z' }
        return { data: [{ rev: server.row.rev }], error: null, status: 200 }
      },
    }
    return q
  }
  return { client: async () => ({ from, auth: { getSession: async () => ({ data: { session: { user: { id: 'a' } } }, error: null }) } }) }
})

const data = new Map<string, string>()
const listeners: Record<string, (() => void)[]> = {}
const listen = (name: string, f: () => void) => { (listeners[name] ??= []).push(f) }
const settle = async () => { for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r)) }
beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
  vi.stubGlobal('document', { addEventListener: listen, visibilityState: 'visible', hidden: false })
  vi.stubGlobal('addEventListener', listen)
})
afterEach(() => vi.unstubAllGlobals())

async function comeBack() {
  const { startCloud } = await import('./cloud'), { startSchool } = await import('./school')
  await startCloud()
  startSchool()
  await settle()
  const before = { ...server }
  listeners.visibilitychange.forEach((f) => f())
  await settle()
  return { reads: server.reads - before.reads, writes: server.writes - before.writes }
}

let back: { reads: number; writes: number }
test('coming back to the tab reads the week and sends nothing', async () => {
  back = await comeBack()
  expect(back.reads).toBeGreaterThan(0)
  expect(back.writes).toBe(0)
})

// Two listeners each ask for a read: cloud.ts (startCloud) and school.ts (startSchool), and the second waits its turn instead of joining.
test('coming back to the tab reads the week once', () => {
  expect(back.reads).toBe(1)
})
