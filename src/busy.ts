import type { BusyChange } from './ai/types'
import { DAYS, NOW, TODAY } from './data'
import { rebuildMissed, squeeze } from './engine/planner'
import type { Result, Study } from './engine/types'

const LAST = DAYS.length - 1

/** Reads only a whole sentence like "I'm busy the next 2 days". Anything with more meaning goes to the model. */
export function parseBusy(text: string): BusyChange | null {
  const m = /^(?:(?:i['’]?m|i am) )?(?:busy )?(?:for )?(?:the )?(?:next (\d+) days?|(today)|(tomorrow))[.!]?$/i.exec(text.trim())
  if (!m) return null
  const from = m[3] ? TODAY + 1 : TODAY
  return checkBusy({ type: 'block', from, to: m[1] ? TODAY + Number(m[1]) - 1 : from })
}

/** The model's answer is data: keep it only if it names real days from today on. */
export function checkBusy(change: unknown): BusyChange | null {
  const c = change as BusyChange | null
  if (c?.type === 'deadline') return Number.isInteger(c.date) && c.date > TODAY && c.date <= 365 ? { type: 'deadline', date: c.date } : null
  if (c?.type !== 'block' || !Number.isInteger(c.from) || !Number.isInteger(c.to) || c.from > c.to) return null
  const from = Math.max(TODAY, c.from), to = Math.min(LAST, c.to)
  return from <= to ? { type: 'block', from, to } : null
}

// The engine takes one block range and no list of blocked days, so a fixed session that fills
// the study hours stands in for each blocked day. Stats work gets an earlier test as its deadline.
function around(plan: readonly Study[], blocked: readonly number[], testDay: number, run: (plan: Study[]) => Result) {
  const walls = blocked.map((day): Study => ({ id: `wall-${day}`, title: '', course: 'stats', day, start: 840, dur: 480 }))
  const result = run([...plan.map((s) => s.course === 'stats' && testDay <= LAST
    ? { ...s, beforeDay: Math.min(testDay, s.beforeDay ?? testDay) } : s), ...walls])
  const beforeDay = new Map(plan.map((s) => [s.id, s.beforeDay]))
  return {
    plan: result.plan.filter((s) => beforeDay.has(s.id)).map((s) => ({ ...s, beforeDay: beforeDay.get(s.id) })),
    moved: result.moved.filter((m) => m.toDay >= 0).length,
    unplaced: result.moved.filter((m) => m.toDay < 0).length,
    warnings: result.warnings.filter((w) => !blocked.some((d) => w.startsWith(DAYS[d] + ' has '))),
  }
}

/** The week with every day in `blocked` empty and stats work before the test. */
export const squeezeWeek = (plan: readonly Study[], blocked: readonly number[], testDay: number) =>
  // Day -1 is the engine's "not placed", so any set of days can be cleared in one call; the range itself is past Sunday.
  around(plan.map((s) => (blocked.includes(s.day) ? { ...s, day: -1 } : s)), blocked, testDay,
    (p) => squeeze(p, { type: 'block', from: LAST + 1, to: LAST + 1 }, { today: TODAY }))

/** Moves one missed session to the next possible time; for one today, that is after it would have ended. */
export function missSession(plan: readonly Study[], id: string, blocked: readonly number[], testDay: number) {
  const clock = NOW.getUTCHours() * 60 + NOW.getUTCMinutes()
  const s = plan.find((x) => x.id === id)!
  const start = s.day === TODAY ? Math.max(clock, s.start + s.dur) : clock
  return around(plan, blocked, testDay, (p) => rebuildMissed(p, [id], { day: TODAY, start }))
}
