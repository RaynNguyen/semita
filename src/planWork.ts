import { followWork } from './busy'
import { dayOf, econPart, econWhole, home, isoOf, LAST_DATE_DAY, planFor, takenCourses, TODAY, type Course, type Deadline } from './data'
import { testKind } from './due'
import { goneKey, wasRemoved, workKey } from './imports'
import { PLAN_INPUT } from './planPrompt'
import { alike, brief, EXAM, lessonOf, readPlan, type Brief, type Plan, type PlanItem } from './plans'
import type { Snapshot } from './store'

/** A class's daily plan as the week keeps it. The teacher's text is not kept. Dates are written out, because day numbers move every Monday. */
export type ClassPlan = { read: number; link?: string; block?: string; last?: string; sum?: string; lessons: { on: string; title: string }[]; work: { on: string; title: string }[] }
/** `was`: the plan had this on another day before. */
export type Found = PlanItem & { was?: Deadline }

/** The plan's date column for a block, when exactly one fits: "D Block", "Block D", "A/D", "3rd Period" or "P3". A number, or a letter beside "Date", "Class" or "Section", needs "Block" or "Period": "Date 1" can be the first date. */
export function columnOf(names: readonly string[], block: string): string | undefined {
  const fits = names.filter((name) => {
    const all = name.toUpperCase().split(/[^\p{L}\d]+/u)
    const words = all.map((w) => w.replace(/^P(?=\d\d?$)|(?<=^\d\d?)(ST|ND|RD|TH)$/, '')).filter((w) => w && !/^(BLOCKS?|BLK|PERIODS?|PER|PD|SECTIONS?|CLASS(ES)?|DATES?|AND)$/.test(w))
    return words.includes(block) && words.every((w) => /^(\p{L}|\d\d?)$/u.test(w)) && !(/\d/.test(block) && /\d\s*[./-]\s*\d/.test(name)) // a date or a range, not periods
      && (all.some((w) => /^(BLOCKS?|BLK|PERIODS?|PER|PD|P\d\d?)$/.test(w)) || (!/\d/.test(block) && !all.some((w) => /^(SECTIONS?|CLASS(ES)?|DATES?)$/.test(w))))
  })
  return fits.length === 1 ? fits[0] : undefined
}

// "Quiz: colour codes" is not the colour code sheet due that day.
const named = (d: Deadline, x: PlanItem) => d.day === x.day && alike(d.title, x.title) && (x.kind !== 'test' || !!testKind(d) || !EXAM.test(x.quote))
/** One test on a day is one test, whatever it is called. */
const sameDayTest = (d: Deadline, x: PlanItem) => d.day === x.day && x.kind === 'test' && !!testKind(d)

// "Poem quiz" and "Sonnet quiz" are two quizzes. "Quiz" can be either.
const same = (a: string, b: string) => { const [x, y] = [a, b].map((t) => t.replace(/\b(?:quiz(?:zes)?|tests?|exams?|essays?|projects?|homework)\b/gi, '')); return alike(a, b) && ([x, y].some((t) => !/\p{L}{3}/u.test(t)) || alike(x, y)) }

/** Pairs what the last reading had on a date the plan no longer gives it with the work that is new. One goes to one, the same title and then the nearest date first. */
function match(state: Snapshot, course: Course, items: readonly PlanItem[]) {
  const mine = state.deadlines.filter((d) => home(d.course) === course)
  // In a shared class the Micro plan or the Macro plan may be the one that changed: it is the one that shares the most titles with this reading.
  // shortcut: one reading that moves dates in both halves' plans doubles the half not picked, pair each half on its own when a class shows it.
  const shares = (p?: ClassPlan) => p?.work.filter((w) => items.some((x) => alike(w.title, x.title))).length ?? 0
  const last = (Object.keys(state.plans ?? {}) as Course[]).filter((c) => home(c) === course).map((c) => state.plans![c])
    .reduce((best, p) => (shares(p) > shares(best) ? p : best), planFor(state, course))?.work ?? []
  // A test a plan added stands for its day only while readings have it there. Removed by the teacher, it would hide the next one.
  const stands = (d: Deadline) => !d.test || last.some((w) => dayOf(w.on) === d.day && alike(d.title, w.title))
  // Only from today on: a date before the reading starts is not in `items`, so it cannot be told whether the plan still has it.
  const gone = last.map((w) => ({ day: dayOf(w.on), title: w.title }))
    .filter((w) => w.day >= TODAY && !items.some((y) => y.day === w.day && alike(y.title, w.title)))
  // `open` work moves. Work that is done, or was left out, stays as it is, and so does not come back under its new date.
  // While pairing, a row the plan no longer has on its day does not stand for another test: it may have moved.
  const stale = new Set<Deadline>()
  const olds = gone.flatMap((w) => {
    const there = mine.filter((d) => d.day === w.day && alike(d.title, w.title) && !items.some((y) => named(d, y)))
    for (const d of there) stale.add(d)
    const open = there.filter((d) => !d.done)
    if (open.length) return open.map((d) => ({ ...w, row: d as Deadline | undefined, open: d as Deadline | undefined }))
    return there.length || wasRemoved(state.picks, { ...w, course }) ? [{ ...w, row: there[0] as Deadline | undefined, open: undefined }] : []
  })
  const fresh = items.filter((x) => x.day >= TODAY && x.day <= LAST_DATE_DAY && !wasRemoved(state.picks, { ...x, course }) && !mine.some((d) => named(d, x) || (!stale.has(d) && stands(d) && sameDayTest(d, x))))
  const other = (a: string, b: string) => Number(a.trim().toLowerCase() !== b.trim().toLowerCase())
  const pairs = olds.flatMap((o) => fresh.filter((x) => same(o.title, x.title)).map((x) => ({ o, x, inexact: other(o.title, x.title), far: Math.abs(x.day - o.day) })))
    // shortcut: done or left out work moved more than two weeks is offered again, so that next month's quiz is not taken for it.
    .filter((p) => p.o.open || p.far <= 14)
    .sort((a, b) => a.inexact - b.inexact || a.far - b.far || Number(!a.o.open) - Number(!b.o.open))
  const taken = new Set<object>(), moved = new Set<Deadline | undefined>(), was = new Map<PlanItem, Deadline>(), settled = new Set<PlanItem>()
  for (const { o, x } of pairs) {
    const source = o.open ?? o
    if (taken.has(source) || taken.has(x)) continue
    taken.add(source).add(x)
    moved.add(o.row)
    if (o.open) was.set(x, o.open); else settled.add(x)
  }
  // A row that did not move stands for its day after all.
  const stays = mine.filter((d) => !moved.has(d) && stands(d))
  return {
    was, settled,
    fresh: fresh.filter((x) => !settled.has(x) && (was.has(x) || !stays.some((d) => sameDayTest(d, x)))),
    // A plan's test that now stands for one worded differently is remembered, or the next reading would offer that one.
    kept: stays.filter((d) => d.test && items.some((x) => !named(d, x) && sameDayTest(d, x))).map((d) => ({ on: isoOf(d.day), title: d.title })),
  }
}

/** What the plan holds that the week does not: work from today on, not there under another name, and not turned down before. */
export function newWork(state: Snapshot, course: Course, items: readonly PlanItem[]): Found[] {
  const { was, fresh } = match(state, course, items)
  // Homework keeps one row for a title on a day, and a test is the one to keep.
  const key = (x: PlanItem) => workKey({ ...x, course }), tests = new Set(fresh.filter((x) => x.kind === 'test').map(key)), seen = new Set<string>()
  return fresh.filter((x) => (x.kind === 'test' || !tests.has(key(x))) && !seen.has(key(x)) && !!seen.add(key(x)))
    .map((x) => (was.has(x) ? { ...x, was: was.get(x) } : x))
}

/** What the student agreed to. Work they unticked is remembered, so the next read does not offer it again. */
export function addPlan(state: Snapshot, course: Course, plan: Plan, { days }: Brief, items: readonly PlanItem[], yes: readonly Found[], refused: readonly Found[], how: Pick<ClassPlan, 'link' | 'block' | 'last' | 'sum'>, now: number): Partial<Snapshot> {
  const moved = yes.flatMap((x) => (x.was ? [{ old: x.was, day: x.day }] : []))
  const added = yes.filter((x) => !x.was).map((x): Deadline => ({ day: x.day, title: x.title, course, ...(x.kind === 'test' && { test: true as const }) }))
  const known = new Set<string>(), deadlines = [
    ...state.deadlines.map((d) => { const to = moved.find((m) => m.old === d); return to ? { ...d, day: to.day, ...(d.src && { edited: true }) } : d }), ...added,
  ].filter((d) => { const k = workKey(d); return !added.includes(d) || (!known.has(k) && !!known.add(k)) })
  // Done or left out work under a new date is remembered as left out there, or the next reading would offer it.
  const { settled, kept } = match(state, course, items), skipped = [...refused, ...settled]
  const next = followWork(state, moved.map((m) => ({ old: m.old, day: m.day > TODAY ? m.day : undefined })))
  return {
    deadlines, ...(next && { plan: next }),
    ...(skipped.length && { picks: { ...state.picks, ...Object.fromEntries(skipped.map((x) => [goneKey({ ...x, course }), 'skip' as const])) } }),
    plans: { ...state.plans, [course]: {
      read: now, ...(how.link && { link: how.link }), ...(how.block && { block: how.block }), ...(how.last && { last: how.last }), ...(how.sum && { sum: how.sum }),
      lessons: days.flatMap((d) => { const title = lessonOf(plan, d.day); return title ? [{ on: isoOf(d.day), title }] : [] }),
      work: [...items.map((x) => ({ on: isoOf(x.day), title: x.title })), ...kept],
    } },
  }
}

/** A plan with no class ahead goes to no AI. Its link and last class date are kept, and so are the lessons and work already read: match() needs them. */
export function keepPlan(state: Snapshot, course: Course, how: Pick<ClassPlan, 'link' | 'block'>, last: number, now: number): Partial<Snapshot> {
  const old = planFor(state, course)
  const kept = { read: now, ...(how.link && { link: how.link }), ...(how.block && { block: how.block }), lessons: old?.lessons ?? [], work: old?.work ?? [], last: isoOf(last) }
  return { plans: { ...state.plans, [course]: kept } }
}

/** What each class does on a day, in the order of the student's courses. */
export function lessonsOn(state: Snapshot, day: number) {
  const all = [...new Set((Object.keys(state.plans ?? {}) as Course[]).map(home))].flatMap((course) => (planFor(state, course)?.lessons ?? []).filter((l) => l.on === isoOf(day)).map((l) => ({ course, title: l.title })))
  // After separating, the AP Economics plan stays: a lesson Micro or Macro lists for itself is not listed again under it.
  const list = takenCourses(state.courses), is = (test: typeof econPart, id: Course) => list.some((c) => c.id === id && test(c))
  return all.filter((l) => !is(econWhole, l.course) || !all.some((o) => is(econPart, o.course) && o.title.toLowerCase() === l.title.toLowerCase()))
}

const SOON = 21 // work this many days out is in plain view; a sheet's tab with a class that close is preferred
export const nextClass = (plan: Plan) => plan.days.find((d) => d.day >= TODAY)?.day
/** No class from today on, and nothing dated at the top still to come: no AI reads such a plan. */
export const noneAhead = (plan: Plan, part: Brief) => nextClass(plan) === undefined && part.lines.every((l) => l.at)
/** The plan cut for the saved date column, or else PowerSchool's block's. */
const cutFor = (text: string, mine: string, block: string) => {
  const first = readPlan(text, mine, block)
  return first && readPlan(text, first.blocks.includes(mine) ? mine : columnOf(first.blocks, block) ?? mine, block)
}

/** Of a file's tabs, the one that is read. `mine` is the saved date column, `block` PowerSchool's. */
export function bestPiece<P extends { text: string }>(pieces: P[], mine: string, block: string): P {
  // What a sheet's tab has to say: 4 with a class in the next three weeks, 3 with one later, 2 with only the last class, 1 with other dates, 0 when it is no plan.
  const worth = ({ text }: P) => {
    const plan = cutFor(text, mine, block)
    if (!plan) return 0
    const next = nextClass(plan)
    return next !== undefined ? (next <= TODAY + SOON ? 4 : 3) : brief(plan, TODAY, PLAN_INPUT).lines.length ? 2 : 1
  }
  // The first of equals: the tab the link opens comes first.
  return pieces.map((p) => ({ p, worth: worth(p) })).reduce((a, b) => (b.worth > a.worth ? b : a)).p
}

/** A short mark of a plan's text, to see later that it changed. Not for safety, so no crypto. */
export function sumOf(text: string) {
  const plain = text.replace(/\r\n?/g, '\n')
  let a = 0x811c9dc5, b = 0
  for (const c of plain) { a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193); b = (Math.imul(b, 31) + c.codePointAt(0)!) | 0 }
  return `${plain.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`
}

/** The last class date to keep. None when it is past, or a later date could not be read: then nothing says when the plan ends. */
export function lastClass(plan: Plan): string | undefined {
  const last = plan.days.at(-1)?.day
  return last !== undefined && last >= TODAY && !plan.unread.some((d) => d > last) ? isoOf(last) : undefined
}

export type Check = { is: 'same' | 'changed' } | { is: 'ended'; last: number } | { is: 'unread'; unread: number[] }
/** What a linked plan's text says now, against what was saved. No AI. */
export function checkPlan(text: string, saved: ClassPlan, block: string): Check {
  const plan = cutFor(text, saved.block ?? '', block)
  if (plan && noneAhead(plan, brief(plan, TODAY, PLAN_INPUT))) {
    if (plan.unread.some((d) => d >= TODAY)) return { is: 'unread', unread: plan.unread }
    const last = plan.days.at(-1)?.day
    if (last !== undefined) return { is: 'ended', last }
  }
  return { is: saved.sum === sumOf(text) ? 'same' : 'changed' }
}

/** Writes on the plan `planFor` shows for a course, which may be saved under Micro or Macro. Nothing when its link is no longer the one that was read. */
export function markPlan(state: Snapshot, course: Course, link: string, patch: Partial<ClassPlan>): Partial<Snapshot> {
  const old = planFor(state, course), key = (Object.keys(state.plans ?? {}) as Course[]).find((c) => state.plans![c] === old)
  return key && old!.link === link ? { plans: { ...state.plans, [key]: { ...old!, ...patch } } } : {}
}

const WEEK_MS = 7 * 864e5
/** The courses whose linked plan was last read over 7 days ago. */
export const stalePlans = (state: Snapshot, courses: readonly Course[], now: number) => courses.filter((c) => { const p = planFor(state, c); return !!p?.link && now - p.read > WEEK_MS })
