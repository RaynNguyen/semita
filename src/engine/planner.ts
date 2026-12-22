import { DAYS, DAY_LIMIT } from '../data'
import { catchUpScore, weights } from './learning'
import type { Change, History, Options, RankedSlot, Result, Skill, Slot, Study } from './types'

const gap = 10
const minimum = 15
const schoolEnd = 15 * 60 + 10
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

function findSlot(busy: Study[], days: number[], dur: number, ranks: RankedSlot[],
  [open, close]: readonly [number, number], earliest = 0): Slot | undefined {
  const fits = (day: number, start: number) => start + dur <= close &&
    !busy.some(s => s.day === day && start < s.start + s.dur + gap && start + dur + gap > s.start)
  const first = (day: number) => Math.max(open, weekday(day) < 5 ? schoolEnd : 0,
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
  const [open, close] = opts.window ?? [840, 1320]
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || close > 1440 || close <= open)
    throw new RangeError('Invalid study window')
  return [open, close] as const
}

export function squeeze(plan: readonly Study[], change: Change, opts: Options = {}): Result {
  const { today = 0, minSessionMin = minimum, dayLimitMin = DAY_LIMIT } = opts
  const window = windowFor(opts)
  const ranks = rankSlots(opts.history ?? [])
  const days = DAYS.map((_, i) => i).filter(d => d >= today && (change.type === 'block'
    ? d < change.from || d > change.to : d < change.date))
  if (!Number.isInteger(minSessionMin) || minSessionMin < 1 || plan.some(s => !Number.isInteger(s.dur) || s.dur <= 0))
    throw new RangeError('Expected positive whole minutes')
  const score = (s: Study) => s.task ? catchUpScore(s.task, today).score : 0
  const ordered = [...plan].sort((a, b) => (a.mastery ?? 1) - (b.mastery ?? 1) || score(b) - score(a))

  function pack(factor: number, preferences: RankedSlot[]) {
    const placed: Study[] = []
    for (const s of ordered) {
      const dur = Math.max(minSessionMin, Math.floor(s.dur * factor))
      const slot = findSlot(placed, days.filter(d => d < (s.beforeDay ?? Infinity)), dur, preferences, window)
      placed.push({ ...s, dur, ...(slot ?? { day: -1, start: -1 }) })
    }
    return placed
  }
  function attempt(factor: number) {
    const preferred = pack(factor, ranks)
    return ranks.length && preferred.some(s => s.day < 0) ? pack(factor, []) : preferred
  }
  let result = attempt(1)
  if (result.some(s => s.day < 0)) {
    result = attempt(0)
    if (result.every(s => s.day >= 0)) {
      let low = 0, high = 1
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2
        const trial = attempt(mid)
        if (trial.some(s => s.day < 0)) high = mid
        else { low = mid; result = trial }
      }
    }
  }

  const moved: Result['moved'] = []
  const warnings: string[] = []
  const cause = change.type === 'deadline' ? 'The deadline changed.' :
    change.from === change.to ? DAYS[change.from] + ' is blocked.' :
      DAYS.slice(change.from, change.to + 1).join(' and ') + ' are blocked.'
  result.forEach((s, i) => {
    const old = ordered[i]
    if (s.day === old.day && s.start === old.start && s.dur === old.dur) return
    const reason = cause + ' ' + (s.day < 0 ? 'No free slot remains.' :
      s.dur < old.dur ? 'We shortened this session to fit.' :
      i === 0 && s.mastery !== undefined ? 'Your weakest skill moves first.' :
      'This slot fits around school and other sessions.')
    s.moved = true
    s.why = reason
    moved.push({ id: s.id, fromDay: old.day, toDay: s.day, reason })
  })
  for (const s of result) if (s.day < 0) warnings.push(s.title + ' needs a free slot.')
  for (const d of days) {
    const total = result.reduce((sum, s) => sum + (s.day === d ? s.dur : 0), 0)
    if (total > dayLimitMin) warnings.push(DAYS[d] + ' has ' + total + ' minutes, above your ' + dayLimitMin + '-minute limit.')
  }
  return { plan: result.sort((a, b) => a.day - b.day || a.start - b.start), moved, warnings }
}

// Dates encode student-local wall time in UTC fields, independent of host timezone.
export function reviewSessions(skills: readonly Skill[], now: Date, busy: readonly Study[] = [],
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
    const place = (time: number) => findSlot([...busy, ...reviews],
      days.slice(Math.floor(time / 1440)), dur, ranks, window, time % 1440)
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
