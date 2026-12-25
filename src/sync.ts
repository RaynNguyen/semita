import type { Assignment } from './connect/imports'
import type { CalendarEvent } from './connect/events'
import { makeRoom } from './busy'
import { courseId, courseNamed, courseIds, dayOf, home, LAST_DATE_DAY, TODAY, type Course, type Deadline } from './data'
import { wasRemoved, workKey } from './imports'
import type { Snapshot } from './store'

/** What the student chose for this name. A course they have since removed counts as left out, also one still marked as inside a shared class. */
export const picked = (state: Snapshot, name: string): Course | 'skip' | null => { const p = state.picks?.[name]; return p === undefined ? null : p === 'skip' ? p : courseIds.includes(home(p)) && !state.courses?.some((c) => c.id === p && c.off) ? home(p) : 'skip' }
/** The course of one Schoology item, 'skip' if the student left it out, or null when they still have to choose. */
export const courseOf = (state: Snapshot, x: Assignment): Course | 'skip' | null => picked(state, x.uid ?? '') ?? picked(state, x.course) ?? courseNamed(x.course) ?? courseId(x.title)

/** Replaces what the last sync added, so work moved or removed in Schoology is too. What the student added, ticked off or still owes stays. */
export function syncSchoology(state: Snapshot, items: readonly Assignment[]): Deadline[] {
  // Schoology drops past work from its list, so overdue, finished and email-moved work is kept even when the item is gone.
  const own = state.deadlines.filter((d) => !d.src || ((d.done || d.edited || d.day <= TODAY) && !items.some((x) => x.uid === d.src)))
  return [...own, ...items.flatMap((x): Deadline[] => {
    const old = state.deadlines.find((d) => d.src === x.uid)
    const course = courseOf(state, x), day = old?.edited ? old.day : dayOf(x.dueDate)
    if (!course || course === 'skip') return []
    if (!old?.edited && !(day >= 0 && day <= LAST_DATE_DAY)) return old ? [old] : []
    const found = old?.edited ? old : { day, title: x.title, course, src: x.uid, ...(old?.done && { done: true }), ...(old?.topics && { topics: old.topics }), ...(old?.kind && { kind: old.kind }) }
    return wasRemoved(state.picks, found) || (!old?.edited && own.some((d) => workKey({ ...d, course: home(d.course) }) === workKey(found))) ? [] : [found]
  })]
}

/** Stores the busy times next to those the student typed, and moves the sessions they cover. */
export function syncEvents(state: Snapshot, events: readonly CalendarEvent[]) {
  const next = { ...state, events: [...(state.events ?? []).filter((e) => e.own), ...events.map(({ date, ...e }) => ({ ...e, day: dayOf(date) }))] }
  const { plan, moved, unplaced } = makeRoom(next)
  return { patch: { events: next.events, ...((moved > 0 || unplaced > 0) && { plan }) }, moved, unplaced }
}
