import { useSyncExternalStore } from 'react'
import { parseEvents } from './connect/events'
import { parseSchoology, type Assignment } from './connect/imports'
import { isoOf, ME } from './data'
import { getState, update } from './state'
import { syncEvents, syncSchoology } from './sync'

export type Kind = 'schoology' | 'google'
type Status = { on: boolean; busy: boolean; at?: Date; error?: string; note?: string }
type All = { ready: boolean; schoology: Status; google: Status; work: Assignment[] }

const off: Status = { on: false, busy: false }
let all: All = { ready: false, schoology: off, google: off, work: [] }
const listeners = new Set<() => void>()
const set = (patch: Partial<All>) => { all = { ...all, ...patch }; listeners.forEach((f) => f()) }
const mark = (kind: Kind, patch: Partial<Status>) => set({ [kind]: { ...all[kind], ...patch } })
export const useConnections = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => all)

const failure = (e: unknown) => e instanceof Error ? e.message : String(e)
async function call(path: string, init?: RequestInit) {
  const res = await fetch('/connect' + path, init).catch(() => { throw new Error('Semita on this Mac did not answer. Is it still running?') })
  const value = await res.json()
  if (!res.ok) throw new Error(value.error)
  return value
}
const some = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

function apply(kind: Kind, text: string) {
  if (kind === 'schoology') {
    const { deadlines, errors } = parseSchoology(text, Intl.DateTimeFormat().resolvedOptions().timeZone)
    set({ work: deadlines })
    update({ deadlines: syncSchoology(getState(), deadlines) })
    return errors.length ? `${some(errors.length, 'item')} could not be read.` : undefined
  }
  const { events, skipped } = parseEvents(text, isoOf(0), isoOf(35))
  const { patch, moved, unplaced } = syncEvents(getState(), events)
  update(patch)
  return [moved && `${some(moved, 'session')} moved to make room.`, unplaced && `${some(unplaced, 'session')} no longer ${unplaced === 1 ? 'fits' : 'fit'}.`,
    skipped && `${some(skipped, 'event')} could not be read.`].filter(Boolean).join(' ') || undefined
}

/** Fetches a calendar and updates the week; with a link, saves the link first if it works. */
export async function sync(kind: Kind, link?: string) {
  mark(kind, { busy: true, error: undefined })
  try {
    const { text } = await call('/' + kind, link === undefined ? undefined : { method: 'POST', body: link })
    mark(kind, { on: true, at: new Date(), note: apply(kind, text) })
  } catch (e) { mark(kind, { error: failure(e) }) }
  mark(kind, { busy: false })
}

/** Forgets the link and removes what it brought in. */
export async function disconnect(kind: Kind) {
  try {
    await call('/' + kind, { method: 'DELETE' })
    if (kind === 'schoology') { set({ work: [] }); update({ deadlines: getState().deadlines.filter((d) => !d.src) }) } else update({ events: undefined })
    set({ [kind]: off })
  } catch (e) { mark(kind, { error: failure(e) }) }
}
export async function disconnectAll() { await call('', { method: 'DELETE' }); set({ schoology: off, google: off, work: [] }) }

/** Runs once when your own Semita opens. */
export async function start() {
  if (!ME || all.ready) return
  try {
    const kinds: Kind[] = await call('')
    for (const kind of kinds) mark(kind, { on: true })
    set({ ready: true })
    for (const kind of kinds) await sync(kind) // one at a time, so each sees the week the last one left
  } catch (e) { mark('schoology', { error: failure(e) }) }
}
