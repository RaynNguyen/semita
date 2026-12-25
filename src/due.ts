import { dropDeadline } from './applyEmail'
import { matchesDeadline } from './busy'
import { home, isoOf, TODAY, type Course, type Deadline, type DeadlineKind } from './data'
import type { Study } from './engine/types'
import { OVERDUE_DAYS } from './imports'
import { alike } from './plans'
import { isDone } from './progress'
import type { Snapshot } from './store'

export { OVERDUE_DAYS }

export const testKind = ({ title, test }: Pick<Deadline, 'title' | 'test'>) => {
  const word = /\b(quiz(?:zes)?|tests?|exams?|midterms?|finals)\b/i.exec(title)?.[1].toLowerCase()
  return !word ? (test ? 'Test' : null) : word.startsWith('quiz') ? 'Quiz' : word.startsWith('test') ? 'Test' : 'Exam'
}

export const KINDS: Record<DeadlineKind, string> = { test: 'Test', ahead: 'Getting ahead', reading: 'Reading', practice: 'Practice', other: 'Other' }

/** The saved type, which is a correction by hand, else what the title says. */
export const kindOf = (d: Pick<Deadline, 'kind' | 'title' | 'test'>): DeadlineKind => d.kind ?? (testKind(d) ? 'test'
  : /\b(read ahead|get(ting)? ahead|pre-?read\w*|preview|before class)\b/i.test(d.title) ? 'ahead'
  : /\b(read|reading|chapters?|pages?|textbook|article|annotat\w+)\b/i.test(d.title) ? 'reading'
  : /\b(practi[cs]e|worksheets?|problem sets?|problems|exercises?|drills?|frqs?|mcqs?)\b/i.test(d.title) ? 'practice' : 'other')

/** The list with one type corrected. A choice that matches the title saves nothing. */
export const withKind = (list: readonly Deadline[], d: Deadline, kind: DeadlineKind) => list.map((x) => {
  if (x !== d) return x
  const plain = { ...x }
  delete plain.kind
  return kindOf(plain) === kind ? plain : { ...plain, kind }
})

export function fromOf({ plans }: Pick<Snapshot, 'plans'>, d: Deadline) {
  if (d.src) return d.src.startsWith('p') ? 'PowerSchool' : 'Schoology'
  const planned = [d.course, home(d.course)].some((c) => plans?.[c]?.work.some((w) => w.on === isoOf(d.day) && alike(w.title, d.title)))
  return planned ? 'Daily plan' : d.topics?.length ? 'Classes' : 'Added in Semita'
}

/** The work that passes both filters. Empty means all. A class inside a shared one counts as that one. */
export const shown = (list: readonly Deadline[], course: Course | '', kind: DeadlineKind | '') =>
  list.filter((d) => (!course || home(d.course) === course) && (!kind || kindOf(d) === kind))

/** The page's groups in order, empty ones left out. */
export function groupsOf(list: readonly Deadline[], today = TODAY) {
  const open = list.filter((d) => !d.done).sort((a, b) => a.day - b.day)
  return ([
    ['Overdue', open.filter((d) => d.day < today)],
    ['Today', open.filter((d) => d.day === today)],
    ['Tomorrow', open.filter((d) => d.day === today + 1)],
    ['Next 7 days', open.filter((d) => d.day > today + 1 && d.day <= today + 7)],
    ['Later', open.filter((d) => d.day > today + 7)],
    ['Done', list.filter((d) => d.done).sort((a, b) => b.day - a.day)],
  ] as const).filter(([, items]) => items.length)
}

// The demo's catch-up sessions put "Catch-up: " before the work's title.
const isFor = (s: Study, d: Deadline) => matchesDeadline(s, d) || (s.course === d.course && s.title === `Catch-up: ${d.title}`)
export const sessionOf = ({ plan }: Snapshot, d: Deadline) => plan.find((s) => s.day >= 0 && isFor(s, d))

/** The plan without the unfinished sessions for this work. One that another open item could claim too stays. */
const without = (state: Snapshot, d: Deadline) => state.plan.filter((s) => isDone(state, s) || !isFor(s, d) ||
  (s.beforeDay !== d.day && state.deadlines.some((o) => o !== d && !o.done && isFor(s, o))))

export const markDone = (state: Snapshot, d: Deadline, done: boolean): Partial<Snapshot> => ({
  deadlines: state.deadlines.map((x) => x === d ? { ...x, done: done || undefined } : x),
  ...(done && { plan: without(state, d) }),
})

export const removeWork = (state: Snapshot, d: Deadline): Partial<Snapshot> => ({ ...dropDeadline(state, d), plan: without(state, d) })

/** Takes back one tick or removal: the work and its sessions return to where they were, and later changes stay. */
export function takeBack(state: Snapshot, before: Snapshot, after: Partial<Snapshot>, d: Deadline): Partial<Snapshot> {
  const at = before.deadlines.indexOf(d)
  const changed = after.deadlines!.filter((x) => !before.deadlines.includes(x))
  // A sync may have rebuilt the Schoology item since, so it is matched by its id too.
  const deadlines = state.deadlines.filter((x) => !changed.includes(x) && !(d.src && x.src === d.src))
  deadlines.splice(at, 0, d)
  const plan = [...state.plan]
  before.plan.forEach((s, i) => { if (after.plan && !after.plan.includes(s) && !plan.some((x) => x.id === s.id)) plan.splice(i, 0, s) })
  const picks = { ...state.picks }
  for (const key of Object.keys(after.picks ?? {})) if (before.picks?.[key] !== after.picks![key]) {
    if (before.picks?.[key]) picks[key] = before.picks[key]
    else delete picks[key]
  }
  return { deadlines, plan, ...(after.picks && { picks }) }
}
