import { useSyncExternalStore } from 'react'
import { dayOf, deadlines, demoWeek, given, isoOf, LAST_DATE_DAY, mastery, ME, setCourses, setHours } from './data'
import { ACCOUNT, REAL } from './mode'
import { rollWeek, starterWeek } from './mine'
import { catchUp } from './busy'
import { demoTopics } from './demoTopics'
import { deleteAll, importAll, key, load, save, type Snapshot } from './store'

const demo = (): Snapshot => ACCOUNT ? {
  plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, courses: [], aps: [],
  testDay: LAST_DATE_DAY, ready: false, startPlan: false, explain: 'text', weekStart: isoOf(0),
} : ME ? {
  plan: starterWeek(ME.skills), answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {},
  testDay: dayOf(ME.exam), ready: false, startPlan: false, explain: 'text', weekStart: isoOf(0),
} : {
  plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines,
  mastery: Object.fromEntries(mastery.map(([skill, percent]) => [skill, percent / 100])),
  testDay: 7, ready: false, startPlan: false, explain: 'diagram', ...demoTopics,
}

let error: string | null = null
let state = demo()
const listeners = new Set<() => void>()
/** The planner reads courses and study hours from data.ts, so they follow every change of the save. */
const apply = () => { setCourses(state.courses); setHours(state) }
const emit = () => { apply(); listeners.forEach((f) => f()) }
const attempt = (f: () => void) => { try { f(); error = null } catch (e) { error = e instanceof Error ? e.message : String(e) } }
/** Moves a save from an earlier week on to this one. An account does it after reading the newest save, or each device would roll its own copy. */
export function roll(newest = true) {
  let caught = false
  attempt(() => {
    const weeks = REAL && state.weekStart ? Math.round(-dayOf(state.weekStart) / 7) : 0
    apply() // the roll plans with the saved hours
    if (weeks > 0) { state = { ...rollWeek(state, weeks), weekStart: isoOf(0) }; save(state) }
  })
  // Missed work moves before the page shows. A failure leaves the week as it was.
  // An old copy is never rearranged: `newest` is false when an account could not read the newest save.
  if (REAL && newest) try {
    const patch = catchUp(state)
    if (patch) {
      const next = { ...state, ...patch }
      save(next) // first, so a failed save changes nothing
      state = next
      caught = true
    }
  } catch (e) { error = e instanceof Error ? e.message : String(e) }
  emit()
  return caught
}
attempt(() => {
  const saved = load()
  state = saved ?? state
  if (ME && !saved) save(state) // or a reload would plan the first week again and hide what was missed
})
if (!ACCOUNT) roll()
apply()
// Another window saved: take its version, so this one cannot write old data over it.
globalThis.addEventListener?.('storage', (e) => { if (e.key === key || e.key === null) { attempt(() => { state = load() ?? demo() }); emit() } })

/** Calls back after every change, whoever made it. */
export const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f) }
/** The student's saved week. Every screen reads this; none keeps its own copy. */
export const useStudy = () => useSyncExternalStore(subscribe, () => state)
/** The week as it is now, for code that waited on the network. */
export const getState = () => state
/** Set when a save could not be read or written. Show it; the stored data is left untouched. */
export const useStorageError = () => useSyncExternalStore(subscribe, () => error)
/** Merge a change, save it on this device and redraw. */
export function update(patch: Partial<Snapshot>) { state = { ...state, ...patch }; attempt(() => save(state)); emit() }
/** Replace everything with an exported file, here too, so an update still on its way cannot save the old week over it. Throws if the file is not valid. */
export function restore(raw: string) {
  importAll(raw); state = load() ?? demo()
  // A demo backup has no date. Without one the week would never move on to the next.
  if (REAL && !state.weekStart) update({ weekStart: isoOf(0) })
  // Older backups have no course list, which an account would show as no courses.
  if (!ACCOUNT || state.courses) return emit()
  const used = new Set([...state.plan, ...state.deadlines].map((x) => x.course as string).concat(Object.keys(state.grades ?? {})))
  update({ courses: (Object.keys(given) as (keyof typeof given)[]).filter((id) => used.has(id)).map((id) => ({ id, name: given[id] })) })
}
/** Delete everything saved and go back to the first week. */
export function reset() { attempt(deleteAll); state = demo(); emit() }
