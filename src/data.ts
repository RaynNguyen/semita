import type { Study } from './engine/types'
import type { ClassPlan } from './planWork'
import { ME } from './me'
import { REAL } from './mode'
export { ME, type Item } from './me'

// Fictional demo student "Linh", week of Mon Jan 11 2027. Unit 4 Stats test is Mon Jan 18.
export type Course = 'stats' | 'chem' | 'lit' | 'span' | 'calc' | 'econ' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'c8' | 'c9' | 'c10' | 'c11' | 'c12' // c1 to c12 hold courses the student types in
export type Session = { id: string; day: number; title: string; start: number; dur: number; course: Course; moved?: boolean; why?: string }

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const LAST_DATE_DAY = 365 // later dates are typing mistakes
export let DAY_LIMIT = 100 // minutes; above this a day is flagged, never trimmed
let starts: readonly [number, number] = [910, 540] // when a real student's school days and days off open
/** The student's own study hours, or the usual ones. state.ts calls it beside setCourses. */
export function setHours({ dayLimit = 100, opensAt = [910, 540] }: { dayLimit?: number; opensAt?: [number, number] } = {}) {
  DAY_LIMIT = dayLimit
  starts = opensAt
}

const t = (h: number, m = 0) => h * 60 + m

export const before: Session[] = [
  { id: 'se', day: 0, title: 'Review · SE', start: t(16), dur: 40, course: 'stats', why: 'Standard error is your weakest Unit 4 skill, and the spacing formula says it is due today.' },
  { id: 'lab', day: 0, title: 'Catch-up: Lab 3', start: t(19), dur: 45, course: 'chem' },
  { id: 'set', day: 1, title: 'Practice set', start: t(16), dur: 45, course: 'stats' },
  { id: 'essay', day: 1, title: 'Essay outline', start: t(19, 30), dur: 45, course: 'lit' },
  { id: 'prev', day: 2, title: 'Preview: Unit 5', start: t(16), dur: 20, course: 'stats' },
  { id: 'hw', day: 2, title: 'Catch-up: Unit 5 HW', start: t(17), dur: 40, course: 'chem' },
  { id: 'binom', day: 3, title: 'Review · Tests for a mean', start: t(16), dur: 30, course: 'stats' },
  { id: 'vocab', day: 3, title: 'Vocab review', start: t(20), dur: 20, course: 'span' },
  { id: 'mixed', day: 4, title: 'Mixed practice', start: t(16), dur: 45, course: 'stats' },
  { id: 'test', day: 5, title: 'Practice test', start: t(14), dur: 90, course: 'stats' },
  { id: 'light', day: 6, title: 'Light review', start: t(17), dur: 30, course: 'stats' },
]

// The same week with what the planner needs: Lab 3 is due Thursday, SE is the weakest skill.
export const demoWeek: Study[] = before.map((s) =>
  s.id === 'lab' ? { ...s, beforeDay: 3 } : s.id === 'se' ? { ...s, skill: 'SE', mastery: 0.41 } : s.id === 'prev' ? { ...s, topic: 'Statistics 5.1' } : s)

export type DeadlineKind = 'reading' | 'practice' | 'ahead' | 'test' | 'other'
export type Deadline = { kind?: DeadlineKind; day: number; title: string; course: Course; src?: string; edited?: boolean; topics?: string[]; done?: boolean; test?: true } // test: a class plan says it is one, whatever its title; done: ticked off in Homework; topics: what a test covers; src: its id in Schoology; edited: an email changed it, so a sync leaves it alone
export const deadlines: Deadline[] = [
  { day: 3, title: 'Lab 3 report due', course: 'chem' },
  { day: 4, title: 'Vocab quiz', course: 'span' },
  { day: -3, title: 'Unit 5 HW', course: 'chem' },
]

export const mastery: [string, number][] = [
  ['Confidence intervals', 90],
  ['Sampling distributions', 82],
  ['Tests for a mean', 67],
  ['Standard error', 41],
]

// One date rule for the whole app: local wall time stored in UTC fields, so no time zone can shift a day.
// The demo clock is fixed. A real one is read when the page loads, to the quarter hour; App reloads when it is stale.
const real = new Date()
export const NOW = REAL
  ? new Date(Date.UTC(real.getFullYear(), real.getMonth(), real.getDate(), real.getHours(), Math.floor(real.getMinutes() / 15) * 15))
  : new Date(Date.UTC(2027, 0, 11, 16))
export const TODAY = (NOW.getUTCDay() + 6) % 7
export const CLOCK = NOW.getUTCHours() * 60 + NOW.getUTCMinutes()
const MONDAY = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate() - TODAY)
export const dateOf = (day: number) => new Date(MONDAY + day * 86400000)
export const dateNum = (day: number) => dateOf(day).getUTCDate()
export const isoOf = (day: number) => dateOf(day).toISOString().slice(0, 10)
export const dayOf = (date: string) => Math.round((Date.parse(date + 'T00:00:00Z') - MONDAY) / 86400000)
export const noSchool = (day: number) => !!ME?.noSchool.some(([from, to]) => from <= isoOf(day) && isoOf(day) <= to)

/** First minute a session can start: after school, or 9 AM on a real day without school, unless the student set other hours. */
export const opens = (day: number) => REAL ? starts[day > 4 || noSchool(day) ? 1 : 0] : day < 5 ? 910 : 840

/** What the plan works toward. */
export const GOAL = REAL && !ME ? { test: 'next test', skills: 'Your topics' } : ME ? { test: 'AP Stats exam', skills: 'AP Statistics topics' } : { test: 'Unit 4 test', skills: 'Unit 4 skills' }

export const given = { stats: 'AP Statistics', chem: 'AP Chemistry', lit: 'World Literature', span: 'Spanish', calc: 'Pre-Calculus', econ: 'AP Economics' }
const own = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11', 'c12'] as const
/** One course on the student's list. A removed one keeps its name, because planned sessions may still use it. */
export type Taken = { id: Course; name: string; off?: boolean; inside?: Course; second?: string; added?: 'new' | 'back' } // inside: the shared class it is part of; second: where semester 2 starts; added: the shared class was made by the switch, new or brought back
export const takenCourses = (saved?: Taken[]): Taken[] =>
  saved ?? (REAL && !ME ? [] : (Object.keys(given) as (keyof typeof given)[]).slice(0, ME ? 6 : 4).map((id) => ({ id, name: given[id] })))

// Filled from the saved list by setCourses, which state.ts calls before every redraw.
export const courseName = {} as Record<Course, string>
export const ownName = {} as Record<Course, string> // the saved names; courseName gives an inside course the shared one
export let courseIds: Course[] = []
let shared: Partial<Record<Course, Course>> = {}
let inner: Course[] = [] // courses inside a shared one, which courseIds leaves out
export function setCourses(saved?: Taken[]) {
  const list = takenCourses(saved)
  shared = Object.fromEntries(list.flatMap((c) => (c.inside && list.some((top) => top.id === c.inside && !top.off) ? [[c.id, c.inside]] : [])))
  Object.assign(courseName, given, Object.fromEntries(list.map((c) => [c.id, c.name])))
  Object.assign(ownName, courseName)
  for (const id of Object.keys(shared) as Course[]) courseName[id] = ownName[home(id)]
  // A shared class made by the switch takes Micro's color, which the student knows from their sessions.
  const colorOf = (top: Course) => {
    const made = list.some((c) => c.id === top && c.added)
    return (made && list.find((c) => shared[c.id] === top && half(c.name) === 'micro')?.id) || top
  }
  for (const id of Object.keys(tones) as Course[]) { const from = colorOf(home(id)); tone[id] = tones[from]; dot[id] = dots[from] }
  courseIds = list.filter((c) => !c.off && !shared[c.id]).map((c) => c.id)
  inner = list.filter((c) => !c.off && shared[c.id]).map((c) => c.id)
}

/** The shared class a course sits inside, else the course itself. */
export const home = (id: Course): Course => shared[id] ?? id
/** "micro" or "macro", when a name says which half of economics it is. */
export const half = (name: string) => /\bmicro/i.exec(name)?.[0].toLowerCase() ?? /\bmacro/i.exec(name)?.[0].toLowerCase()
/** The listed courses inside a shared class. */
export const insideOf = (id: Course) => inner.filter((c) => home(c) === id)

/** The daily plan to show for a course: its shared class's own, else the newest saved under a course inside that class, else its own. */
export function planFor({ courses, plans = {} }: { courses?: Taken[]; plans?: Partial<Record<Course, ClassPlan>> }, id: Course): ClassPlan | undefined {
  const list = takenCourses(courses), top = list.find((c) => c.id === id)?.inside ?? id
  const newest = list.filter((c) => c.inside === top && !c.off).flatMap((c) => plans[c.id] ?? []).sort((a, b) => b.read - a.read)[0]
  return plans[top] ?? newest ?? plans[id]
}

export const tone: Record<Course, string> = {
  stats: 'bg-stats-wash text-stats border-stats-dot', chem: 'bg-chem-wash text-chem border-chem-dot', lit: 'bg-lit-wash text-lit border-lit-dot', span: 'bg-span-wash text-span border-span-dot', calc: 'bg-calc-wash text-calc border-calc-dot', econ: 'bg-econ-wash text-econ border-econ-dot',
  // shortcut: six colors, so a seventh course shares one, until there are more course colors.
  // The order starts with iris and keeps the two darkest, blue and plum, apart.
  c1: 'bg-stats-wash text-stats border-stats-dot', c2: 'bg-chem-wash text-chem border-chem-dot', c3: 'bg-span-wash text-span border-span-dot', c4: 'bg-calc-wash text-calc border-calc-dot', c5: 'bg-lit-wash text-lit border-lit-dot', c6: 'bg-econ-wash text-econ border-econ-dot',
  c7: 'bg-stats-wash text-stats border-stats-dot', c8: 'bg-chem-wash text-chem border-chem-dot', c9: 'bg-span-wash text-span border-span-dot', c10: 'bg-calc-wash text-calc border-calc-dot', c11: 'bg-lit-wash text-lit border-lit-dot', c12: 'bg-econ-wash text-econ border-econ-dot',
}
export const dot: Record<Course, string> = {
  stats: 'bg-stats-dot', chem: 'bg-chem-dot', lit: 'bg-lit-dot', span: 'bg-span-dot', calc: 'bg-calc-dot', econ: 'bg-econ-dot',
  c1: 'bg-stats-dot', c2: 'bg-chem-dot', c3: 'bg-span-dot', c4: 'bg-calc-dot', c5: 'bg-lit-dot', c6: 'bg-econ-dot',
  c7: 'bg-stats-dot', c8: 'bg-chem-dot', c9: 'bg-span-dot', c10: 'bg-calc-dot', c11: 'bg-lit-dot', c12: 'bg-econ-dot',
}
const tones = { ...tone }, dots = { ...dot } // each course's own colors, to give back after separating
setCourses()

// Micro and Macro as one class: they point at an AP Economics course with `inside`. No saved session or due date is rewritten.
export const econPart = (c: Taken) => /\b(micro|macro)(economics)?\b/i.test(c.name) && subjectOf(c.name) === 'econ'
export const econWhole = (c: Taken) => [' economics ', ' econ '].includes(words(c.name))
/** The class Micro and Macro sit inside, if any. */
export const sharedEcon = (list: Taken[]) => list.find((c) => !c.off && list.some((m) => !m.off && m.inside === c.id))
/** Whether there is anything to join or to take apart. */
export function econSwitch(list: Taken[]) {
  const live = list.filter((c) => !c.off), parts = live.filter(econPart)
  return !!sharedEcon(list) || (live.some(econWhole) ? parts.length > 0 : parts.some((c) => /micro/i.test(c.name)) && parts.some((c) => /macro/i.test(c.name)))
}
export function combineEcon(list: Taken[], used: (id: Course) => boolean): Taken[] {
  let next = list, top = list.find((c) => !c.off && econWhole(c))
  if (!top) {
    const gone = list.find((c) => c.off && econWhole(c))
    if (gone) {
      const { off: _, ...had } = gone
      top = { ...had, added: 'back' }
      next = list.map((c) => (c === gone ? top! : c))
    } else {
      next = addCourse(list, 'AP Economics', used)
      top = { ...next.at(-1)!, added: 'new' }
      next = [...next.slice(0, -1), top]
    }
  }
  return next.map((c) => (!c.off && c.id !== top.id && econPart(c) ? { ...c, inside: top.id } : c))
}
/** Takes them apart. A shared class the switch made goes away again, unless something was saved under it. */
export function separateEcon(list: Taken[], used: (id: Course) => boolean): Taken[] {
  const tops = new Set(list.flatMap((c) => c.inside ?? []))
  return list.flatMap((c): Taken[] => {
    const { inside: _, second: __, added, ...rest } = c
    if (!tops.has(c.id) || !added) return [rest]
    if (!used(c.id)) return added === 'back' ? [{ ...rest, off: true }] : []
    return [{ ...rest, added }] // still the switch's own, so it takes Micro's color again when combined again
  })
}

const subjects = [['stats', /\bstat(s|istics)?\b/i], ['chem', /\bchem(istry)?\b/i], ['lit', /\b(lit(erature)?|english)\b/i], ['span', /\bspan(ish)?\b/i], ['calc', /\b(pre-?)?calc(ulus)?\b/i], ['econ', /\b(econ(omics)?|(macro|micro)(economics)?)\b/i]] as const
/** The one subject a name belongs to: Macroeconomics and Economics are both "econ", and Home Economics or macro photography is not. */
export const subjectOf = (name: string) => { if (/\bhome econ|\b(macro|micro)[ -]?(photo|bio)/i.test(name)) return null; const hit = subjects.filter(([, re]) => re.test(name)); return hit.length === 1 ? hit[0][0] : null }
const words = (text: string) => ` ${text.toLowerCase().split(/[^\p{L}\p{M}\p{N}+#]+/u).filter((w) => w && !/^(ap|ib|honou?rs)$/.test(w)).join(' ')} `
/** Free text from an import or an email to one of the student's courses, or null so they can choose. A course's full name wins; a typed-in course and a subject that both fit are a choice. */
export const courseId = (text: string): Course | null => {
  const ids = [...courseIds, ...inner], homes = (found: Course[]) => [...new Set(found.map(home))]
  const named = homes(ids.filter((id) => ownName[id].toLowerCase() === text.trim().toLowerCase()))
  if (named.length === 1) return named[0] // "AP Chemistry" is itself, even beside "Chemistry"
  const exact = homes(ids.filter((id) => words(text).trim() && words(ownName[id]) === words(text)))
  if (exact.length === 1) return exact[0]
  const typed = own.filter((id) => ids.includes(id) && words(ownName[id]).trim() && words(text).includes(words(ownName[id])))
  const hit = subjects.filter(([id, re]) => ids.includes(id) && re.test(text)).map(([id]) => id)
  const all = homes([...typed, ...hit])
  return all.length === 1 ? all[0] : null
}

/** The same for a class name, where "Art History: P2" is Art History, even beside Art. */
export const courseNamed = (name: string) => courseId(name) ?? courseId(name.split(/\s*:\s/)[0])

/** The list with one more course. Throws when it is already there or the list is full. `used` says whether saved work still names a removed course. */
export function addCourse(list: Taken[], name: string, used: (id: Course) => boolean = () => true): Taken[] {
  const same = (c: Taken) => c.name.toLowerCase() === name.toLowerCase()
  if (list.some((c) => !c.off && same(c))) throw new Error(`${name} is already in your list.`)
  // A subject Semita knows gets its own slot back, so Statistics keeps its practice questions. Organic Chemistry is not the Chemistry that was removed.
  const known = subjects.filter(([, re]) => re.test(name)), rest = (text: string) => words(text).replace(known[0][1], '').trim()
  const free = known.length === 1 && !list.some((c) => c.id === known[0][0] && (!c.off || rest(c.name) !== rest(name)))
  const id = list.find(same)?.id ?? (free ? known[0][0] : own.find((o) => !list.some((c) => c.id === o)) ?? own.find((o) => list.some((c) => c.id === o && c.off) && !used(o)))
  if (!id) throw new Error('Your list is full. Remove a course that has no sessions or due dates.')
  // The same course again keeps where it sits; another one in a reused slot does not.
  const { off: _, ...had } = list.find(same) ?? {}
  return [...list.filter((c) => c.id !== id), { ...had, id, name }]
}

export const dayMinutes = (s: Session[]) => DAYS.map((_, d) => s.filter((x) => x.day === d).reduce((a, x) => a + x.dur, 0))
export const fmtDur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`)
/** Hours are PM unless they say AM. */
export const fmtTime = (m: number) => `${Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}${m < 720 ? ' AM' : ''}`
