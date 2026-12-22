import type { Card } from 'ts-fsrs'
import type { Answer, History, Study } from '../engine/types'

export type Snapshot = {
  plan: Study[]
  answers: (Answer & { skill?: string; at?: Date })[]
  cards: Record<string, Card>
  history: History[]
}

const key = 'semita.study'
const version = 1
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function validSession(s: unknown) {
  if (!record(s) || typeof s.id !== 'string' || !s.id || typeof s.title !== 'string' ||
      typeof s.course !== 'string' || !['stats', 'chem', 'lit', 'span'].includes(s.course) || !integer(s.dur, 1)) return false
  if (s.skill !== undefined && typeof s.skill !== 'string') return false
  if (s.moved !== undefined && typeof s.moved !== 'boolean') return false
  if (s.why !== undefined && typeof s.why !== 'string') return false
  if (s.mastery !== undefined && !(typeof s.mastery === 'number' && s.mastery >= 0 && s.mastery <= 1)) return false
  if (s.beforeDay !== undefined && !Number.isInteger(s.beforeDay)) return false
  if (s.task !== undefined && !(record(s.task) && Number.isInteger(s.task.due) &&
      Number.isFinite(s.task.gradeWeight) && integer(s.task.dependentTopics, 0))) return false
  return s.day === -1 && s.start === -1 || integer(s.day, 0, 6) && integer(s.start, 0, 1439)
}

function validCard(c: unknown) {
  return record(c) && c.due instanceof Date && (c.last_review === undefined || c.last_review instanceof Date) &&
    typeof c.stability === 'number' && Number.isFinite(c.stability) && c.stability >= 0 &&
    typeof c.difficulty === 'number' && c.difficulty >= 0 && c.difficulty <= 10 && integer(c.state, 0, 3) &&
    ['scheduled_days', 'learning_steps', 'reps', 'lapses'].every(field => integer(c[field], 0))
}

function decode(raw: string): Snapshot {
  let value: unknown
  try {
    value = JSON.parse(raw, (field, item) => {
      if (typeof item !== 'string' || !['at', 'due', 'last_review'].includes(field)) return item
      const date = new Date(item)
      if (date.toISOString() !== item) throw new Error('Invalid date')
      return date
    })
  } catch {
    throw new Error('Semita save contains invalid JSON or dates.')
  }
  if (!record(value) || value.version !== version) throw new Error('Unsupported Semita save version.')
  const { plan, answers, cards, history } = value
  if (!Array.isArray(plan) || !plan.every(validSession) ||
      !Array.isArray(answers) || !answers.every(a => record(a) && typeof a.correct === 'boolean' &&
        typeof a.sure === 'boolean' && (a.skill === undefined || typeof a.skill === 'string') &&
        (a.at === undefined || a.at instanceof Date)) ||
      !record(cards) || !Object.values(cards).every(validCard) ||
      !Array.isArray(history) || !history.every(h => record(h) && Number.isInteger(h.day) &&
        integer(h.start, 0, 1439) && typeof h.done === 'boolean'))
    throw new Error('Corrupt Semita save. Check the plan, answers, cards and history.')
  return { plan, answers, cards, history } as Snapshot
}

export function load(): Snapshot | null {
  const raw = localStorage.getItem(key)
  return raw === null ? null : decode(raw)
}

export function save(snapshot: Snapshot) {
  load()
  const raw = JSON.stringify({ ...snapshot, version })
  decode(raw)
  localStorage.setItem(key, raw)
}

export function exportAll() {
  const raw = localStorage.getItem(key)
  if (raw === null) return 'null'
  decode(raw)
  return raw
}

export function deleteAll() {
  localStorage.removeItem(key)
}
