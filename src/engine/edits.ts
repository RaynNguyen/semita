import { DAYS, DAY_LIMIT, opens, TODAY } from '../data'
import type { Event, Study } from './types'

type Changes = Partial<Pick<Study, 'day' | 'start' | 'dur'>>
export type EditResult = { ok: false; reason: string } | { ok: true; plan: Study[]; warnings: string[] }

const snap = (minutes: number) => Math.round(minutes / 15) * 15

function place(plan: readonly Study[], session: Study, blocked: readonly number[], events: readonly Event[]): EditResult {
  const { day, start, dur } = session
  if (!Number.isInteger(day) || !DAYS[day]) return { ok: false, reason: 'Choose a day this week.' }
  if (blocked.includes(day)) return { ok: false, reason: DAYS[day] + ' is blocked.' }
  if (!Number.isInteger(start) || !Number.isInteger(dur) || dur <= 0 ||
      start < Math.ceil(opens(day) / 15) * 15 || start + dur > 1320)
    return { ok: false, reason: "That's outside study hours." }
  const sameDay = plan.filter(s => s.day === day)
  const conflict = [...sameDay, ...events.filter(s => s.day === day)].find(s => start < s.start + s.dur && start + dur > s.start)
  if (conflict) return { ok: false, reason: 'Overlaps ' + conflict.title + '.' }
  const total = sameDay.reduce((sum, s) => sum + s.dur, dur)
  const warnings = total > DAY_LIMIT
    ? [DAYS[day] + ' has ' + total + ' minutes, above your ' + DAY_LIMIT + '-minute limit.'] : []
  if (session.beforeDay !== undefined && day >= session.beforeDay)
    warnings.push(session.title + (session.beforeDay < TODAY ? ' is already overdue.' : ' is due ' + DAYS[session.beforeDay % 7] + '.'))
  return { ok: true, plan: [...plan, session].sort((a, b) => a.day - b.day || a.start - b.start), warnings }
}

export function addSession(plan: readonly Study[], session: Study, blocked: readonly number[] = [], events: readonly Event[] = []): EditResult {
  if (plan.some(s => s.id === session.id)) return { ok: false, reason: 'Session already exists.' }
  return place(plan, { ...session, start: snap(session.start), dur: snap(session.dur) }, blocked, events)
}

export function removeSession(plan: readonly Study[], id: string): EditResult {
  const remaining = plan.filter(s => s.id !== id)
  if (remaining.length === plan.length) return { ok: false, reason: 'Session not found.' }
  return { ok: true, plan: remaining, warnings: [] }
}

export function moveSession(plan: readonly Study[], id: string, changes: Changes,
  blocked: readonly number[] = [], events: readonly Event[] = []): EditResult {
  const old = plan.find(s => s.id === id)
  if (!old) return { ok: false, reason: 'Session not found.' }
  return place(plan.filter(s => s !== old), {
    ...old, day: changes.day ?? old.day,
    start: changes.start === undefined ? old.start : snap(changes.start),
    dur: changes.dur === undefined ? old.dur : snap(changes.dur),
  }, blocked, events)
}
