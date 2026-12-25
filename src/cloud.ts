import { useSyncExternalStore } from 'react'
import { client } from './auth'
import { getState, reset, restore, roll, subscribe, update } from './state'
import { exportAll, key } from './store'

export type SaveState =
  | { at: 'loading' | 'saving' | 'saved' }
  | { at: 'offline' | 'signed-out'; unsent: boolean } // signed-out: the login ran out
  | { at: 'error'; message: string }
  | { at: 'conflict'; theirs: Date } // another device saved a different week

export type Row = { rev: number; data: unknown; at: Date }
/** The network. Every method throws CloudError. */
export type Net = {
  user(): Promise<string | null>
  read(user: string): Promise<Row | null>
  insert(user: string, data: unknown): Promise<number | null> // the new rev; null if a row is already there
  update(user: string, data: unknown, from: number): Promise<number | null> // null if the row is no longer at `from`
}
export class CloudError extends Error {
  kind: 'offline' | 'auth' | 'large' | 'other'
  constructor(kind: CloudError['kind'], message: string = kind) { super(message); this.kind = kind }
}
export type Device = {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  week: {
    read(): string | null // the saved week; throws if it is damaged
    create(): void // saves the week on screen, when nothing is saved yet
    adopt(raw: string): void // throws, changing nothing, if raw is not a valid week
    roll(newest?: boolean): boolean | void // true if it moved missed work, which is a change to send; false leaves it where it is
    reset(): void
  }
  download(name: string, text: string): void
  lock<T>(f: () => Promise<T>): Promise<T> // one tab at a time
}

export const recordKey = 'semita.sync'
/** What this device knows: whose week it holds, the server rev it is based on, a hash of that content, and of the last content put on the wire. */
type Record_ = { user: string; rev: number; base: string; sent: string }
const limit = 1_000_000
const tooLarge = 'This week is too large to save online. It is still saved on this device.'

// jsonb does not keep key order, so content is compared with sorted keys.
const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v
// cyrb53: the record holds hashes, so it does not take a second and third copy of the week out of browser storage.
function hash(data: unknown) {
  const s = JSON.stringify(sorted(data))
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${s.length}:${4294967296 * (2097151 & b) + (a >>> 0)}`
}

export function createCloud(net: Net, device: Device) {
  const { storage, week } = device
  let state: SaveState = { at: 'loading' }
  const listeners = new Set<() => void>()
  const set = (next: SaveState) => {
    if (JSON.stringify(next) === JSON.stringify(state)) return
    state = next
    listeners.forEach((f) => f())
  }
  const record = (): Record_ | null => {
    try {
      const r = JSON.parse(storage.getItem(recordKey) ?? 'null')
      return r && typeof r.user === 'string' && typeof r.rev === 'number' ? r : null
    } catch { return null } // unreadable: the week counts as unsent, so it can only conflict, never be lost
  }
  const remember = (r: Record_) => storage.setItem(recordKey, JSON.stringify(r))
  const local = () => {
    let raw = week.read()
    // "Delete everything" removes the saved week. If the server has a copy, or may have one, the empty week is a change to send.
    if (raw === null && (record()?.base || record()?.sent)) { week.create(); raw = week.read() }
    return raw === null ? null : JSON.parse(raw) as unknown
  }
  // A send that was never confirmed may have landed, so it counts as unsent even if the change was undone since.
  const unconfirmed = (r: Record_) => !!r.sent && r.sent !== r.base
  const unsent = () => {
    try {
      const data = local(), r = record()
      return data !== null && (!r || hash(data) !== r.base || unconfirmed(r))
    } catch { return true }
  }

  /** The record for whoever is signed in. Someone else's week is removed before anything is read or sent. */
  function mine(user: string) {
    const r = record()
    if (r?.user === user) return r
    // With no record, only the owner auth.ts wrote down says whose week this is. Theirs is kept, and can only conflict.
    if (r || storage.getItem('semita.owner') !== user) week.reset()
    const fresh = { user, rev: -1, base: '', sent: '' } // -1: no row seen; a real rev may be 0
    remember(fresh)
    return fresh
  }

  /** Puts the server's copy on this device. A copy the store rejects leaves everything as it was. */
  function take(r: Record_, row: Row) {
    try { week.adopt(JSON.stringify(row.data)) } catch (e) {
      throw new CloudError('other', `The copy saved online could not be opened, so this device’s week was left alone. ${e instanceof Error ? e.message : ''}`)
    }
    const caught = week.roll()
    remember({ ...r, rev: row.rev, base: hash(caught ? row.data : local()), sent: '' }) // a new week rolled here is not a change to send
  }

  /** Brings the record up to the server's row. False: both sides changed, the student must choose. */
  function reconcile(r: Record_, row: Row) {
    if (row.rev === r.rev) return true
    const data = local(), here = data === null ? null : hash(data), there = hash(row.data)
    // Our own save (reply lost) is checked before a clean take, or undoing a change would be overwritten by it.
    if (here === there || (here !== null && there === r.sent)) remember({ ...r, rev: row.rev, base: there, sent: there })
    else if (here === null || (here === r.base && !unconfirmed(r))) take(r, row)
    // Only the rev moved. After a send without a reply, two steps may also mean: ours landed, then another device took it back out.
    else if (there === r.base && !(unconfirmed(r) && row.rev > r.rev + 1)) remember({ ...r, rev: row.rev, sent: there })
    else { set({ at: 'conflict', theirs: row.at }); return false }
    return true
  }

  /** Waits for an answer, and refuses it if this student signed out meanwhile: writing it down would put their week back on the computer. */
  const still = async <T>(user: string, answer: Promise<T>) => {
    const got = await answer
    if (await net.user() !== user) throw new CloudError('auth')
    return got
  }
  let seen = false // the server row has been read, and what it held is on this device
  async function exchange(user: string, look: boolean) {
    for (let tries = 0; tries < 4; tries++) {
      let r = mine(user)
      // An unconfirmed send is read for before `sent` is overwritten, or our own save would look like someone else's.
      if (look || r.rev < 0 || unconfirmed(r) || state.at === 'conflict') {
        const row = await still(user, net.read(user))
        if (row) {
          const settled = reconcile(r, row)
          seen = true
          if (!settled) return
        } else {
          seen = true
          if (local() === null) week.create()
          const data = local()
          if (data === null) throw new CloudError('other', 'This browser’s storage is full or turned off.')
          r = { ...mine(user), sent: hash(data) }
          remember(r)
          const rev = await still(user, net.insert(user, checked(data)))
          if (rev === null) continue
          remember({ ...r, rev, base: r.sent })
        }
        r = mine(user)
      }
      const data = local()
      if (data === null || (hash(data) === r.base && !unconfirmed(r))) return set({ at: 'saved' })
      set({ at: 'saving' })
      const sent = hash(data)
      // Content equal to the base is only sent again after a lost reply. Until this one is answered there is no base, or a new week would pass for confirmed.
      r = { ...r, sent, ...(sent === r.base && { base: '' }) }
      remember(r) // before the request: if the reply is lost, the next read recognises this content as ours
      const rev = await still(user, net.update(user, checked(data), r.rev))
      if (rev === null) { look = true; continue }
      remember({ ...r, rev, base: r.sent })
      return set(unsent() ? { at: 'saving' } : { at: 'saved' })
    }
    throw new CloudError('other', 'The online copy keeps changing. Trying again.')
  }
  const checked = (data: unknown) => {
    if (new TextEncoder().encode(JSON.stringify(data)).length > limit) throw new CloudError('large')
    return data
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let wait = 0 // back-off before the next retry
  const later = (ms: number, look = false) => { clearTimeout(timer); timer = setTimeout(() => void sync(look), ms) }
  function failed(e: unknown) {
    const kind = e instanceof CloudError ? e.kind : 'other'
    if (kind === 'auth') return set({ at: 'signed-out', unsent: unsent() }) // no retry until something happens
    if (kind === 'large') return set({ at: 'error', message: tooLarge })
    set(kind === 'offline' ? { at: 'offline', unsent: unsent() } : { at: 'error', message: e instanceof Error ? e.message : String(e) })
    wait = Math.min(wait * 2 || 2000, 60_000)
    later(wait, true)
  }

  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(f: () => Promise<T>) => {
    const next = queue.then(() => device.lock(f))
    queue = next.catch(() => {})
    return next
  }
  const signedIn = async () => {
    const user = await net.user()
    if (!user) throw new CloudError('auth')
    return user
  }
  /** One exchange with the server. `look` reads the row first, even if this device thinks it is current. */
  const sync = (look = false) => inTurn(async () => {
    clearTimeout(timer)
    try {
      await exchange(await signedIn(), look)
      wait = 0
      if (state.at === 'saving') later(1500)
    } catch (e) { failed(e) }
  })

  let started: Promise<boolean> | undefined
  return {
    getState: () => state,
    subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } },
    unsent,
    sync,
    /** Call after every change to the week. */
    changed() {
      if (!unsent()) return state.at === 'conflict' ? later(0, true) : undefined // another tab may have settled it
      if (state.at === 'saved') set({ at: 'saving' })
      later(1500)
    },
    /** Sends at once, for a page being hidden. */
    hidden() { if (unsent()) void sync() },
    /** True if the first read worked. Never throws. */
    start: (listen: () => void) => started ??= (async () => {
      await sync(true)
      const ok = seen
      await inTurn(async () => {
        try {
          const clean = !unsent()
          const caught = week.roll(ok)
          const r = record(), data = local()
          if (clean && !caught && r && data !== null) remember({ ...r, base: hash(data), sent: '' })
        } catch (e) { failed(e) }
      })
      listen()
      if (unsent() && state.at !== 'conflict') void sync()
      return ok
    })(),
    async flush() {
      if (!unsent()) return
      await sync()
      if (!unsent()) return
      throw new Error(state.at === 'conflict' ? 'Another device saved a different week. Choose which one to keep first.'
        : state.at === 'offline' ? 'You are offline, so the last changes are not saved online yet.'
        : state.at === 'signed-out' ? 'Your sign-in ran out. Sign in again to save the last changes.'
        : state.at === 'error' ? state.message : 'The last changes are not saved online yet.')
    },
    choose: (keep: 'this device' | 'other device') => inTurn(async () => {
      clearTimeout(timer)
      try {
        const user = await signedIn()
        const r = mine(user), row = await still(user, net.read(user))
        if (row) {
          // The losing copy is downloaded before anything is settled.
          if (keep === 'this device') {
            device.download('semita-other-device.json', JSON.stringify(row.data))
            remember({ ...r, rev: row.rev, base: hash(row.data), sent: '' })
          } else {
            const raw = week.read()
            if (raw !== null) device.download('semita-this-device.json', raw)
            take(r, row)
          }
        }
        set({ at: 'saving' })
        await exchange(user, false)
      } catch (e) {
        if (state.at !== 'conflict') failed(e)
        throw e instanceof CloudError && e.kind === 'offline' ? new Error('You are offline. Try again when you are connected.') : e
      }
    }),
  }
}

// --- The real network and browser ---

type Failure = { code?: string; message: string } | null
function fail(error: Failure, status: number): never {
  const code = error?.code ?? ''
  if (status === 0) throw new CloudError('offline')
  if (status === 401 || status === 403 || code.startsWith('PGRST3') || code === '42501') throw new CloudError('auth')
  if (code === '23503') throw new CloudError('auth') // the login was deleted on another device
  if (code === '23514') throw new CloudError('large')
  throw new CloudError('other', `Saving online failed (${code || status}). Trying again.`)
}
const soon = () => AbortSignal.timeout(15_000)
const table = async () => (await client()).from('saves')

export const supabaseNet: Net = {
  async user() {
    const { data, error } = await (await client()).auth.getSession()
    if (error?.name === 'AuthRetryableFetchError') throw new CloudError('offline')
    const id = data.session?.user.id ?? null
    // auth.ts records whose week this device holds. Another login's session must not read or write it.
    const owner = globalThis.localStorage?.getItem('semita.owner')
    return owner && owner !== id ? null : id
  },
  async read(user) {
    const { data, error, status } = await (await table()).select('data, rev, updated_at').eq('user_id', user).retry(false).abortSignal(soon()) // its own retries take 7 seconds, and this file already has some
    if (error) fail(error, status)
    const row = data[0]
    return row ? { rev: row.rev, data: row.data, at: new Date(row.updated_at) } : null
  },
  async insert(user, value) {
    const { data, error, status } = await (await table()).insert({ user_id: user, data: value }).select('rev').abortSignal(soon())
    if (error?.code === '23505') return null
    if (error) fail(error, status)
    return data[0].rev
  },
  async update(user, value, from) {
    const { data, error, status } = await (await table()).update({ data: value, rev: from + 1 }).eq('user_id', user).eq('rev', from).select('rev').abortSignal(soon())
    if (error?.code === '40001') return null
    if (error) fail(error, status)
    return data[0]?.rev ?? null
  },
}

export const browser: Device = {
  storage: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) },
  week: {
    read: () => { const raw = exportAll(); return raw === 'null' ? null : raw },
    create: () => update({}),
    adopt: restore,
    roll,
    reset,
  },
  download(name, text) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  },
  lock: (f) => (globalThis.navigator?.locks ? navigator.locks.request(recordKey, f) : f()) as ReturnType<typeof f>,
}

const cloud = createCloud(supabaseNet, browser)
let looking: Promise<void> | undefined
/** Coming back to the tab asks twice, here and for the school's data. One read answers both. */
const look = () => looking ??= cloud.sync(true).finally(() => { looking = undefined })

/** The student is being asked which week to keep. */
export const asking = () => cloud.getState().at === 'conflict'
export const useSaveState = (): SaveState => useSyncExternalStore(cloud.subscribe, cloud.getState)
/** Reads the newest save, then rolls the week, then sends every change. Runs once, when a signed-in page opens.
 * True once that first read worked (also when there was no save yet); false if offline, signed out or it failed. */
export const startCloud = (): Promise<boolean> => cloud.start(() => {
  let seen = getState()
  subscribe(() => { if (getState() !== seen) { seen = getState(); queueMicrotask(cloud.changed) } })
  addEventListener('online', () => void cloud.sync(true))
  addEventListener('storage', (e) => { if (e.key === key || e.key === recordKey) cloud.changed() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloud.hidden(); else void look() })
  addEventListener('pagehide', () => cloud.hidden())
})
/** Gets what another device saved, before something here changes the week. */
export const pull = async (): Promise<void> => look()
/** Sends anything unsent now. Throws if it could not. */
export const flush = (): Promise<void> => cloud.flush()
/** Ends a conflict. The week not chosen is downloaded as a backup file first. */
export const choose = (keep: 'this device' | 'other device'): Promise<void> => cloud.choose(keep)
