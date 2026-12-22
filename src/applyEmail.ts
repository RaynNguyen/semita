import type { EmailChange } from './ai/types'
import { DAY_LIMIT, DAYS, dayMinutes, dayOf, TODAY } from './data'
import { squeeze } from './engine/planner'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

const words = (title: string) => title.toLowerCase().match(/[a-z]{3,}|\d+/g)?.filter((w) => !['due', 'the', 'and', 'for'].includes(w)) ?? []
const numbers = (title: string) => (title.match(/\d+/g) ?? []).join()

/** The Unit 4 test is the plan's target date, not an ordinary deadline. */
export function isUnit4Test({ kind, title, course }: EmailChange) {
  const unit = title.match(/unit\s*(\d+|four)/i)?.[1].toLowerCase()
  return course === 'stats' && /\b(test|exam)\b/i.test(title) && (unit === '4' || unit === 'four' || (!unit && kind === 'moved'))
}

/** The saved deadline an email is about: same course, no conflicting number, most words in common. */
export function findDeadline(state: Snapshot, { kind, title, course }: EmailChange) {
  if (kind === 'new') return state.deadlines.find((d) => d.course === course && words(d.title).join() === words(title).join())
  const wanted = words(title)
  const shared = (other: string) => words(other).filter((a) => wanted.some((b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))))).length
  return state.deadlines
    .filter((d) => d.course === course && shared(d.title) && (!numbers(d.title) || !numbers(title) || numbers(d.title) === numbers(title)))
    .sort((a, b) => shared(b.title) - shared(a.title))[0]
}

// The engine does not know about busy days, so each one is filled while it plans.
function replan({ blocked }: Snapshot, plan: Study[], testDay: number) {
  const full = blocked.filter((day) => day < testDay).map((day): Study => ({ id: `busy-${day}`, day, title: 'Busy', start: 840, dur: 480, course: 'stats' }))
  return squeeze([...plan, ...full], { type: 'deadline', date: testDay }, { today: TODAY }).plan.filter((s) => !full.some((f) => f.id === s.id))
}

/** What a confirmed email changes. Empty when a detail is missing or the week already matches. */
export function applyEmail(state: Snapshot, change: EmailChange): Partial<Snapshot> {
  const { kind, title, course, date } = change
  const old = findDeadline(state, change)
  const rest = state.deadlines.filter((d) => d !== old)
  const test = isUnit4Test(change)
  if (kind === 'cancelled') return old && !test ? { deadlines: rest } : {}
  const day = date ? dayOf(date) : NaN
  if (!course || !title.trim() || Number.isNaN(day)) return {}
  const patch: Partial<Snapshot> = old?.day === day || (test && !old) ? {} : { deadlines: [...rest, { title: old?.title ?? title.trim(), course, day }] }
  if (test) return day === state.testDay ? patch : { ...patch, testDay: day, plan: replan(state, state.plan, day) }
  if (!old || old.day === day || !state.plan.some((s) => s.course === course && s.beforeDay === old.day)) return patch
  const plan = state.plan.map((s) => (s.course === course && s.beforeDay === old.day ? { ...s, beforeDay: day } : s))
  return { ...patch, plan: plan.some((s) => s.day >= (s.beforeDay ?? Infinity)) ? replan(state, plan, state.testDay) : plan }
}

/** Everything the student should see before saving this week. */
export function problems({ plan, blocked }: Snapshot) {
  return [
    ...plan.filter((s) => s.day < 0).map((s) => `${s.title} has no free slot.`),
    ...plan.filter((s) => blocked.includes(s.day)).map((s) => `${s.title} is on ${DAYS[s.day]}, a day you marked busy.`),
    ...dayMinutes(plan).flatMap((min, d) => (min > DAY_LIMIT ? [`${DAYS[d]} has ${min} minutes, above your ${DAY_LIMIT}-minute limit.`] : [])),
  ]
}
