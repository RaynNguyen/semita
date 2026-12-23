import { CloudError, createCloud, type Device, type Net } from './cloud'

// A pretend server and pretend browsers, for the tests of cloud.ts.
export type Week = { weekStart: number; items: string[] }
export const reversed = (v: unknown): unknown => Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v

/** The table's rules: one row per user, and an update is exactly old rev + 1. Like jsonb, it does not keep key order. */
export function server() {
  const rows = new Map<string, { rev: number; data: unknown }>()
  return {
    rows,
    firstRev: 1,
    items: (user = 'a') => (rows.get(user)?.data as Week | undefined)?.items ?? [],
    write(user: string, data: unknown) { rows.set(user, { rev: rows.has(user) ? rows.get(user)!.rev + 1 : this.firstRev, data: reversed(data) }) },
  }
}
type Server = ReturnType<typeof server>

/** One browser. Its tabs share storage and a lock. */
export function computer(db: Server, user: string | null = 'a') {
  const storage = new Map<string, string>()
  const net = { online: true, user, loseReply: false, writes: 0, hold: undefined as Promise<void> | undefined }
  const downloads: string[] = []
  let today = 1
  let queue: Promise<unknown> = Promise.resolve()
  const read = () => storage.get('week') ?? null
  const put = (w: Week) => { storage.set('week', JSON.stringify(w)) }
  const get = (): Week => JSON.parse(read() ?? `{"weekStart":${today},"items":[]}`)
  const reach = () => { if (!net.online) throw new CloudError('offline') }
  // The reply can be lost after the server has taken the write.
  const reply = (rev: number) => { net.writes++; if (net.loseReply) { net.loseReply = false; throw new CloudError('offline') } return rev }
  const wire: Net = {
    async user() { return net.user },
    async read(u) { await net.hold; reach(); const row = db.rows.get(u); return row ? { ...structuredClone(row), at: new Date(0) } : null },
    async insert(u, data) { reach(); if (db.rows.has(u)) return null; db.write(u, data); return reply(db.firstRev) },
    async update(u, data, from) { await net.hold; reach(); if (db.rows.get(u)?.rev !== from) return null; db.write(u, data); return reply(from + 1) },
  }
  const device: Device = {
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => { storage.set(k, v) }, removeItem: (k) => { storage.delete(k) } },
    week: {
      read,
      create: () => put(get()),
      adopt: (raw) => { if (!Array.isArray(JSON.parse(raw)?.items)) throw new Error('Corrupt.'); storage.set('week', raw) },
      // A new week keeps everything here; only the date moves.
      roll: () => { if (read() && get().weekStart < today) put({ ...get(), weekStart: today }) },
      reset: () => { storage.delete('week') },
    },
    download: (_, text) => { downloads.push(text) },
    lock: <T>(f: () => Promise<T>) => { const next = queue.then(f); queue = next.catch(() => {}); return next },
  }
  return {
    net, storage, downloads, device, put,
    tab: () => createCloud(wire, device),
    items: () => get().items,
    edit: (id: string) => put({ ...get(), items: [...get().items, id] }),
    nextWeek: () => { today++ },
  }
}
export const open = async (c: ReturnType<typeof computer>) => { const tab = c.tab(); await tab.start(() => {}); return tab }
