import type { Study } from './engine/types'

// Fictional demo student "Linh", week of Mon Jan 11 2027. Unit 4 Stats test is Mon Jan 18.
export type Course = 'stats' | 'chem' | 'lit' | 'span'
export type Session = { id: string; day: number; title: string; start: number; dur: number; course: Course; moved?: boolean; why?: string }

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const FIRST_DATE = 11
export const TODAY = 0
export const LAST_DATE_DAY = 365 // later dates are typing mistakes
export const DAY_LIMIT = 100 // minutes; above this a day is flagged, never trimmed

const t = (h: number, m = 0) => h * 60 + m

export const before: Session[] = [
  { id: 'se', day: 0, title: 'Review · SE', start: t(16), dur: 40, course: 'stats', why: 'Standard error is your weakest Unit 4 skill, and the spacing formula says it is due today.' },
  { id: 'lab', day: 0, title: 'Catch-up: Lab 3', start: t(19), dur: 45, course: 'chem' },
  { id: 'set', day: 1, title: 'Practice set', start: t(16), dur: 45, course: 'stats' },
  { id: 'essay', day: 1, title: 'Essay outline', start: t(19, 30), dur: 45, course: 'lit' },
  { id: 'prev', day: 2, title: 'Preview: Unit 5', start: t(16), dur: 20, course: 'stats' },
  { id: 'hw', day: 2, title: 'Catch-up: Unit 5 HW', start: t(17), dur: 40, course: 'chem' },
  { id: 'binom', day: 3, title: 'Review · Binomial', start: t(16), dur: 30, course: 'stats' },
  { id: 'vocab', day: 3, title: 'Vocab review', start: t(20), dur: 20, course: 'span' },
  { id: 'mixed', day: 4, title: 'Mixed practice', start: t(16), dur: 45, course: 'stats' },
  { id: 'test', day: 5, title: 'Practice test', start: t(14), dur: 90, course: 'stats' },
  { id: 'light', day: 6, title: 'Light review', start: t(17), dur: 30, course: 'stats' },
]

// The same week with what the planner needs: Lab 3 is due Thursday, SE is the weakest skill.
export const demoWeek: Study[] = before.map((s) =>
  s.id === 'lab' ? { ...s, beforeDay: 3 } : s.id === 'se' ? { ...s, skill: 'SE', mastery: 0.41 } : s)

export type Deadline = { day: number; title: string; course: Course }
export const deadlines: Deadline[] = [
  { day: 3, title: 'Lab 3 report due', course: 'chem' },
  { day: 4, title: 'Vocab quiz', course: 'span' },
]

export const mastery: [string, number][] = [
  ['Normal calculations', 90],
  ['Sampling distributions', 82],
  ['Binomial probability', 67],
  ['Standard error', 41],
]

// One date rule for the whole app: local wall time stored in UTC fields, so no time zone can shift a day.
export const NOW = new Date(Date.UTC(2027, 0, FIRST_DATE + TODAY, 16))
export const dayOf = (date: string) => Math.round((Date.parse(date + 'T00:00:00Z') - Date.UTC(2027, 0, FIRST_DATE)) / 86400000)

export const courseName: Record<Course, string> = { stats: 'AP Statistics', chem: 'AP Chemistry', lit: 'World Literature', span: 'Spanish' }
/** Free text from an import or an email to one of our four courses, or null so the student can choose. */
export const courseId = (text: string): Course | null => {
  const hit = ([['stats', /\bstat(s|istics)?\b/i], ['chem', /\bchem(istry)?\b/i], ['lit', /\b(lit(erature)?|english)\b/i], ['span', /\bspan(ish)?\b/i]] as const).filter(([, re]) => re.test(text))
  return hit.length === 1 ? hit[0][0] : null
}

export const dayMinutes = (s: Session[]) => DAYS.map((_, d) => s.filter((x) => x.day === d).reduce((a, x) => a + x.dur, 0))
export const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`)
export const fmtTime = (m: number) => `${Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
