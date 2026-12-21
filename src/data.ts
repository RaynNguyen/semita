// Fictional demo student "Linh", week of Mon Jan 11 2027. Unit 4 Stats test is Mon Jan 18.
export type Course = 'stats' | 'chem' | 'lit' | 'span'
export type Session = { id: string; day: number; title: string; start: number; dur: number; course: Course; moved?: boolean; why?: string }

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const FIRST_DATE = 11
export const TODAY = 0
export const DAY_LIMIT = 100 // minutes; above this a day is flagged, never trimmed

const t = (h: number, m = 0) => h * 60 + m

export const before: Session[] = [
  { id: 'se', day: 0, title: 'Spaced review · SE', start: t(16), dur: 40, course: 'stats', why: 'Standard error is your weakest Unit 4 skill, and the spacing formula says it is due today.' },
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

// Mon and Tue blocked: same 11 sessions squeezed into Wed to Sun, each a little shorter.
export const after: Session[] = [
  { id: 'se', day: 2, title: 'Review · SE', start: t(16), dur: 30, course: 'stats', moved: true, why: 'Mon and Tue are blocked. Your weakest skill moves first, so it keeps the earliest slot.' },
  { id: 'lab', day: 2, title: 'Catch-up: Lab 3', start: t(16, 40), dur: 35, course: 'chem', moved: true, why: 'Lab 3 is due Thursday, so it has to land before then.' },
  { id: 'prev', day: 2, title: 'Preview: Unit 5', start: t(19), dur: 15, course: 'stats' },
  { id: 'hw', day: 2, title: 'Catch-up: Unit 5 HW', start: t(19, 30), dur: 30, course: 'chem' },
  { id: 'set', day: 3, title: 'Practice set', start: t(16), dur: 35, course: 'stats', moved: true, why: 'Two fewer days, so reviews sit closer together. Shorter, but nothing was dropped.' },
  { id: 'binom', day: 3, title: 'Review · Binomial', start: t(16, 45), dur: 25, course: 'stats' },
  { id: 'vocab', day: 3, title: 'Vocab review', start: t(20), dur: 15, course: 'span' },
  { id: 'essay', day: 4, title: 'Essay outline', start: t(16), dur: 35, course: 'lit', moved: true, why: 'Friday afternoon was the free slot you use most often.' },
  { id: 'mixed', day: 4, title: 'Mixed practice', start: t(17), dur: 35, course: 'stats' },
  { id: 'test', day: 5, title: 'Practice test', start: t(14), dur: 75, course: 'stats' },
  { id: 'light', day: 6, title: 'Light review', start: t(17), dur: 25, course: 'stats' },
]

export const deadlines: { day: number; title: string; course: Course }[] = [
  { day: 3, title: 'Lab 3 report due', course: 'chem' },
  { day: 4, title: 'Vocab quiz', course: 'span' },
]

export const mastery: [string, number][] = [
  ['Normal calculations', 90],
  ['Sampling distributions', 82],
  ['Binomial probability', 67],
  ['Standard error', 41],
]

export const dayMinutes = (s: Session[]) => DAYS.map((_, d) => s.filter((x) => x.day === d).reduce((a, x) => a + x.dur, 0))
export const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`)
export const fmtTime = (m: number) => `${Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`

// Self-check: the squeeze keeps every session and frees Mon/Tue.
console.assert(after.length === before.length && after.every((s) => s.day >= 2), 'squeeze must keep all sessions off busy days')
