import type { Assignment } from './connect/imports'
import type { CalendarEvent } from './connect/events'
import { makeRoom } from './busy'
import { courseId, dayOf, LAST_DATE_DAY, type Course, type Deadline } from './data'
import type { Snapshot } from './store'

const same = (a: Deadline, b: Deadline) => a.course === b.course && a.day === b.day && a.title.toLowerCase() === b.title.toLowerCase()

/** The course of one Schoology item, 'skip' if the student left it out, or null when they still have to choose. */
export const courseOf = (state: Snapshot, x: Assignment): Course | 'skip' | null => state.picks?.[x.uid ?? ''] ?? state.picks?.[x.course] ?? courseId(x.course) ?? courseId(x.title)

/** Replaces what the last sync added, so work moved or removed in Schoology is too. What the student added stays. */
export function syncSchoology(state: Snapshot, items: readonly Assignment[]): Deadline[] {
  // Schoology drops past work from its list, so a date an email moved later is kept even when the item is gone.
  const own = state.deadlines.filter((d) => !d.src || (d.edited && d.day >= 0 && !items.some((x) => x.uid === d.src)))
  return [...own, ...items.flatMap((x): Deadline[] => {
    const edited = state.deadlines.find((d) => d.src === x.uid && d.edited)
    const course = courseOf(state, x), day = edited?.day ?? dayOf(x.dueDate)
    if (!course || course === 'skip' || day < 0 || day > LAST_DATE_DAY) return []
    const found = edited ?? { day, title: x.title, course, src: x.uid }
    return own.some((d) => same(d, found)) ? [] : [found]
  })]
}

/** Stores the busy times next to those the student typed, and moves the sessions they cover. */
export function syncEvents(state: Snapshot, events: readonly CalendarEvent[]) {
  const next = { ...state, events: [...(state.events ?? []).filter((e) => e.own), ...events.map(({ date, ...e }) => ({ ...e, day: dayOf(date) }))] }
  const { plan, moved, unplaced } = makeRoom(next)
  return { patch: { events: next.events, ...((moved > 0 || unplaced > 0) && { plan }) }, moved, unplaced }
}
