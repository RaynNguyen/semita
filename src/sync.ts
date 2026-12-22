import type { Assignment } from './connect/imports'
import type { CalendarEvent } from './connect/events'
import { makeRoom } from './busy'
import { courseId, dayOf, LAST_DATE_DAY, type Course, type Deadline } from './data'
import type { Snapshot } from './store'

const same = (a: Deadline, b: Deadline) => a.course === b.course && a.day === b.day && a.title.toLowerCase() === b.title.toLowerCase()

const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone
/** The day an item is due where the student is; sv-SE prints it as YYYY-MM-DD. */
export const dueDay = (x: Assignment, zone = here()) => dayOf(x.dueAt ? new Date(x.dueAt).toLocaleDateString('sv-SE', { timeZone: zone }) : x.dueDate)

/** The course of one Schoology item, 'skip' if the student left it out, or null when they still have to choose. */
export const courseOf = (state: Snapshot, x: Assignment): Course | 'skip' | null => state.picks?.[x.uid ?? ''] ?? state.picks?.[x.course] ?? courseId(x.course) ?? courseId(x.title)

/** Replaces what the last sync added, so work moved or removed in Schoology is too. What the student added stays. */
export function syncSchoology(state: Snapshot, items: readonly Assignment[], zone?: string): Deadline[] {
  const own = state.deadlines.filter((d) => !d.src)
  return [...own, ...items.flatMap((x): Deadline[] => {
    const course = courseOf(state, x), day = dueDay(x, zone)
    if (!course || course === 'skip' || day < 0 || day > LAST_DATE_DAY) return []
    const edited = state.deadlines.find((d) => d.src === x.uid && d.edited)
    const found = edited ?? { day, title: x.title, course, src: x.uid }
    return own.some((d) => same(d, found)) ? [] : [found]
  })]
}

/** Stores the busy times and moves the sessions they cover. */
export function syncEvents(state: Snapshot, events: readonly CalendarEvent[]) {
  const next = { ...state, events: events.map(({ date, ...e }) => ({ ...e, day: dayOf(date) })) }
  const { plan, moved, unplaced } = makeRoom(next)
  return { patch: { events: next.events, ...((moved > 0 || unplaced > 0) && { plan }) }, moved, unplaced }
}
