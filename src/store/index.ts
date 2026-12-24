import type { Card } from 'ts-fsrs'
import type { Course, Deadline, DeadlineKind, Taken } from '../data'
import type { Answer, Event, History, Study } from '../engine/types'
import type { Saved } from '../topics'
import type { School } from '../school'
import type { ClassPlan } from '../planWork'
import { ACCOUNT } from '../mode'

export type Snapshot = {
  plan: Study[]
  answers: (Answer & { skill?: string; at?: Date; q?: string })[]
  cards: Record<string, Card>
  history: History[]
  blocked: number[] // days marked busy, 0 = Mon
  deadlines: Deadline[]
  mastery: Record<string, number> // skill name to 0..1
  testDay: number // the Unit 4 test; 7 = next Monday
  ready: boolean // setup finished
  startPlan: boolean // Today shows a sentence for getting started
  explain: 'diagram' | 'text' // how Practice shows a mistake
  events?: Event[] // from Google Calendar, and busy hours the student typed
  picks?: Record<string, Course | 'skip'> // the course the student chose for Schoology work that names none
  grades?: Partial<Record<Course, string>> // from PowerSchool
  school?: School // from the browser extension
  plans?: Partial<Record<Course, ClassPlan>> // teachers' daily plans
  courses?: Taken[] // the student's own list; absent until they change it
  aps?: string[] // AP classes on the Classes screen
  topics?: Record<string, Saved> // notes, questions and progress, by topic
  markers?: Record<string, string> // the topic each AP class has reached
  later?: string[] // topics that did not fit, planned when the next week starts
  weekStart?: string // the Monday that day 0 stands for
  caughtUp?: string // the date missed sessions were last moved
  dayLimit?: number // the most study minutes in a day, 30 to 300
  opensAt?: [number, number] // minute of the day studying can start: school days, weekends
}

export const key = ACCOUNT ? 'semita.account' : 'semita.study' // the demo and an account never share a save
const version = 1
const courses = ['stats', 'chem', 'lit', 'span', 'calc', 'econ', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11', 'c12']
const kinds: DeadlineKind[] = ['reading', 'practice', 'ahead', 'test', 'other']
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function validSession(s: unknown) {
  if (!record(s) || typeof s.id !== 'string' || !s.id || typeof s.title !== 'string' ||
      typeof s.course !== 'string' || !courses.includes(s.course) || !integer(s.dur, 1)) return false
  if (s.skill !== undefined && typeof s.skill !== 'string') return false
  if (s.topic !== undefined && typeof s.topic !== 'string') return false
  if (s.moved !== undefined && typeof s.moved !== 'boolean') return false
  if (s.locked !== undefined && s.locked !== true) return false
  if (s.from !== undefined && !(record(s.from) && integer(s.from.day, 0, 6) && integer(s.from.start, 0, 1439))) return false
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

function validTopic(t: unknown) {
  return record(t) && (t.known === undefined || typeof t.known === 'boolean') && (t.notes === undefined || typeof t.notes === 'string') &&
    (t.card === undefined || validCard(t.card)) && (t.questions === undefined || Array.isArray(t.questions) && t.questions.every(q => record(q) &&
      typeof q.prompt === 'string' && typeof q.quote === 'string' && Array.isArray(q.choices) &&
      q.choices.every(c => record(c) && typeof c.k === 'string' && typeof c.text === 'string' && typeof c.mistake === 'string') &&
      q.choices.some(c => c.k === q.correct) && (q.by === undefined || q.by === 'code') && (q.right === undefined || typeof q.right === 'boolean') && (q.at === undefined || q.at instanceof Date) &&
      (q.bank === undefined || q.bank === true) && (q.open === undefined || q.open === true) && (q.src === undefined || typeof q.src === 'string') && (q.ref === undefined || typeof q.ref === 'string')))
}

const words = (value: unknown) => record(value) && Object.values(value).every(v => typeof v === 'string')
function validSchool(s: unknown) {
  return record(s) && words(s.who) && words(s.from) && record(s.at) && Object.values(s.at).every(t => typeof t === 'number' && Number.isFinite(t)) &&
    Array.isArray(s.courses) && s.courses.every(c => record(c) && typeof c.name === 'string' && (c.terms === undefined || Array.isArray(c.terms) && c.terms.every(words)) && Object.entries(c).every(([k, v]) => k === 'terms' || typeof v === 'string')) &&
    Array.isArray(s.work) && s.work.every(w => record(w) && typeof w.id === 'string' && typeof w.title === 'string' && typeof w.course === 'string' && (w.link === undefined || String(w.link).startsWith('https:')) &&
      (w.flags === undefined || Array.isArray(w.flags) && w.flags.every(f => typeof f === 'string')) && Object.entries(w).every(([k, v]) => k === 'flags' || typeof v === 'string')) &&
    Array.isArray(s.history) && s.history.every(h => words(h) && typeof (h as Record<string, unknown>).course === 'string' && typeof (h as Record<string, unknown>).grade === 'string')
}

const dated = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v))
/** Stricter than `dated`, which takes Feb 30: saves made before these fields may hold one. */
const real = (v: unknown) => dated(v) && new Date(v as string).toISOString().startsWith(v as string)
function validPlan(p: unknown) {
  return record(p) && typeof p.read === 'number' && (p.link === undefined || String(p.link).startsWith('https:')) && (p.block === undefined || typeof p.block === 'string') &&
    (p.last === undefined || real(p.last)) && (p.sum === undefined || typeof p.sum === 'string') &&
    [p.lessons, p.work].every(l => Array.isArray(l) && l.every(x => record(x) && dated(x.on) && typeof x.title === 'string'))
}

function decode(raw: string): Snapshot {
  let value: unknown
  try {
    value = JSON.parse(raw, (field, item) => {
      if (typeof item !== 'string' || !['at', 'due', 'last_review'].includes(field)) return item
      // A student's course can be called "Due", so other text stays text. The checks below refuse it where a date belongs.
      const date = new Date(item)
      return !Number.isNaN(date.getTime()) && date.toISOString() === item ? date : item
    })
  } catch {
    throw new Error('Semita save contains invalid JSON or dates.')
  }
  if (!record(value) || value.version !== version) throw new Error('Unsupported Semita save version.')
  const { plan, answers, cards, history, blocked, deadlines, mastery, testDay, ready, startPlan = false, explain = 'diagram', weekStart, events, picks, grades, aps, topics, markers, later, school, plans, courses: taken, caughtUp, dayLimit, opensAt } = value
  if (!Array.isArray(plan) || !plan.every(validSession) ||
      !Array.isArray(answers) || !answers.every(a => record(a) && typeof a.correct === 'boolean' &&
        typeof a.sure === 'boolean' && (a.skill === undefined || typeof a.skill === 'string') &&
        (a.at === undefined || a.at instanceof Date) && (a.q === undefined || typeof a.q === 'string')) ||
      !record(cards) || !Object.values(cards).every(validCard) ||
      !Array.isArray(history) || !history.every(h => record(h) && Number.isInteger(h.day) &&
        integer(h.start, 0, 1439) && typeof h.done === 'boolean' && (h.id === undefined || typeof h.id === 'string')) ||
      !Array.isArray(blocked) || !blocked.every(d => integer(d, 0, 6)) ||
      !Array.isArray(deadlines) || !deadlines.every(d => record(d) && integer(d.day, -100000, 100000) &&
        typeof d.title === 'string' && courses.includes(d.course as string) &&
        (d.src === undefined || typeof d.src === 'string') && (d.edited === undefined || typeof d.edited === 'boolean') && (d.done === undefined || typeof d.done === 'boolean') && (d.test === undefined || d.test === true) && (d.kind === undefined || kinds.includes(d.kind as DeadlineKind)) &&
        (d.topics === undefined || Array.isArray(d.topics) && d.topics.every(k => typeof k === 'string'))) ||
      (events !== undefined && !(Array.isArray(events) && events.every(e => record(e) && typeof e.title === 'string' && (e.own === undefined || e.own === true) &&
        integer(e.day, 0) && integer(e.start, 0, 1439) && integer(e.dur, 1, 1440)))) ||
      (picks !== undefined && !(record(picks) && Object.values(picks).every(c => c === 'skip' || courses.includes(c as string)))) ||
      (grades !== undefined && !(record(grades) && Object.entries(grades).every(([c, g]) => courses.includes(c) && typeof g === 'string'))) ||
      (taken !== undefined && !(Array.isArray(taken) && taken.every(c => record(c) && courses.includes(c.id as string) &&
        typeof c.name === 'string' && c.name.trim() !== '' && (c.off === undefined || typeof c.off === 'boolean') &&
        (c.inside === undefined || c.inside !== c.id && courses.includes(c.inside as string)) && (c.second === undefined || typeof c.second === 'string')) &&
        new Set(taken.map(c => c.id)).size === taken.length)) ||
      (school !== undefined && !validSchool(school)) ||
      (plans !== undefined && !(record(plans) && Object.entries(plans).every(([c, p]) => courses.includes(c) && validPlan(p)))) ||
      (aps !== undefined && !(Array.isArray(aps) && aps.every(a => typeof a === 'string'))) ||
      (topics !== undefined && !(record(topics) && Object.values(topics).every(validTopic))) ||
      (later !== undefined && !(Array.isArray(later) && later.every(k => typeof k === 'string'))) ||
      (markers !== undefined && !(record(markers) && Object.values(markers).every(m => typeof m === 'string'))) ||
      (caughtUp !== undefined && !real(caughtUp)) || (dayLimit !== undefined && !integer(dayLimit, 30, 300)) ||
      (opensAt !== undefined && !(Array.isArray(opensAt) && opensAt.length === 2 && opensAt.every(m => integer(m, 0, 1439)))) ||
      !record(mastery) || !Object.values(mastery).every(m => typeof m === 'number' && m >= 0 && m <= 1) ||
      !Number.isInteger(testDay) || typeof ready !== 'boolean' ||
      typeof startPlan !== 'boolean' || (explain !== 'diagram' && explain !== 'text') ||
      (weekStart !== undefined && (typeof weekStart !== 'string' || Number.isNaN(Date.parse(weekStart)))))
    throw new Error('Corrupt Semita save. Check every field.')
  return { plan, answers, cards, history, blocked, deadlines, mastery, testDay, ready, startPlan, explain, events, picks, grades, aps, topics, markers, later, school, plans, courses: taken, ...(caughtUp !== undefined && { caughtUp }), ...(dayLimit !== undefined && { dayLimit }), ...(opensAt !== undefined && { opensAt }), ...(weekStart !== undefined && { weekStart }) } as Snapshot
}

export function load(): Snapshot | null {
  const raw = localStorage.getItem(key)
  return raw === null ? null : decode(raw)
}

export function save(snapshot: Snapshot) {
  load()
  const raw = JSON.stringify({ ...snapshot, version })
  decode(raw)
  write(raw)
}

function write(raw: string) {
  try { localStorage.setItem(key, raw) } catch { throw new Error('This browser’s storage is full or turned off.') }
}

/** The save as it is, for a copy of one that cannot be opened. */
export const rawSave = () => localStorage.getItem(key)

export function exportAll() {
  const raw = localStorage.getItem(key)
  if (raw === null) return 'null'
  decode(raw)
  return raw
}

/** Replaces everything with an exported file. Throws before touching the save if the file is not valid. */
export function importAll(raw: string) {
  decode(raw)
  write(raw)
}

export function deleteAll() {
  localStorage.removeItem(key)
}
