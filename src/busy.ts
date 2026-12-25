import type { BusyChange } from './ai/types'
import { DAYS, DAY_LIMIT, dayMinutes, CLOCK, GOAL, isoOf, dayOf, LAST_DATE_DAY, ME, opens, TODAY, type Course, type Deadline } from './data'
import { rebuildMissed, squeeze } from './engine/planner'
import type { Event, Result, Span, Study } from './engine/types'
import { ACCOUNT, REAL } from './mode'
import { isDone, skillName } from './progress'
import type { Snapshot } from './store'
import { apOf, classes, courseFor, keyOf, plannedFor, sessionTitle, statusAt, testsFor, topicOf, topicsOf } from './topics'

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

const ahead = (s: Study) => s.day > TODAY || (s.day === TODAY && s.start >= CLOCK)
const covers = (e: Span, s: Study) => e.day === s.day && s.start < e.start + e.dur && s.start + s.dur > e.start

/** A session Semita moved says where it was. The demo's story stays as filmed. */
function stamp(before: readonly Study[], after: Study[]) {
  if (!REAL) return after
  const old = new Map(before.map((s) => [s.id, s]))
  return after.map((s): Study => {
    const was = old.get(s.id)
    return was && was.day >= 0 && (was.day !== s.day || was.start !== s.start) ? { ...s, from: { day: was.day, start: was.start } } : s
  })
}

/** Runs a replan on what is still to do, with stats work due before the test and mastery as Practice last saved it. Finished and locked work keeps its place. */
function replan(state: Snapshot, blocked: readonly number[], testDay: number, run: (plan: Study[]) => Result) {
  const { plan, mastery, events = [] } = state
  // With no deadline the engine leaves a session alone, and on a busy or past day it stays out of the replan.
  const held = new Set(plan.filter((s) => isDone(state, s) || (s.locked && s.day >= 0)).map((s) => s.id))
  const aside = plan.filter((s) => held.has(s.id) && (blocked.includes(s.day) || s.day < TODAY))
  const result = run(plan.filter((s) => !aside.includes(s)).map((s) => ({
    ...s, mastery: s.skill ? mastery[skillName(s.skill)] ?? s.mastery : s.mastery,
    beforeDay: held.has(s.id) ? undefined : limit(s, testDay),
  })))
  const old = new Map(plan.map((s) => [s.id, s]))
  return {
    plan: [...aside, ...result.plan.map(({ id, day, start, dur, moved, why }): Study => ({ ...old.get(id)!, day, start, dur, moved, why }))]
      .sort((a, b) => a.day - b.day || a.start - b.start),
    moved: result.moved.filter((m) => m.toDay >= 0).length,
    shorter: result.plan.filter((s) => s.dur < old.get(s.id)!.dur).length,
    unplaced: result.moved.filter((m) => m.toDay < 0).length,
    warnings: result.warnings,
    /** Locked sessions left on a busy day or time. */
    stayed: plan.filter((s) => s.locked && !isDone(state, s) && ahead(s) && (blocked.includes(s.day) || events.some((e) => covers(e, s)))).length,
  }
}

/** The week with every day in `blocked` empty and stats work before the test. */
export const squeezeWeek = (state: Snapshot, blocked: readonly number[], testDay: number) => {
  // `blocked` says it all, so the engine's own range is one past Sunday.
  const result = replan(state, blocked, testDay, (p) => squeeze(p, { type: 'block', from: LAST + 1, to: LAST + 1 }, { today: TODAY, now: CLOCK, blocked, events: state.events }))
  // Only among the topics that had to move: the ones on free days stay where they are.
  const went = new Set(state.plan.filter((s) => result.plan.some((x) => x.id === s.id && (x.day !== s.day || x.start !== s.start))).map((s) => s.id))
  const plan = keepOrder(state, result.plan, testDay, (these) => these.filter((s) => went.has(s.id)))
  return { ...result, plan: stamp(state.plan, testDay < state.testDay ? lastStaysLast(state.plan, plan, state.events) : plan) }
}

/** When a test moves up, sessions that were after it can land side by side in the wrong order. Two next to each other trade places, so the light review stays last. */
function lastStaysLast(before: readonly Study[], plan: readonly Study[], events: readonly Event[] = []) {
  const was = new Map(before.map((s) => [s.id, s])), at = (s: Study) => s.day * 1440 + s.start
  const out = [...plan].sort((a, b) => at(a) - at(b))
  out.forEach((b, i) => {
    const a = out[i - 1]
    if (!a || a.day < 0 || a.day !== b.day || a.course !== b.course || [a, b].some((s) => s.skill || s.topic || s.task || s.locked || at(was.get(s.id)!) === at(s)) || at(was.get(a.id)!) <= at(was.get(b.id)!)) return
    const end = b.start + b.dur
    if (events.some((e) => e.day === a.day && e.start < end && e.start + e.dur > a.start)) return
    out[i - 1] = { ...b, start: a.start }
    out[i] = { ...a, start: end - a.dur }
  })
  return out
}

/** Moves one missed session to the next possible time; for one today, that is after it would have ended. */
export function missSession(state: Snapshot, id: string) {
  const { blocked, testDay } = state
  // Missing it is the student's own word, so a lock no longer holds it.
  const plan = state.plan.map((x): Study => { if (x.id !== id) return x; const { locked: _, ...rest } = x; return rest })
  const s = plan.find((x) => x.id === id)!
  const start = Math.min(1439, s.day === TODAY ? Math.max(CLOCK, s.start + s.dur) : CLOCK) // a late session can end after midnight
  const result = replan({ ...state, plan }, blocked, testDay, (p) => rebuildMissed(p, [id], { day: TODAY, start }, blocked, state.events))
  return { ...result, plan: stamp(state.plan, result.plan) }
}

// A single course can have several assignments due on the same day.
// The demo uses a shortened name for its two catch-up sessions.
export const matchesDeadline = (s: Study, d: Deadline) =>
  s.course === d.course && (s.beforeDay === undefined || s.beforeDay === d.day) &&
  (s.title === d.title || (s.id === 'lab' && d.title === 'Lab 3 report due') || (s.id === 'hw' && d.title === 'Unit 5 HW'))

/** Homework that is ticked, also when the school site ticked it and its session stayed. */
export const handedIn = ({ deadlines }: Snapshot, s: Study) => deadlines.some((d) => d.done && matchesDeadline(s, d))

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

/** Adds a session for a deadline at the best free time this week, or null when none is left before it. */
export function planTime(state: Snapshot, d: Deadline, dur = 45) {
  const id = crypto.randomUUID()
  const place = (beforeDay?: number) => {
    const session: Study = { id, title: d.title, course: d.course, day: -1, start: -1, dur, ...(beforeDay !== undefined && { beforeDay }) }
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

/** Topics of a class keep their order: what was planned as 6.1, 6.2, 6.3 stays so after some of them move. `pick` says which of a class may trade times; `missed` are past sessions that just got a new one. */
function keepOrder(state: Snapshot, plan: Study[], testDay: number, pick: (these: Study[]) => Study[], missed: readonly string[] = []) {
  const topics = state.plan.filter((s) => s.topic && !s.locked && !s.title.startsWith('Review') && !isDone(state, s) && (ahead(s) || missed.includes(s.id)))
    .sort((a, b) => a.day - b.day || a.start - b.start)
  const className = (s: Study) => s.topic!.slice(0, s.topic!.lastIndexOf(' '))
  return [...new Set(topics.map(className))].reduce((p, name) => inOrder(p, pick(topics.filter((s) => className(s) === name)), testDay), plan)
}

/** Moves the sessions still to come that a calendar event now covers. */
export function makeRoom(state: Snapshot) {
  const { plan, blocked, testDay, events = [] } = state
  const ids = plan.filter((s) => !s.locked && !isDone(state, s) && ahead(s) && events.some((e) => covers(e, s))).map((s) => s.id)
  const result = replan(state, blocked, testDay, (p) => // without a skill the lightest day wins; a review would go to the first free day, piling them up
    rebuildMissed(p.map((s) => (ids.includes(s.id) ? { ...s, skill: undefined } : s)), ids, { day: TODAY, start: CLOCK }, blocked, events))
  return { ...result, plan: stamp(plan, keepOrder(state, result.plan, testDay, (these) => these.some((s) => ids.includes(s.id)) ? these : [])) }
}

/** The week with more busy times: only the sessions they cover move. */
export const addHours = (state: Snapshot, hours: Event[]) => makeRoom({ ...state, events: [...state.events ?? [], ...hours] })

/** A time for a session at its full length on a day that stays within `cap`, or null. */
function fit(state: Snapshot, plan: readonly Study[], s: Study, before = limit(s, state.testDay), cap = DAY_LIMIT) {
  const mins = dayMinutes([...plan])
  const no = [...state.blocked, ...DAYS.map((_, d) => d).filter((d) => mins[d] + s.dur > cap)]
  // Without its skill the lightest day wins, as in makeRoom.
  const session = { ...s, skill: undefined, beforeDay: before }
  for (;;) {
    const placed = rebuildMissed([...plan, session], [s.id], { day: TODAY, start: CLOCK }, no, state.events, cap).plan.find((x) => x.id === s.id)!
    if (placed.day < 0) return null
    // The engine can make a very short session longer; only a shorter one is refused.
    if (placed.dur >= s.dur) return placed
    no.push(placed.day)
  }
}

const NO_ROOM = 'No room this week. New times on Monday.'
/** The last catch-up, for Undo. In memory only, so a reload keeps the new times. */
let caught: { before: Study[]; after: Study[]; history: Snapshot['history']; moved: number } | null = null

/** Moves unfinished sessions from earlier days to free times, once a day. Null when there is nothing to save. */
export function catchUp(state: Snapshot): Partial<Snapshot> | null {
  const today = isoOf(TODAY)
  // A week that has not rolled on yet would have its days read wrong.
  if (!REAL || state.caughtUp === today || (state.weekStart && dayOf(state.weekStart) !== 0)) return null
  const due = (s: Study) => limit(s, state.testDay) ?? Infinity
  const missed = state.plan.filter((s) => s.day >= 0 && s.day < TODAY && !s.locked && !isDone(state, s) && !handedIn(state, s))
    .sort((a, b) => due(a) - due(b) || a.day - b.day || a.start - b.start)
  let plan = state.plan, changed = false
  const went: string[] = []
  for (const s of missed) {
    const others = plan.filter((x) => x.id !== s.id)
    const overdue = due(s) <= TODAY || state.deadlines.some((d) => !d.done && d.day <= TODAY && matchesDeadline(s, d))
    // Overdue work ignores its passed date and the day limit, and goes today if it can, as in planTime.
    const slot = overdue ? fit(state, others, s, TODAY + 1, 1440) ?? fit(state, others, s, Infinity, 1440) : fit(state, others, s)
    if (!slot && s.why === NO_ROOM) continue
    const { beforeDay, ...rest } = s
    // A date the new time is past would take the session out of the week at the next replan.
    const next: Study = slot ? { ...(beforeDay !== undefined && slot.day >= beforeDay ? rest : s), day: slot.day, start: slot.start, moved: true, why: overdue ? 'It was missed and it is due now.' : slot.why } : { ...s, why: NO_ROOM }
    plan = plan.map((x) => (x.id === s.id ? next : x))
    changed = true
    if (slot) went.push(s.id)
  }
  if (!changed) return null
  // A class with a moved topic keeps its order, with the topics still ahead, as in makeRoom.
  plan = keepOrder(state, plan, state.testDay, (these) => these.some((s) => went.includes(s.id)) ? these : [], went)
  const after = stamp(state.plan, [...plan].sort((a, b) => a.day - b.day || a.start - b.start))
  caught = { before: state.plan, after, history: state.history, moved: went.length }
  return { plan: after, caughtUp: today }
}

const unchanged = (state: Snapshot) => !!caught && state.plan === caught.after && state.history === caught.history
/** How many sessions the catch-up moved, while it can still be undone. */
export const caughtUpCount = (state: Snapshot) => (unchanged(state) ? caught!.moved : 0)

/** The plan from before the catch-up. It stays caught up for today, so it does not run again. */
export function undoCatchUp(state: Snapshot): Partial<Snapshot> | null {
  if (!unchanged(state)) return null
  const { before } = caught!
  caught = null
  return { plan: before, caughtUp: isoOf(TODAY) }
}

/** Gives every unfinished, unlocked session that has not started a new time: due work first, same lengths, within the day limit. One with no room gets no time. Changes nothing by itself. */
export function replanWeek(state: Snapshot) {
  const { testDay } = state
  const move = state.plan.filter((s) => !s.locked && !isDone(state, s) && (s.day < 0 || (ahead(s) && s.dur <= DAY_LIMIT))) // a longer one fits no day, so it stays
  const due = (s: Study) => limit(s, testDay) ?? Infinity
  const at = (s: Study) => (s.day < 0 ? DAYS.length : s.day) * 1440 + s.start
  const next = state.plan.filter((s) => !move.includes(s))
  for (const s of [...move].sort((a, b) => due(a) - due(b) || at(a) - at(b))) {
    const slot = fit(state, next, s)
    if (slot) next.push(slot.day === s.day && slot.start === s.start ? s : { ...s, day: slot.day, start: slot.start, moved: true, why: slot.why })
    else next.push(s.day < 0 ? s : { ...s, day: -1, start: -1, moved: true, why: 'No free time this week.' })
  }
  const plan = stamp(state.plan, keepOrder(state, next, testDay, (these) => these.filter((s) => move.includes(s))).sort((a, b) => a.day - b.day || a.start - b.start))
  const now = new Map(plan.map((s) => [s.id, s]))
  return {
    plan,
    moved: move.filter((s) => { const n = now.get(s.id)!; return n.day >= 0 && (n.day !== s.day || n.start !== s.start) }).length,
    unplaced: move.filter((s) => now.get(s.id)!.day < 0).length,
    locked: state.plan.filter((s) => s.locked && !isDone(state, s) && ahead(s)).length,
  }
}

/** Something that can be added to the week: homework with no time yet (`work`), or a topic (`key`). */
export type Choice = { id: string; title: string; course: Course; dur: number; work?: Deadline; key?: string }

/** Homework with no time yet, topics that waited, and the next five of each AP class from where the class is. */
export function weekChoices(state: Snapshot): Choice[] {
  const work = state.deadlines.filter((d) => !d.done && !state.plan.some((s) => matchesDeadline(s, d))).sort((a, b) => a.day - b.day)
    .map((d): Choice => ({ id: `work ${d.course} ${d.day} ${d.title}`, title: d.title, course: d.course, dur: 45, work: d }))
  const open = (key: string) => !!topicOf(key) && !!courseFor(apOf(key)) && statusAt(state, key) !== 'known' && !plannedFor(state, key)
  const next = classes(state).flatMap((ap) => {
    const keys = topicsOf(ap).map((t) => keyOf(ap, t.n))
    return keys.slice(Math.max(0, keys.indexOf(keyOf(ap, state.markers?.[ap] ?? '')))).filter(open).slice(0, 5)
  })
  const topics = [...new Set([...(state.later ?? []).filter(open), ...next])]
    .map((key): Choice => ({ id: key, title: sessionTitle(key), course: courseFor(apOf(key))!, dur: 30, key }))
  return [...new Map([...work, ...topics].map((c) => [c.id, c])).values()]
}

/** Adds the picked choices at their lengths, homework first. What does not fit within the day limit waits, and a waiting topic is planned next week. */
export function planWeek(state: Snapshot, picked: Choice[]) {
  let plan = state.plan, added = 0
  for (const c of picked.filter((x) => x.work).sort((a, b) => a.work!.day - b.work!.day)) {
    const next = planTime({ ...state, plan }, c.work!, c.dur)
    const s = next?.find((x) => !plan.some((y) => y.id === x.id))
    if (next && s && s.dur >= c.dur && dayMinutes(next)[s.day] <= DAY_LIMIT) { plan = next; added++ }
  }
  const topics = picked.filter((c) => c.key), waiting: string[] = []
  for (const ap of new Set(topics.map((c) => apOf(c.key!)))) {
    const these = topics.filter((c) => apOf(c.key!) === ap)
    const test = testsFor({ ...state, plan }, ap).find((t) => t.day > TODAY && t.day < DAYS.length && these.some((c) => t.topics.includes(c.key!)))
    const result = planTopics({ ...state, plan }, these.map((c) => ({ id: crypto.randomUUID(), title: c.title, topic: c.key, course: c.course, day: -1, start: -1, dur: c.dur, ...(test?.topics.includes(c.key!) && { beforeDay: test.day }) })))
    plan = result.plan
    added += result.added
    waiting.push(...these.slice(result.added).map((c) => c.key!))
  }
  const later = [...(state.later ?? []).filter((k) => !topics.some((c) => c.key === k)), ...waiting]
  return { plan, later, added, waits: picked.length - added }
}
