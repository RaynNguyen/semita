import type { EmailChange } from './ai/types'
import { matchesDeadline, squeezeWeek } from './busy'
import { DAY_LIMIT, DAYS, dayMinutes, dayOf, LAST_DATE_DAY, ME, TODAY, type Deadline } from './data'
import { goneKey, OVERDUE_DAYS } from './imports'
import { isDone } from './progress'
import type { Snapshot } from './store'

const words = (title: string) => title.toLowerCase().match(/[a-z]{3,}|\d+/g)?.filter((w) => !['due', 'the', 'and', 'for'].includes(w)) ?? []
/** For titles with no word to compare, like "PE" or one in another alphabet. */
const name = (title: string) => words(title).join() || title.toLowerCase().trim()
const numbers = (title: string) => (title.match(/\d+/g) ?? []).join()

/** The Unit 4 test is the plan's target date, not an ordinary deadline. */
export function isUnit4Test({ kind, title, course }: EmailChange) {
  const unit = title.match(/unit\s*(\d+|four)/i)?.[1].toLowerCase()
  return !ME && course === 'stats' && /\b(test|exam)\b/i.test(title) && (unit === '4' || unit === 'four' || (!unit && kind === 'moved'))
}

/** The saved deadline an email is about: same course, no conflicting number, and every word of the shorter title in the other. */
export function findDeadline(state: Snapshot, { kind, title, course, date }: EmailChange) {
  const live = (d: Deadline) => +(!d.done && d.day >= TODAY)
  // New work never takes the place of last week's overdue work with the same name.
  if (kind === 'new') return state.deadlines.find((d) => d.day >= TODAY && d.course === course && name(d.title) === name(title))
  const wanted = words(title)
  const shared = (other: string) => words(other).filter((a) => wanted.some((b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))))).length
  const dated = (d: Deadline) => +(kind === 'cancelled' && !!date && d.day === dayOf(date)) // a cancelled one's date says which of two it is
  return state.deadlines
    .filter((d) => d.course === course && shared(d.title) && shared(d.title) >= Math.min(wanted.length, words(d.title).length) && (!numbers(d.title) || !numbers(title) || numbers(d.title) === numbers(title)))
    .sort((a, b) => shared(b.title) - shared(a.title) || dated(b) - dated(a) || live(b) - live(a))[0]
}

/** Removes a deadline and marks it, or the next sync or file would bring it back. */
export function dropDeadline(state: Snapshot, d: Deadline): Partial<Snapshot> {
  // The student may have moved it: the school's other site can still list it on the first date.
  const on = d.src && state.school?.work.find((w) => w.id === d.src)?.on
  const gone = [goneKey(d), ...(d.src ? [d.src] : []), ...(on ? [goneKey({ ...d, day: dayOf(on) })] : [])]
  return { deadlines: state.deadlines.filter((x) => x !== d), picks: { ...state.picks, ...Object.fromEntries(gone.map((k) => [k, 'skip' as const])) } }
}

/** What a confirmed email changes. Empty when a detail is missing or the week already matches. */
export function applyEmail(state: Snapshot, change: EmailChange): Partial<Snapshot> {
  const { kind, title, course, date } = change
  const old = findDeadline(state, change)
  const rest = state.deadlines.filter((d) => d !== old)
  const test = isUnit4Test(change)
  if (kind === 'cancelled') return old && !test ? dropDeadline(state, old) : {}
  const day = date ? dayOf(date) : NaN
  if (!course || !title.trim() || Number.isNaN(day) || day < TODAY - OVERDUE_DAYS || day > LAST_DATE_DAY) return {}
  const patch: Partial<Snapshot> = old?.day === day || (test && !old) ? {} : { deadlines: [...rest, { ...(old?.src && { src: old.src, edited: true }), title: old?.title ?? title.trim(), course, day, ...(old?.done && { done: true }), ...(old?.topics && { topics: old.topics }) }] }
  if (test) return day === state.testDay ? patch : { ...patch, testDay: day, plan: squeezeWeek(state, state.blocked, day).plan }
  if (!old || old.day === day) return patch
  const linked = state.plan.filter((s) => s.beforeDay === old.day && matchesDeadline(s, old))
  if (!linked.length) return patch
  const plan = state.plan.map((s) => linked.includes(s) ? { ...s, beforeDay: day } : s)
  return { ...patch, plan: squeezeWeek({ ...state, plan }, state.blocked, state.testDay).plan }
}

/** Everything the student should see before saving this week. */
export function problems(state: Snapshot) {
  const { plan, blocked } = state
  return [
    ...plan.filter((s) => s.day < 0).map((s) => `${s.title} has no free slot.`),
    ...plan.filter((s) => blocked.includes(s.day) && !isDone(state, s)).map((s) => `${s.title} is on ${DAYS[s.day]}, a day you marked busy.`),
    ...dayMinutes(plan).flatMap((min, d) => (min > DAY_LIMIT ? [`${DAYS[d]} has ${min} minutes, above your ${DAY_LIMIT}-minute limit.`] : [])),
  ]
}
