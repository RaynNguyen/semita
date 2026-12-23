import { followWork } from './busy'
import { dayOf, isoOf, LAST_DATE_DAY, TODAY, type Course, type Deadline } from './data'
import { testKind } from './due'
import { goneKey, workKey } from './imports'
import { alike, lessonOf, type Brief, type Plan, type PlanItem } from './plans'
import type { Snapshot } from './store'

/** A class's daily plan as the week keeps it. The teacher's text is not kept. Dates are written out, because day numbers move every Monday. */
export type ClassPlan = { read: number; link?: string; block?: string; lessons: { on: string; title: string }[]; work: { on: string; title: string }[] }
/** `was`: the plan had this on another day before. */
export type Found = PlanItem & { was?: Deadline }

/** What the plan holds that the week does not: work from today on, not there under another name, and not turned down before. */
export function newWork(state: Snapshot, course: Course, items: readonly PlanItem[]): Found[] {
  const mine = state.deadlines.filter((d) => d.course === course), before = state.plans?.[course]?.work ?? []
  const has = (d: Deadline, x: PlanItem) => d.day === x.day && (alike(d.title, x.title) || (x.kind === 'test' && !!testKind(d)))
  return items.filter((x) => x.day >= TODAY && x.day <= LAST_DATE_DAY && !mine.some((d) => has(d, x)) && !state.picks?.[goneKey({ ...x, course })]).map((x) => {
    // Work this plan had on a day it no longer has: the teacher moved it.
    const was = before.filter((w) => alike(w.title, x.title) && !items.some((y) => y.day === dayOf(w.on) && alike(y.title, w.title)))
      .map((w) => mine.find((d) => !d.done && d.day === dayOf(w.on) && alike(d.title, w.title))).find(Boolean)
    return was ? { ...x, was } : x
  })
}

/** What the student agreed to. Work they unticked is remembered, so the next read does not offer it again. */
export function addPlan(state: Snapshot, course: Course, plan: Plan, { days }: Brief, items: readonly PlanItem[], yes: readonly Found[], refused: readonly Found[], how: Pick<ClassPlan, 'link' | 'block'>, now: number): Partial<Snapshot> {
  const moved = yes.flatMap((x) => (x.was ? [{ old: x.was, day: x.day }] : []))
  const added = yes.filter((x) => !x.was).map((x): Deadline => ({ day: x.day, title: x.title, course, ...(x.kind === 'test' && { test: true as const }) }))
  const known = new Set<string>(), deadlines = [
    ...state.deadlines.map((d) => { const to = moved.find((m) => m.old === d); return to ? { ...d, day: to.day, ...(d.src && { edited: true }) } : d }), ...added,
  ].filter((d) => { const k = workKey(d); return !added.includes(d) || (!known.has(k) && !!known.add(k)) })
  const next = followWork(state, moved.map((m) => ({ old: m.old, day: m.day > TODAY ? m.day : undefined })))
  return {
    deadlines, ...(next && { plan: next }),
    ...(refused.length && { picks: { ...state.picks, ...Object.fromEntries(refused.map((x) => [goneKey({ ...x, course }), 'skip' as const])) } }),
    plans: { ...state.plans, [course]: {
      read: now, ...(how.link && { link: how.link }), ...(how.block && { block: how.block }),
      lessons: days.flatMap((d) => { const title = lessonOf(plan, d.day); return title ? [{ on: isoOf(d.day), title }] : [] }),
      work: items.map((x) => ({ on: isoOf(x.day), title: x.title })),
    } },
  }
}

/** What each class does on a day, in the order of the student's courses. */
export const lessonsOn = (state: Snapshot, day: number) => Object.entries(state.plans ?? {}).flatMap(([course, p]) => p!.lessons.filter((l) => l.on === isoOf(day)).map((l) => ({ course: course as Course, title: l.title })))
