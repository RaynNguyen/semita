import type { BusyChange } from './ai/types'
import { DAYS, DAY_LIMIT, dayMinutes, CLOCK, GOAL, LAST_DATE_DAY, ME, opens, TODAY, type Deadline } from './data'
import { rebuildMissed, squeeze } from './engine/planner'
import type { Event, Result, Study } from './engine/types'
import { ACCOUNT, REAL } from './mode'
import { isDone, skillName } from './progress'
import type { Snapshot } from './store'

const LAST = DAYS.length - 1

const COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven']
const DAY = '(today|tomorrow|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)'
const BUSY = new RegExp(`^(?:(?:i['’]?m|i am|i['’]?ll be|i will be) )?(?:(?:busy|away|sick) )?(?:(?:for|on|from|all|all day|all day on) )?(?:(?:the|this) )?(?:next (\\d+|${COUNT.join('|')}) days?|(weekend)|${DAY}(?:( ?[-–] ?| to | through | and )${DAY})?)[.!]?$`, 'i')
const dayIn = (word: string) => /^to/i.test(word) ? TODAY + Number(/^tom/i.test(word)) : DAYS.findIndex((d) => word.toLowerCase().startsWith(d.toLowerCase()))

/** Reads only a whole sentence like "I'm busy the next 2 days" or "busy Friday". Anything with more meaning goes to the model. */
export function parseBusy(text: string): BusyChange | null {
  const [, count, weekend, first, join, second] = BUSY.exec(text.trim()) ?? []
  if (count) return checkBusy({ type: 'block', from: TODAY, to: TODAY + (Number(count) || COUNT.indexOf(count.toLowerCase()) + 1) - 1 })
  if (weekend) return checkBusy({ type: 'block', from: 5, to: 6 })
  if (!first) return null
  const from = dayIn(first), to = second ? dayIn(second) : from
  // "Tuesday and Thursday" has a gap, so the student picks those days.
  return join?.trim().toLowerCase() === 'and' && to !== from + 1 ? null : checkBusy({ type: 'block', from, to })
}

const TIME = '(\\d{1,2})(?::([0-5]\\d))? ?(am|pm)?'
const HOURS = `(?:(?:from |between |at )?${TIME}(?: ?[-–] ?| to | until | till | and )${TIME}|after ${TIME})`
const WHO = "^(?:(?:i['’]?m|i am|i['’]?ll be|i will be) )?(?:(?:busy|away) )?(?:on )?"
const PART = [new RegExp(`${WHO}${DAY},? ${HOURS}[.!]?$`, 'i'), new RegExp(`${WHO}${HOURS},? (?:on )?${DAY}[.!]?$`, 'i')]

/** Reads busy hours on one day, like "busy tomorrow 4 to 6" or "Friday after 7pm". */
export function parseHours(text: string): Event | null {
  const parts = PART[0].exec(text.trim())?.slice(1) ?? (([, ...m]) => m.length ? [m[9], ...m.slice(0, 9)] : null)(PART[1].exec(text.trim()) ?? [])
  if (!parts) return null
  const [word, h1, m1, half1, h2, m2, half2, h3, m3, half3] = parts, day = dayIn(word)
  const at = (h: string, m = '0', half?: string) => {
    const n = Number(h)
    return n > 23 || (half && (n < 1 || n > 12)) ? NaN : (half ? (n % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : n) * 60 + Number(m)
  }
  // Without am or pm, "4 to 6" is in the afternoon and "9 to 11" in the evening, or in the morning on a day without school.
  const starts = (h: string, m?: string, half?: string) => {
    const t = at(h, m, half), pm = t + 720
    return half || t >= 720 ? [t] : t < 480 && !half2 ? [pm] : t < 480 || opens(day) > 720 ? [pm, t] : [t, pm]
  }
  const endOf = (start: number) => { const t = at(h2, m2, half2); return !half2 && t <= start ? t + 720 : t }
  const start = h3 ? starts(h3, m3, half3)[0] : starts(h1, m1, half1).find((t) => t < endOf(t) && endOf(t) <= 1440) ?? NaN
  const end = h3 ? 1440 : endOf(start)
  return day >= TODAY && start < end && end <= 1440 && (day > TODAY || end > CLOCK) ? { title: 'Busy', own: true, day, start, dur: end - start } : null
}

/** The model's answer is data: keep it only if it names real days from today on. */
export function checkBusy(change: unknown): BusyChange | null {
  const c = change as BusyChange | null
  if (c?.type === 'deadline') return Number.isInteger(c.date) && c.date > TODAY && c.date <= LAST_DATE_DAY ? { type: 'deadline', date: c.date } : null
  if (c?.type !== 'block' || !Number.isInteger(c.from) || !Number.isInteger(c.to) || c.from > c.to) return null
  const from = Math.max(TODAY, c.from), to = Math.min(LAST, c.to)
  return from <= to ? { type: 'block', from, to } : null
}

/** Why a sentence the model understood must not change the plan: only the Unit 4 test moves here, and free time is not busy time. */
export function refusal(text: string, { type }: BusyChange): string | null {
  if (type === 'deadline') return !REAL && !/\b(homework|hw|quiz|essay|project|lab|assignment|worksheet)\b/i.test(text) && /\bunit (4|four)\b|\bstat(s|istics)?\b|^\s*((my|the) )?(test|exam)\b/i.test(text) ? null : ME ? 'Add tests and due dates in Inbox.' : ACCOUNT ? 'Add tests in Classes and due dates in Homework.' : `Only the ${GOAL.test} moves here. Use Inbox for other work.`
  if (/\d ?[ap]\.?m\b|\d:\d\d|\b(after|before) \d/i.test(text)) return 'For part of a day, say it like "busy tomorrow 4 to 6".'
  return /(?<!\bnot |n['’]t )(?<!n['’]t be )\bfree\b|(\bnot|n['’]t) busy\b/i.test(text) ? 'That sounds like free time. Pick the days you are busy.' : null
}

/** The day a session must come before: its own, or the test for stats work. */
const limit = (s: Study, testDay: number) => s.course === 'stats' && testDay <= LAST ? Math.min(testDay, s.beforeDay ?? testDay) : s.beforeDay

/** Runs a replan on what is still to do, with stats work due before the test and mastery as Practice last saved it. */
function replan(state: Snapshot, blocked: readonly number[], testDay: number, run: (plan: Study[]) => Result) {
  const { plan, mastery } = state
  // Finished work keeps its place: with no deadline the engine leaves it alone, and on a busy or past day it stays out of the replan.
  const done = new Set(plan.filter((s) => isDone(state, s)).map((s) => s.id))
  const aside = plan.filter((s) => done.has(s.id) && (blocked.includes(s.day) || s.day < TODAY))
  const result = run(plan.filter((s) => !aside.includes(s)).map((s) => ({
    ...s, mastery: s.skill ? mastery[skillName(s.skill)] ?? s.mastery : s.mastery,
    beforeDay: done.has(s.id) ? undefined : limit(s, testDay),
  })))
  const old = new Map(plan.map((s) => [s.id, s]))
  return {
    plan: [...aside, ...result.plan.map(({ id, day, start, dur, moved, why }): Study => ({ ...old.get(id)!, day, start, dur, moved, why }))]
      .sort((a, b) => a.day - b.day || a.start - b.start),
    moved: result.moved.filter((m) => m.toDay >= 0).length,
    shorter: result.plan.filter((s) => s.dur < old.get(s.id)!.dur).length,
    unplaced: result.moved.filter((m) => m.toDay < 0).length,
    warnings: result.warnings,
  }
}

/** The week with every day in `blocked` empty and stats work before the test. */
export const squeezeWeek = (state: Snapshot, blocked: readonly number[], testDay: number) => {
  // `blocked` says it all, so the engine's own range is one past Sunday.
  const result = replan(state, blocked, testDay, (p) => squeeze(p, { type: 'block', from: LAST + 1, to: LAST + 1 }, { today: TODAY, now: CLOCK, blocked, events: state.events }))
  // Only among the topics that had to move: the ones on free days stay where they are.
  const went = new Set(state.plan.filter((s) => result.plan.some((x) => x.id === s.id && (x.day !== s.day || x.start !== s.start))).map((s) => s.id))
  const plan = keepOrder(state, result.plan, testDay, (these) => these.filter((s) => went.has(s.id)))
  return { ...result, plan: testDay < state.testDay ? lastStaysLast(state.plan, plan, state.events) : plan }
}

/** When a test moves up, sessions that were after it can land side by side in the wrong order. Two next to each other trade places, so the light review stays last. */
function lastStaysLast(before: readonly Study[], plan: readonly Study[], events: readonly Event[] = []) {
  const was = new Map(before.map((s) => [s.id, s])), at = (s: Study) => s.day * 1440 + s.start
  const out = [...plan].sort((a, b) => at(a) - at(b))
  out.forEach((b, i) => {
    const a = out[i - 1]
    if (!a || a.day < 0 || a.day !== b.day || a.course !== b.course || [a, b].some((s) => s.skill || s.topic || s.task || at(was.get(s.id)!) === at(s)) || at(was.get(a.id)!) <= at(was.get(b.id)!)) return
    const end = b.start + b.dur
    if (events.some((e) => e.day === a.day && e.start < end && e.start + e.dur > a.start)) return
    out[i - 1] = { ...b, start: a.start }
    out[i] = { ...a, start: end - a.dur }
  })
  return out
}

/** Moves one missed session to the next possible time; for one today, that is after it would have ended. */
export function missSession(state: Snapshot, id: string) {
  const { plan, blocked, testDay } = state
  const s = plan.find((x) => x.id === id)!
  const start = Math.min(1439, s.day === TODAY ? Math.max(CLOCK, s.start + s.dur) : CLOCK) // a late session can end after midnight
  return replan(state, blocked, testDay, (p) => rebuildMissed(p, [id], { day: TODAY, start }, blocked, state.events))
}

// A single course can have several assignments due on the same day.
// The demo uses a shortened name for its two catch-up sessions.
export const matchesDeadline = (s: Study, d: Deadline) =>
  s.course === d.course && (s.beforeDay === undefined || s.beforeDay === d.day) &&
  (s.title === d.title || (s.id === 'lab' && d.title === 'Lab 3 report due') || (s.id === 'hw' && d.title === 'Unit 5 HW'))

export const sessionFor = ({ plan }: Snapshot, d: Deadline) =>
  plan.find((s) => s.day >= 0 && matchesDeadline(s, d))

/** The plan when due dates move: their sessions belong to the new day, and one that would now be too late gets another time. Undefined when nothing was planned for them. */
export function followWork(state: Snapshot, moves: readonly { old: Deadline; day: number | undefined }[]) {
  const to = new Map<Study, number | undefined>()
  for (const s of state.plan) for (const { old, day } of moves) if (s.beforeDay === old.day && matchesDeadline(s, old)) to.set(s, day)
  if (!to.size) return
  const plan = state.plan.map((s): Study => { if (!to.has(s)) return s; const { beforeDay: _, ...rest } = s, day = to.get(s); return day === undefined ? rest : { ...rest, beforeDay: day } })
  return plan.some((s) => s.day >= (s.beforeDay ?? Infinity)) ? squeezeWeek({ ...state, plan }, state.blocked, state.testDay).plan : plan
}

/** Adds a 45-minute session for a deadline at the best free time this week, or null when none is left before it. */
export function planTime(state: Snapshot, d: Deadline) {
  const id = crypto.randomUUID()
  const place = (beforeDay?: number) => {
    const session: Study = { id, title: d.title, course: d.course, day: -1, start: -1, dur: 45, ...(beforeDay !== undefined && { beforeDay }) }
    const { plan, unplaced } = replan({ ...state, plan: [...state.plan, session] }, state.blocked, state.testDay, (p) => rebuildMissed(p, [id], { day: TODAY, start: CLOCK }, state.blocked, state.events))
    return unplaced ? null : plan
  }
  if (d.day > TODAY) return place(d.day <= LAST ? d.day : undefined)
  // Work due today or overdue goes today if it fits, and otherwise in any free time left. It keeps no limit, which would no longer match its due date.
  return place(TODAY + 1)?.map(({ beforeDay, ...s }): Study => (s.id === id || beforeDay === undefined ? s : { ...s, beforeDay })) ?? place()
}

/** Adds sessions in order for as long as each keeps its full length and its day stays under the limit. The rest wait for another week. */
export function planTopics(state: Snapshot, sessions: readonly Study[]) {
  let plan = state.plan
  const added: Study[] = []
  for (const session of sessions) {
    const next = replan({ ...state, plan: [...plan, session] }, state.blocked, state.testDay, (p) => rebuildMissed(p, [session.id], { day: TODAY, start: CLOCK }, state.blocked, state.events)).plan
    const placed = next.find((s) => s.id === session.id)!
    if (placed.day < 0 || placed.dur < session.dur || dayMinutes(next)[placed.day] > DAY_LIMIT) break
    plan = next
    added.push(placed)
  }
  return { plan: inOrder(plan, added, state.testDay), added: added.length }
}

/** The engine fills the lightest day first, so the times of `these` are handed out again in their own order, or by deadline when that order would miss one. */
function inOrder(plan: Study[], all: readonly Study[], testDay: number) {
  const now = new Map(plan.map((s) => [s.id, s]))
  const these = all.filter((s) => now.get(s.id)!.day >= 0) // one that found no slot has none to trade
  // A session the student made longer keeps its own time: a swap could overlap another one.
  if (new Set(these.map((s) => s.dur)).size > 1) return plan
  const slots = these.map((s) => now.get(s.id)!).map(({ day, start, dur, moved, why }) => ({ day, start, dur, moved, why })).sort((a, b) => a.day - b.day || a.start - b.start)
  const due = (s: Study) => limit(s, testDay) ?? Infinity
  const order = these.every((s, i) => slots[i].day < due(s)) ? these : [...these].sort((a, b) => due(a) - due(b))
  const place = new Map(order.map((s, i) => [s.id, slots[i]]))
  return plan.map((s) => ({ ...s, ...place.get(s.id) })).sort((a, b) => a.day - b.day || a.start - b.start)
}

/** Topics of a class keep their order: what was planned as 6.1, 6.2, 6.3 stays so after some of them move. `pick` says which of a class may trade times. */
function keepOrder(state: Snapshot, plan: Study[], testDay: number, pick: (these: Study[]) => Study[]) {
  const topics = state.plan.filter((s) => s.topic && !s.title.startsWith('Review') && !isDone(state, s) && (s.day > TODAY || (s.day === TODAY && s.start >= CLOCK)))
    .sort((a, b) => a.day - b.day || a.start - b.start)
  const className = (s: Study) => s.topic!.slice(0, s.topic!.lastIndexOf(' '))
  return [...new Set(topics.map(className))].reduce((p, name) => inOrder(p, pick(topics.filter((s) => className(s) === name)), testDay), plan)
}

/** Moves the sessions still to come that a calendar event now covers. */
export function makeRoom(state: Snapshot) {
  const { plan, blocked, testDay, events = [] } = state
  const ids = plan.filter((s) => !isDone(state, s) && (s.day > TODAY || (s.day === TODAY && s.start >= CLOCK)) &&
    events.some((e) => e.day === s.day && s.start < e.start + e.dur && s.start + s.dur > e.start)).map((s) => s.id)
  const result = replan(state, blocked, testDay, (p) => // without a skill the lightest day wins; a review would go to the first free day, piling them up
    rebuildMissed(p.map((s) => (ids.includes(s.id) ? { ...s, skill: undefined } : s)), ids, { day: TODAY, start: CLOCK }, blocked, events))
  return { ...result, plan: keepOrder(state, result.plan, testDay, (these) => these.some((s) => ids.includes(s.id)) ? these : []) }
}

/** The week with one more busy time: only the sessions it covers move. */
export const addHours = (state: Snapshot, hours: Event) => makeRoom({ ...state, events: [...state.events ?? [], hours] })
