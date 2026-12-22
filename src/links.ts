import { useSyncExternalStore } from 'react'
import { parseEvents } from './connect/events'
import type { Assignment } from './connect/imports'
import { readAssignments, readGrades, savedAt } from './connect/tools'
import { isoOf, ME } from './data'
import { getState, update } from './state'
import { syncEvents, syncSchoology } from './sync'

export type Kind = 'schoology' | 'powerschool' | 'google'
type Status = { on: boolean; busy: boolean; at?: Date; error?: string; note?: string }
type All = { schoology: Status; powerschool: Status; google: Status; work: Assignment[] }

const off: Status = { on: false, busy: false }
let all: All = { schoology: off, powerschool: off, google: off, work: [] }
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
    const { deadlines, skipped } = readAssignments(text)
    set({ work: deadlines })
    update({ deadlines: syncSchoology(getState(), deadlines) })
    return skipped ? `${some(skipped, 'item')} could not be read.` : undefined
  }
  if (kind === 'powerschool') return update({ grades: readGrades(text) })
  const { events, skipped } = parseEvents(text, isoOf(0), isoOf(35))
  const { patch, moved, unplaced } = syncEvents(getState(), events)
  update(patch)
  return [moved && `${some(moved, 'session')} moved to make room.`, unplaced && `${some(unplaced, 'session')} no longer ${unplaced === 1 ? 'fits' : 'fit'}.`,
    skipped && `${some(skipped, 'event')} could not be read.`].filter(Boolean).join(' ') || undefined
}

/** Reads the last copy and updates the week. With a body it posts first: Google's link is saved if it works, a school tool runs. */
export async function sync(kind: Kind, body?: string) {
  mark(kind, { busy: true, error: undefined })
  try {
    const { text } = await call('/' + kind, body === undefined ? undefined : { method: 'POST', body })
    mark(kind, { on: true, at: kind === 'google' ? new Date() : savedAt(text), note: apply(kind, text) || undefined })
  } catch (e) { mark(kind, { error: failure(e) }) }
  mark(kind, { busy: false })
}

/** Reads the school files again, for a course that was just added. */
export async function reread() { for (const kind of ['schoology', 'powerschool'] as const) if (all[kind].on) await sync(kind) }

/** Forgets the Google link and removes its events. */
export async function disconnect() {
  try {
    await call('/google', { method: 'DELETE' })
    update({ events: getState().events?.filter((e) => e.own) })
    set({ google: off })
  } catch (e) { mark('google', { error: failure(e) }) }
}
export async function disconnectAll() { await call('', { method: 'DELETE' }); set({ google: off, work: [] }) }

let started = false
/** Runs once when your own Semita opens. */
export async function start() {
  if (!ME || started) return
  started = true
  try {
    const kinds: Kind[] = await call('')
    for (const kind of kinds) mark(kind, { on: true })
    for (const kind of kinds) await sync(kind) // one at a time, so each sees the week the last one left
  } catch (e) { mark('schoology', { error: failure(e) }) }
}
