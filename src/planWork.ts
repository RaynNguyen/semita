import { followWork } from './busy'
import { dayOf, isoOf, LAST_DATE_DAY, TODAY, type Course, type Deadline } from './data'
import { testKind } from './due'
import { goneKey, workKey } from './imports'
import { alike, EXAM, lessonOf, type Brief, type Plan, type PlanItem } from './plans'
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
  const mine = state.deadlines.filter((d) => d.course === course)
  const last = state.plans?.[course]?.work ?? []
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
    return there.length || state.picks?.[goneKey({ ...w, course })] ? [{ ...w, row: there[0] as Deadline | undefined, open: undefined }] : []
  })
  const fresh = items.filter((x) => x.day >= TODAY && x.day <= LAST_DATE_DAY && !state.picks?.[goneKey({ ...x, course })] && !mine.some((d) => named(d, x) || (!stale.has(d) && stands(d) && sameDayTest(d, x))))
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
  const old = state.plans?.[course]
  const kept = { read: now, ...(how.link && { link: how.link }), ...(how.block && { block: how.block }), lessons: old?.lessons ?? [], work: old?.work ?? [], last: isoOf(last) }
  return { plans: { ...state.plans, [course]: kept } }
}

/** What each class does on a day, in the order of the student's courses. */
export const lessonsOn = (state: Snapshot, day: number) => Object.entries(state.plans ?? {}).flatMap(([course, p]) => p!.lessons.filter((l) => l.on === isoOf(day)).map((l) => ({ course: course as Course, title: l.title })))
