import * as fc from 'fast-check'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { browser, CloudError, createCloud, recordKey, supabaseNet, type Device, type Net } from './cloud'

// The Supabase client, as far as the real network uses it: every query resolves to `answer.reply`.
const answer = vi.hoisted(() => ({ reply: {} as object, session: {} as object }))
vi.mock('./auth', () => {
  const query: object = new Proxy({}, { get: (_, p) => p === 'then' ? (ok: (v: object) => void) => ok(answer.reply) : () => query })
  const table = { select: () => query, insert: () => query, update: () => query } // not itself a promise, like the real one
  return { client: async () => ({ from: () => table, auth: { getSession: async () => answer.session } }) }
})

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

type Week = { weekStart: number; items: string[] }
const reversed = (v: unknown): unknown => Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v

/** The table's rules: one row per user, and an update is exactly old rev + 1. Like jsonb, it does not keep key order. */
function server() {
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
function computer(db: Server, user: string | null = 'a') {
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
const open = async (c: ReturnType<typeof computer>) => { const tab = c.tab(); await tab.start(() => {}); return tab }

test('a first sign-in creates the row, and a change goes up after a pause', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  expect(db.rows.get('a')?.rev).toBe(1)
  c.edit('x'); tab.changed()
  expect(tab.getState().at).toBe('saving')
  await vi.advanceTimersByTimeAsync(1400)
  expect(db.items()).toEqual([])
  await vi.advanceTimersByTimeAsync(200)
  expect(db.items()).toEqual(['x'])
  expect(tab.getState().at).toBe('saved')
})

test('hiding the page sends at once', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); tab.hidden()
  await vi.advanceTimersByTimeAsync(0)
  expect(db.items()).toEqual(['x'])
})

test('a second device takes the saved week, and does not send it back', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop)
  laptop.edit('x'); await a.flush()
  const b = await open(phone)
  expect(phone.items()).toEqual(['x'])
  laptop.edit('y'); await a.flush()
  await b.sync(true)
  expect(phone.items()).toEqual(['x', 'y'])
  expect(phone.net.writes).toBe(0)
  expect(b.unsent()).toBe(false)
})

test('offline edits are kept and sent when the connection returns', async () => {
  const db = server(), c = computer(db)
  c.net.online = false
  const tab = await open(c)
  c.edit('x'); tab.changed()
  await vi.advanceTimersByTimeAsync(1500)
  expect(tab.getState()).toEqual({ at: 'offline', unsent: true })
  await expect(tab.flush()).rejects.toThrow('offline')
  c.net.online = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(db.items()).toEqual(['x'])
  expect(tab.getState().at).toBe('saved')
})

test('retries back off', async () => {
  const db = server(), c = computer(db)
  c.net.online = false
  const read = vi.spyOn(c.net, 'online', 'get')
  await open(c)
  read.mockClear()
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  expect(read.mock.calls.length).toBeLessThan(20)
})

test('a lost reply, then a crash and more edits, is not a conflict', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); c.net.loseReply = true; await tab.sync()
  expect(db.items()).toEqual(['x'])
  vi.clearAllTimers() // the tab is gone
  c.edit('y')
  const again = await open(c)
  expect(again.getState().at).toBe('saved')
  expect(db.items()).toEqual(['x', 'y'])
})

test('a closed tab does not lose an unsent change', async () => {
  const db = server(), c = computer(db)
  await open(c)
  c.edit('x') // closed before the pause ended
  await open(c)
  expect(db.items()).toEqual(['x'])
})

test('two tabs do not conflict with each other', async () => {
  const db = server(), c = computer(db), one = await open(c), two = await open(c)
  c.edit('x'); await one.sync()
  c.edit('y'); await two.sync()
  await Promise.all([one.sync(true), two.sync()])
  expect([one.getState().at, two.getState().at]).toEqual(['saved', 'saved'])
  expect(db.items()).toEqual(['x', 'y'])
})

test('a new week on both devices is not a conflict', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop)
  laptop.edit('x'); await a.flush()
  await open(phone)
  laptop.nextWeek(); phone.nextWeek()
  const a2 = await open(laptop), b2 = await open(phone)
  expect(phone.net.writes).toBe(0) // rolling alone is not a change
  laptop.edit('y'); await a2.flush()
  await b2.sync(true)
  expect(b2.getState().at).toBe('saved')
  expect(phone.items()).toEqual(['x', 'y'])
})

test('the same change on both devices is not a conflict', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop), b = await open(phone)
  laptop.edit('same'); await a.flush()
  phone.edit('same'); await b.sync(true)
  expect(b.getState().at).toBe('saved')
  expect(phone.net.writes).toBe(0)
})

test('a rev that moved without the content changing does not stop a send', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  db.write('a', db.rows.get('a')!.data)
  c.edit('x'); await tab.sync()
  expect(tab.getState().at).toBe('saved')
  expect(db.items()).toEqual(['x'])
})

test('a copy taken from an earlier week is rolled here', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop)
  laptop.edit('x'); await a.flush()
  phone.nextWeek()
  const b = await open(phone)
  laptop.edit('y'); await a.flush()
  await b.sync(true)
  expect(JSON.parse(phone.device.week.read()!)).toEqual({ weekStart: 2, items: ['x', 'y'] })
})

test('a table that starts at rev 0 is read, not overwritten', async () => {
  const db = server()
  db.firstRev = 0
  db.write('a', { weekStart: 1, items: ['x'] }) // saved by another device, at rev 0
  const phone = computer(db)
  await open(phone)
  expect(phone.items()).toEqual(['x'])
  expect(db.items()).toEqual(['x'])
})

test('undoing a change whose reply was lost stays undone', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); c.net.loseReply = true; await tab.sync()
  c.put({ weekStart: 1, items: [] })
  vi.clearAllTimers()
  await open(c)
  expect(c.items()).toEqual([])
  expect(db.items()).toEqual([])
})

test('a send that never arrived, then undone, leaves nothing unsent', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); c.net.online = false; await tab.sync()
  c.put({ weekStart: 1, items: [] })
  c.net.online = true
  await tab.flush()
  expect(tab.getState().at).toBe('saved')
  expect(db.items()).toEqual([])
})

test('an edit made while a save is on its way is sent next', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  let release = () => {}
  c.net.hold = new Promise((r) => { release = r })
  c.edit('x')
  const sending = tab.sync()
  await vi.advanceTimersByTimeAsync(0)
  c.edit('y'); release(); await sending
  expect(tab.getState().at).toBe('saving')
  c.net.hold = undefined
  await vi.advanceTimersByTimeAsync(1500)
  expect(db.items()).toEqual(['x', 'y'])
})

test('an edit made while the server is being read is not replaced', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop), b = await open(phone)
  laptop.edit('x'); await a.flush()
  let release = () => {}
  phone.net.hold = new Promise((r) => { release = r })
  const reading = b.sync(true)
  await vi.advanceTimersByTimeAsync(0)
  phone.edit('y'); release(); await reading
  expect(b.getState().at).toBe('conflict')
  expect(phone.items()).toEqual(['y'])
})

test('a week nobody is recorded as owning is never uploaded', async () => {
  const db = server(), c = computer(db)
  c.edit('someone else'); c.storage.set(recordKey, '{')
  await open(c)
  expect(c.items()).toEqual([])
  expect(db.items()).toEqual([])
})

test('what Supabase answers is turned into the right outcome', async () => {
  const say = (status: number, code?: string, data: unknown = null) => { answer.reply = { status, data, error: code === undefined ? null : { code, message: 'm' } } }
  say(0, '')
  await expect(supabaseNet.read('a')).rejects.toMatchObject({ kind: 'offline' })
  say(401, 'PGRST301')
  await expect(supabaseNet.read('a')).rejects.toMatchObject({ kind: 'auth' })
  say(400, '23514')
  await expect(supabaseNet.update('a', {}, 1)).rejects.toMatchObject({ kind: 'large' })
  say(409, '23503') // the account was deleted on another device
  await expect(supabaseNet.insert('a', {})).rejects.toMatchObject({ kind: 'auth' })
  say(500, 'XX000')
  await expect(supabaseNet.insert('a', {})).rejects.toMatchObject({ kind: 'other' })
  say(409, '23505')
  expect(await supabaseNet.insert('a', {})).toBeNull()
  say(400, '40001')
  expect(await supabaseNet.update('a', {}, 1)).toBeNull()
  say(200, undefined, [])
  expect(await supabaseNet.update('a', {}, 1)).toBeNull()
  expect(await supabaseNet.read('a')).toBeNull()
  say(200, undefined, [{ rev: 0, data: 1, updated_at: '2027-01-01T00:00:00Z' }])
  expect(await supabaseNet.read('a')).toEqual({ rev: 0, data: 1, at: new Date('2027-01-01T00:00:00Z') })
  answer.session = { data: { session: null }, error: { name: 'AuthRetryableFetchError' } }
  await expect(supabaseNet.user()).rejects.toMatchObject({ kind: 'offline' })
  answer.session = { data: { session: null }, error: null }
  expect(await supabaseNet.user()).toBeNull()
  answer.session = { data: { session: { user: { id: 'b' } } }, error: null }
  expect(await supabaseNet.user()).toBe('b')
  vi.stubGlobal('localStorage', { getItem: () => 'a' })
  expect(await supabaseNet.user()).toBeNull()
})

test('start says whether the first read worked', async () => {
  const start = (c: ReturnType<typeof computer>) => c.tab().start(() => {})
  const db = server()
  expect(await start(computer(db))).toBe(true) // no row yet
  expect(await start(computer(db))).toBe(true) // a saved row
  const offline = computer(db)
  offline.net.online = false
  expect(await start(offline)).toBe(false)
  expect(await start(computer(db, null))).toBe(false)
  db.write('a', { nonsense: true })
  expect(await start(computer(db))).toBe(false)
})

test('a later retry does not change what start said', async () => {
  const c = computer(server())
  c.net.online = false
  const tab = c.tab(), first = tab.start(() => {})
  expect(await first).toBe(false)
  c.net.online = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(tab.getState().at).toBe('saved')
  expect(await tab.start(() => {})).toBe(false)
})

test('"delete everything" empties the week on every device', async () => {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop)
  laptop.edit('x'); await a.flush()
  const b = await open(phone)
  laptop.device.week.reset()
  await a.flush()
  expect(db.items()).toEqual([])
  await b.sync(true)
  expect(phone.items()).toEqual([])
})

test('a new device offline at first sign-in leaves loading, and takes the saved week later', async () => {
  const db = server()
  db.write('a', { weekStart: 1, items: ['saved'] })
  const c = computer(db)
  c.net.online = false
  const tab = c.tab()
  expect(tab.getState().at).toBe('loading')
  expect(await tab.start(() => {})).toBe(false)
  expect(tab.getState()).toEqual({ at: 'offline', unsent: false })
  c.net.online = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(c.items()).toEqual(['saved'])
})

test('an edit made offline before the first read is never lost or sent over the saved week', async () => {
  const db = server()
  db.write('a', { weekStart: 1, items: ['saved'] })
  const c = computer(db)
  c.net.online = false
  const tab = await open(c)
  c.edit('here')
  c.net.online = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(tab.getState().at).toBe('conflict')
  expect(c.items()).toEqual(['here'])
  expect(db.items()).toEqual(['saved'])
})

test('a first read that ends in a conflict counts as read', async () => {
  const db = server(), c = computer(db)
  await open(c)
  c.edit('here'); db.write('a', { weekStart: 1, items: ['there'] })
  const tab = c.tab()
  expect(await tab.start(() => {})).toBe(true)
  expect(tab.getState().at).toBe('conflict')
})

async function conflicted() {
  const db = server(), laptop = computer(db), phone = computer(db)
  const a = await open(laptop), b = await open(phone)
  laptop.edit('laptop'); await a.flush()
  phone.edit('phone'); await b.sync()
  expect(b.getState().at).toBe('conflict')
  expect(db.items()).toEqual(['laptop'])
  expect(phone.items()).toEqual(['phone'])
  await expect(b.flush()).rejects.toThrow('Choose')
  return { db, phone, b }
}

test('a conflict keeping this device downloads the other copy first', async () => {
  const { db, phone, b } = await conflicted()
  await b.choose('this device')
  expect(phone.downloads[0]).toContain('laptop')
  expect(db.items()).toEqual(['phone'])
  expect(b.getState().at).toBe('saved')
})

test('a conflict keeping the other device downloads this copy first', async () => {
  const { db, phone, b } = await conflicted()
  await b.choose('other device')
  expect(phone.downloads[0]).toContain('phone')
  expect(phone.items()).toEqual(['laptop'])
  expect(db.items()).toEqual(['laptop'])
  expect(phone.net.writes).toBe(0)
})

test('a failed download settles nothing', async () => {
  const { db, phone, b } = await conflicted()
  phone.device.download = () => { throw new Error('blocked') }
  await expect(b.choose('this device')).rejects.toThrow('blocked')
  await b.sync()
  expect(db.items()).toEqual(['laptop'])
  expect(phone.items()).toEqual(['phone'])
})

test('another student on the same device never gets the last one’s week', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('private'); await tab.flush()
  c.edit('unsent private'); c.net.user = 'b'
  await open(c)
  expect(c.items()).toEqual([])
  expect(db.items('b')).toEqual([])
  expect(db.items('a')).toEqual(['private'])
  expect(JSON.parse(c.storage.get(recordKey)!).user).toBe('b')
})

test('a broken server copy is an error, never a wipe', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); await tab.flush()
  db.write('a', { nonsense: true })
  await tab.sync(true)
  expect(tab.getState().at).toBe('error')
  expect(c.items()).toEqual(['x'])
  expect(db.rows.get('a')?.data).toEqual({ nonsense: true })
})

test('an expired login is signed-out with unsent changes, and no retry loop', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'); c.net.user = null; await tab.sync()
  expect(tab.getState()).toEqual({ at: 'signed-out', unsent: true })
  expect(vi.getTimerCount()).toBe(0)
})

test('a week over the size limit is a clear message and is not sent', async () => {
  const db = server(), c = computer(db), tab = await open(c)
  c.edit('x'.repeat(1_000_001)); await tab.sync()
  expect(tab.getState()).toMatchObject({ at: 'error', message: expect.stringContaining('too large') })
  expect(db.items()).toEqual([])
})

test('the real store opens what comes back with its keys reordered, and refuses a broken copy', async () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } })
  expect(browser.week.read()).toBeNull()
  browser.week.create()
  const raw = browser.week.read()!
  browser.week.adopt(JSON.stringify(reversed(JSON.parse(raw))))
  expect(JSON.parse(browser.week.read()!)).toEqual(JSON.parse(raw))
  expect(() => browser.week.adopt('{"version":1}')).toThrow()
  expect(JSON.parse(browser.week.read()!)).toEqual(JSON.parse(raw))
})

// Random days with two devices. `writers` says which of them edit.
const steps = (writers: number[]) => fc.array(fc.oneof(
  { weight: 4, arbitrary: fc.record({ do: fc.constant('edit' as const), on: fc.constantFrom(...writers) }) },
  { weight: 4, arbitrary: fc.record({ do: fc.constantFrom('sync' as const, 'look' as const), on: fc.constantFrom(0, 1) }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constantFrom('offline' as const, 'online' as const, 'lose' as const, 'reopen' as const, 'week' as const, 'keepMine' as const, 'keepTheirs' as const), on: fc.constantFrom(0, 1) }) },
), { maxLength: 40, size: 'max' })

async function play(script: { do: string; on: number }[]) {
  const db = server(), computers = [computer(db), computer(db)]
  const tabs = [await open(computers[0]), await open(computers[1])]
  const made: string[] = []
  let conflicts = 0
  for (const s of script) {
    const c = computers[s.on], tab = tabs[s.on]
    if (s.do === 'edit') { const id = `e${made.length}`; made.push(id); c.edit(id) }
    else if (s.do === 'sync' || s.do === 'look') await tab.sync(s.do === 'look')
    else if (s.do === 'offline' || s.do === 'online') c.net.online = s.do === 'online'
    else if (s.do === 'lose') c.net.loseReply = true
    else if (s.do === 'week') c.nextWeek()
    else if (s.do === 'reopen') { vi.clearAllTimers(); tabs[s.on] = await open(c) }
    else if (tab.getState().at === 'conflict') await tab.choose(s.do === 'keepMine' ? 'this device' : 'other device').catch(() => {})
    conflicts += tabs.filter((t) => t.getState().at === 'conflict').length
  }
  for (const c of computers) { c.net.online = true; c.net.loseReply = false }
  for (const i of [0, 1, 0, 1]) await tabs[i].sync(true)
  return { db, computers, tabs, made, conflicts }
}

test('random days on two devices: no edit is lost without a conflict being shown', async () => {
  await fc.assert(fc.asyncProperty(steps([0, 1]), async (script) => {
    const { db, computers, tabs, made } = await play(script)
    const kept = [...db.items(), ...computers.flatMap((c) => c.downloads.flatMap((d) => (JSON.parse(d) as Week).items))]
    computers.forEach((c, i) => {
      if (tabs[i].getState().at === 'conflict') kept.push(...c.items())
      else expect(c.items()).toEqual(db.items())
    })
    expect(made.filter((id) => !kept.includes(id))).toEqual([])
  }), { numRuns: 1500 })
}, 50_000)

test('random days with one writer never show a conflict', async () => {
  await fc.assert(fc.asyncProperty(steps([0]), async (script) => {
    const { db, made, conflicts } = await play(script)
    expect(conflicts).toBe(0)
    expect(db.items()).toEqual(made)
  }), { numRuns: 1500 })
}, 50_000)

test('work typed before the first read is not lost when auth.ts says whose it is', async () => {
  const db = server(), phone = computer(db)
  db.write('a', { weekStart: 1, items: ['x'] })
  phone.storage.set('semita.owner', 'a')
  phone.edit('typed offline')
  const tab = await open(phone)
  expect(tab.getState().at).toBe('conflict')
  expect(phone.items()).toEqual(['typed offline'])
  phone.storage.set('semita.owner', 'b'); phone.storage.delete('semita.sync')
  await tab.sync(true)
  expect(phone.items()).toEqual(['x']) // someone else's week is still removed first
})

test('"Delete everything" after a first save whose reply was lost is not undone', async () => {
  const db = server(), c = computer(db)
  c.storage.set('semita.owner', 'a')
  c.edit('old')
  c.net.loseReply = true
  const tab = c.tab()
  await tab.start(() => {}).catch(() => {})
  expect(db.items()).toEqual(['old'])
  c.device.week.reset()
  await tab.flush().catch(() => {})
  await vi.advanceTimersByTimeAsync(120_000)
  expect([c.items(), db.items()]).toEqual([[], []])
})
