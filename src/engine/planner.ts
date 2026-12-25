import type { CatchUpTask, Recovery } from './recovery'
import { DAYS, DAY_LIMIT, opens } from '../data'
import { catchUpScore, weights } from './learning'
import type { Change, History, Options, RankedSlot, Result, Skill, Slot, Span, Study } from './types'

const gap = 10
const minimum = 15
const preferredStart = (day: number) => weekday(day) < 5 ? 16 * 60 : 14 * 60 // mornings are used only when the afternoon is full
const missed = 3
const weekday = (day: number) => ((day % 7) + 7) % 7

export function rankSlots(history: readonly History[]) {
  const slots = new Map<string, RankedSlot>()
  for (const { day, start, done } of history) {
    const key = weekday(day) + '/' + start
    const slot = slots.get(key) ?? { day: weekday(day), start, hits: 0, misses: 0, rate: 0 }
    if (done) slot.hits++
    else slot.misses++
    slot.rate = slot.hits / (slot.hits + slot.misses)
    slots.set(key, slot)
  }
  return [...slots.values()].sort((a, b) =>
    Number(a.misses >= missed) - Number(b.misses >= missed) ||
    b.rate - a.rate || b.hits - a.hits || a.day - b.day || a.start - b.start)
}

function findSlot(busy: readonly Span[], days: number[], dur: number, ranks: RankedSlot[],
  [open, close]: readonly [number, number], earliest = 0): Slot | undefined {
  const fits = (day: number, start: number) => start + dur <= close &&
    !busy.some(s => s.day === day && start < s.start + s.dur + gap && start + dur + gap > s.start)
  const first = (day: number) => Math.max(open, opens(day),
    day === days[0] ? earliest : 0)
  for (const slot of ranks) {
    if (!slot.hits || slot.misses >= missed) continue
    for (const day of days) {
      if (weekday(day) === slot.day && slot.start >= first(day) && fits(day, slot.start))
        return { day, start: slot.start }
    }
  }
  let fallback: Slot | undefined
  for (const day of days) {
    for (let start = first(day); start + dur <= close; start++) {
      if (!fits(day, start)) continue
      if (!ranks.some(r => r.day === weekday(day) && r.start === start && r.misses >= missed))
        return { day, start }
      fallback ??= { day, start }
    }
  }
  return fallback
}

function windowFor(opts: Options) {
  const [open, close] = opts.window ?? [0, 1320]
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || close > 1440 || close <= open)
    throw new RangeError('Invalid study window')
  return [open, close] as const
}

export function squeeze(plan: readonly Study[], change: Change, opts: Options = {}): Result {
  return schedule(plan, change, opts)
}

export function rebuildMissed(plan: readonly Study[], missedIds: readonly string[], now: Slot, blocked: readonly number[] = [], events: readonly Span[] = [], dayLimitMin?: number) {
  if (!Number.isInteger(now.day) || !DAYS[now.day] || !Number.isInteger(now.start) || now.start < 0 || now.start >= 1440)
    throw new RangeError('Expected a weekday and minute in this week')
  return schedule(plan, { type: 'missed', ids: new Set(missedIds), now }, { today: now.day, blocked, events, dayLimitMin })
}

export function catchUpPlan(tasks: readonly CatchUpTask[], plan: readonly Study[], now: Slot) {
  const sessions = tasks.map(({ id, title, course, dur, ...task }) => ({
    id, title, course, dur, task, day: -1, start: -1,
  }))
  const ids = sessions.map(s => s.id)
  if (new Set(ids).size !== ids.length || plan.some(s => ids.includes(s.id)))
    throw new RangeError('Catch-up sessions require unique IDs')
  const ranked = sessions.map(s => ({ id: s.id, ...catchUpScore(s.task, now.day) }))
    .sort((a, b) => b.score - a.score)
  return { ...rebuildMissed([...plan, ...sessions], ids, now), ranked }
}

function schedule(plan: readonly Study[], change: Change | Recovery, opts: Options): Result {
  const { today = 0, minSessionMin = minimum, dayLimitMin = DAY_LIMIT } = opts
  const window = windowFor(opts)
  const ranks = rankSlots(opts.history ?? [])
  const days = DAYS.map((_, i) => i).filter(d => d >= today && !opts.blocked?.includes(d) && (change.type === 'block'
    ? d < change.from || d > change.to : change.type === 'missed' || d < change.date))
  if (!Number.isInteger(dayLimitMin) || dayLimitMin < 0) throw new RangeError('Invalid daily limit')
  if (!Number.isInteger(minSessionMin) || minSessionMin < 1 || plan.some(s => !Number.isInteger(s.dur) || s.dur <= 0))
    throw new RangeError('Expected positive whole minutes')
  const allowed = (s: Study) => change.type === 'missed' ? !change.ids.has(s.id)
    : days.includes(s.day) && s.day < (s.beforeDay ?? Infinity)
  const fixed = plan.filter(allowed)
  const score = (s: Study) => s.task ? catchUpScore(s.task, today).score : 0
  // Deadline work first, then skill reviews, which lose value the longer they wait.
  const tier = (s: Study) => s.beforeDay !== undefined ? 0 : s.skill ? 1 : 2
  // Its test or due date moved ahead of it. The last ones go first and stay closest to the date, so a light review is not days before the test.
  const overtaken = (s: Study) => change.type !== 'missed' && !s.skill && !s.task && s.day >= (s.beforeDay ?? Infinity)
  const displaced = plan.filter(s => !allowed(s)).sort((a, b) =>
    tier(a) - tier(b) || (a.mastery ?? 1) - (b.mastery ?? 1) || score(b) - score(a) || (overtaken(a) && overtaken(b) ? b.day - a.day || b.start - a.start : 0))
  const placed: (Study & { why: string })[] = []
  const warnings: string[] = []

  function candidate(s: Study, day: number) {
    const sessions = [...fixed, ...placed].filter(item => item.day === day)
    const busy: Span[] = [...sessions, ...(opts.events ?? []).filter(item => item.day === day)].sort((a, b) => a.start - b.start)
    const load = sessions.reduce((sum, item) => sum + item.dur, 0)
    const repeat = !!s.skill && sessions.some(item => item.course === s.course && item.skill === s.skill)
    const earliest = day !== today ? 0 : change.type === 'missed' ? change.now.start : opts.now ?? 0
    const open = Math.max(window[0], opens(day), earliest)
    const cuts = new Map<Span, number>()
    const room = dayLimitMin - load
    let excess = Math.max(0, minSessionMin - room)

    // Find the widest gap, or the smallest cut that would open a minimum-length gap.
    let space = 0
    let trim: Span | undefined
    let start = open // calendar events can overlap, so the latest end counts
    let needed = Infinity
    for (let i = 0; i <= busy.length; i++) {
      const item = busy[i - 1]
      const next = busy[i]
      if (item) start = Math.max(start, item.start + item.dur + gap)
      const end = next ? Math.min(next.start - gap, window[1]) : window[1]
      const free = end - start
      space = Math.max(space, free)
      if (!item || space >= minSessionMin || !placed.some(s => s === item)) continue
      const cut = minSessionMin - free
      if (cut < needed && item.dur - cut >= minSessionMin) {
        trim = item
        needed = cut
      }
    }
    if (space < minSessionMin) {
      if (!trim) return
      cuts.set(trim, needed)
      excess = Math.max(0, excess - needed)
    }

    const dur = Math.max(minSessionMin, Math.min(s.dur, room, space))
    for (const item of placed) {
      if (!excess) break
      if (item.day !== day) continue
      const prior = cuts.get(item) ?? 0
      const cut = Math.min(excess, item.dur - prior - minSessionMin)
      if (cut > 0) cuts.set(item, prior + cut)
      excess -= cut
    }
    const occupied = busy.map(item => ({ ...item, dur: item.dur - (cuts.get(item) ?? 0) }))
    const slot = findSlot(occupied, [day], dur, ranks, window, Math.max(preferredStart(day), open)) ??
      findSlot(occupied, [day], dur, ranks, window, open)
    if (!slot) return
    const rank = ranks.findIndex(r => r.day === day && r.start === slot.start && r.hits && r.misses < missed)
    return { day, start: slot.start, dur, cuts, load, repeat, excess,
      shortened: dur < s.dur || cuts.size > 0, rank: rank < 0 ? Infinity : rank }
  }

  for (const s of displaced) {
    const options = days.filter(day => day < (s.beforeDay ?? Infinity))
      .map(day => candidate(s, day)).filter(option => option !== undefined)
    const best = options.sort((a, b) => a.excess - b.excess ||
      Number(a.repeat) - Number(b.repeat) || Number(a.shortened) - Number(b.shortened) ||
      (s.skill ? a.day - b.day : overtaken(s) && !a.shortened ? b.day - a.day : 0) || a.load - b.load || a.rank - b.rank || a.day - b.day)[0]
    const deadline = Math.min(s.beforeDay ?? Infinity, change.type === 'deadline' ? change.date : Infinity)
    if (!best) {
      const why = deadline < Infinity ? 'No free slot remains before the deadline.' : 'No free slot remains.'
      placed.push({ ...s, day: -1, start: -1, moved: true, why })
      warnings.push(s.title + ' needs a free slot.')
      continue
    }
    const { day, start, dur, cuts, rank } = best
    for (const [item, cut] of cuts) item.dur -= cut
    let why = DAYS[day] + (s.skill ? ' is the earliest day with room for this review.' : ' is the lightest available day.')
    if (deadline < Infinity) why = DAYS[day] + ' fits before the ' + (DAYS[deadline] ?? 'new') + ' deadline.'
    if (!best.repeat && options.some(o => o.repeat && o.load < best.load))
      why += ' This keeps reviews of the same skill on separate days.'
    if (rank < Infinity) why += ' This is a learned slot from your study history.'
    placed.push({ ...s, day, start, dur, moved: true, why })
  }

  const moved = placed.map((s, i) => {
    const old = displaced[i]
    if (s.dur < old.dur) s.why += ' Shortened to fit.'
    return { id: s.id, fromDay: old.day, toDay: s.day, reason: s.why }
  })
  const result = [...fixed, ...placed]
  for (const d of days) {
    const total = result.reduce((sum, s) => sum + (s.day === d ? s.dur : 0), 0)
    if (total > dayLimitMin) warnings.push(DAYS[d] + ' has ' + total + ' minutes, above your ' + dayLimitMin + '-minute limit.')
  }
  return { plan: result.sort((a, b) => a.day - b.day || a.start - b.start), moved, warnings }
}

// Dates encode student-local wall time in UTC fields, independent of host timezone.
export function reviewSessions(skills: readonly Skill[], now: Date, busy: readonly Span[] = [],
  opts: Options & { examDay?: number } = {}): Pick<Result, 'plan' | 'warnings'> {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const today = weekday(now.getUTCDay() - 1)
  const reviews: Study[] = []
  const warnings: string[] = []
  const ranks = rankSlots(opts.history ?? [])
  const dur = opts.minSessionMin ?? minimum
  if (!Number.isInteger(dur) || dur < 1) throw new RangeError('Expected positive whole minutes')
  const window = windowFor(opts)
  const minute = (date: Date) => Math.ceil((date.getTime() - midnight) / 60000)
  const requiredReview = (s: Skill) => opts.examDay !== undefined && opts.examDay <= 7 && s.mastery < weights.weak
  const ordered = [...skills].sort((a, b) => Number(requiredReview(b)) - Number(requiredReview(a)))
  for (const item of ordered) {
    const { skill, course, mastery, card } = item
    const end = mastery < weights.weak && opts.examDay !== undefined ? opts.examDay : 7
    const days = Array.from({ length: Math.max(0, Math.min(7, end) - today) }, (_, i) => today + i)
    const place = (time: number) => {
      const left = days.slice(Math.floor(time / 1440)), from = left.filter(d => !opts.blocked?.includes(d))
      // The time of day only counts on the day itself, not on the next free one.
      const earliest = from[0] === left[0] ? time % 1440 : 0
      const find = (open: number) => findSlot([...busy, ...reviews], from, dur, ranks, [open, window[1]], earliest)
      return find(Math.max(840, window[0])) ?? find(window[0])
    }
    const required = requiredReview(item)
    let slot = place(Math.max(minute(now), minute(card.due)))
    if (!slot && required) slot = place(minute(now))
    if (!slot) {
      if (required) warnings.push('No review slot before the exam for ' + skill + '.')
      continue
    }
    reviews.push({ id: 'review-' + course + '-' + skill, skill, course, mastery,
      title: 'Review · ' + skill, dur, ...slot, beforeDay: end })
  }
  if (warnings.length && ranks.length) {
    const fallback = reviewSessions(skills, now, busy, { ...opts, history: [] })
    if (fallback.warnings.length < warnings.length) return fallback
  }
  return { plan: reviews, warnings }
}
