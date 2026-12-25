import { useSyncExternalStore } from 'react'
import type { Assignment } from './connect/imports'
import { addCourse, courseName, courseNamed, courseIds, dayOf, half, home, LAST_DATE_DAY, subjectOf, takenCourses, TODAY, type Course, type Taken } from './data'
import { followWork } from './busy'
import { pull } from './cloud'
import { ask } from './extension'
import { wasRemoved, workKey } from './imports'
import type { Snapshot } from './store'
import { getState, update } from './state'
import { picked, syncSchoology } from './sync'

// What the browser extension read from Schoology and PowerSchool. The extension writes nothing online: this page checks what it gives and saves it with the week.
export const sites = ['schoology', 'powerschool'] as const
export type Site = (typeof sites)[number]
export const siteName: Record<Site, string> = { schoology: 'Schoology', powerschool: 'PowerSchool' }

/** A list, because the database does not keep the order of an object's fields, and the last term is the current grade. */
export type Term = { term: string; grade: string }
export type SchoolCourse = { name: string; from: Site; grade?: string; teacher?: string; email?: string; room?: string; period?: string; terms?: Term[]; absences?: string; tardies?: string }
/** `on` is the due date. The save reads any field called `due` as a moment in time, so it cannot have that name. */
export type Work = { id: string; title: string; course: string; on?: string; time?: string; score?: string; group?: string; link?: string; type?: string; flags?: string[] }
export type Past = { course: string; grade: string; date?: string; level?: string; credit?: string }
/** Kept in the save. Everything here can be read again, so an older copy of Semita that drops it loses nothing for good. */
export type School = { who: Partial<Record<Site, string>>; at: Partial<Record<Site, number>>; from: Partial<Record<Site, string>>; courses: SchoolCourse[]; work: Work[]; history: Past[] }
export type Read = School & { state: Partial<Record<Site, 'ok' | 'signedOut' | 'error'>>; missed: string[]; name: Partial<Record<Site, string>> } // the name is for "Is this you?" and is never saved

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(record).slice(0, max) : [])
/** School pages are written by others: only short plain text gets in, and nothing that is not there is stored. */
const str = (v: unknown, max = 160) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, max).replace(/\p{Cs}/gu, '') : '')
const some = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined)) as T
const address = (v: unknown) => { try { const u = new URL(str(v, 300)); return u.protocol === 'https:' ? u.origin : '' } catch { return '' } }
// A link that is too long is dropped: a cut one opens the wrong page.
const join = (path: unknown, base: string) => { try { const u = new URL(str(path, 200), base || undefined); return path && str(path, 201).length <= 200 && u.protocol === 'https:' ? u.href : '' } catch { return '' } }

/** Checks a message from the extension. Null when it is not one. */
export function readMessage(message: unknown): Read | null {
  if (!record(message) || message.version !== 1) return null
  const out: Read = { who: {}, at: {}, from: {}, state: {}, courses: [], work: [], history: [], missed: [], name: {} }
  for (const site of sites) {
    const d = message[site]
    if (!record(d)) continue
    const from = address(d.site), who = str(d.who, 32)
    out.state[site] = d.state === 'signedOut' ? 'signedOut' : d.state === 'ok' ? 'ok' : 'error'
    out.from[site] = from
    if (!who || typeof d.at !== 'number' || !Number.isFinite(d.at)) continue // never read to the end
    out.who[site] = who; out.at[site] = d.at + 0 /* -0 is saved as 0 */; out.name[site] = str(d.name, 80)
    out.missed.push(...(Array.isArray(d.missed) ? d.missed.slice(0, 20).map((m) => str(m, 80)).filter(Boolean) : []))
    for (const c of list(d.courses, 40)) {
      const name = str(c.name, 60)
      const terms = list(c.terms, 12).map((t) => ({ term: str(t.term, 12), grade: str(t.grade, 16) })).filter((t) => t.term && t.grade)
      if (name) out.courses.push(some<SchoolCourse>({ name, from: site, grade: str(c.grade, 24), teacher: str(c.teacher, 80), email: /^[^\s@<>"]+@[^\s@<>"]+$/.test(str(c.email, 120)) ? str(c.email, 120) : '', room: str(c.room, 24), period: str(c.period, 16), absences: str(c.absences, 6), tardies: str(c.tardies, 6), ...(terms.length && { terms }) }))
    }
    const materials = record(d.materials) ? Object.values(d.materials).slice(0, 40).flatMap((m) => (record(m) ? list(m.items, 200) : [])) : []
    const seen = new Map<string, Work>()
    for (const w of [...list(d.work, 3000), ...materials]) {
      const id = str(w.id, 24), title = str(w.title), course = str(w.course, 60), due = str(w.due, 10), time = str(w.time, 5)
      if (!/^[spm]\d+$/.test(id) || !title || !course) continue
      const item = some<Work>({
        id, title, course, score: str(w.score, 24), group: str(w.group, 60), type: str(w.type, 20), link: join(w.link, from),
        ...(/^\d{4}-\d\d-\d\d$/.test(due) && !Number.isNaN(Date.parse(due)) && new Date(due).toISOString().startsWith(due) && { on: due }), ...(/^\d\d:\d\d$/.test(time) && { time }),
        ...(Array.isArray(w.flags) && w.flags.length && { flags: w.flags.slice(0, 6).map((f) => str(f, 12)) }),
      })
      // The same item is in the grades and in the materials, and either can be the one with the date.
      seen.set(id, { ...item, ...seen.get(id) })
    }
    // shortcut: the save holds 1 MB, so the oldest work goes first, move it to its own table when a student reaches this.
    out.work.push(...[...seen.values()].sort((a, b) => (b.on ?? '').localeCompare(a.on ?? '')).slice(0, 900))
    for (const h of list(d.history, 120)) {
      const course = str(h.course, 60), grade = str(h.grade, 16)
      if (course && grade) out.history.push(some<Past>({ course, grade, date: str(h.date, 12), level: str(h.level, 4), credit: str(h.credit, 8) }))
    }
  }
  return out
}

export type Choice = Course | 'skip' | 'new'
const chosen = (state: Snapshot, name: string): Course | 'skip' | null => picked(state, name) ?? courseNamed(name)
/** Where a grade is kept: with Micro or Macro itself while they are one class, so both are still there after separating. */
const gradeUnder = (state: Snapshot, name: string): Course | 'skip' | null => {
  const id = chosen(state, name), inside = takenCourses(state.courses).filter((c) => !c.off && c.inside === id && id && home(c.id) === id)
  return (inside.find((c) => c.id === state.picks?.[name]) ?? inside.find((c) => half(name) && half(c.name) === half(name)))?.id ?? id
}
/** "Ceramics: Section 2" in Schoology and "Ceramics" in PowerSchool are one course. */
export const plainName = (name: string) => name.split(/\s*:\s/)[0] || name
export type Unplaced = { name: string; names: string[]; suggest: Choice }
/** Courses the student has to place, once each. Clubs and advisory have no grade and no work, so they start as left out. */
export function unplaced(state: Snapshot, read: Read): Unplaced[] {
  const groups = new Map<string, string[]>()
  for (const n of new Set(read.courses.map((c) => c.name))) if (!chosen(state, n)) { const key = plainName(n).toLowerCase(); groups.set(key, [...groups.get(key) ?? [], n]) }
  return [...groups.values()].map((names): Unplaced => ({
    name: plainName(names[0]), names,
    suggest: read.courses.some((c) => names.includes(c.name) && (c.grade || c.terms)) || read.work.some((w) => names.includes(w.course) && w.on) ? 'new' : 'skip',
  })).filter((w) => !state.school || w.suggest === 'new') // after the first time, a club with nothing in it is not worth a question
}
const differs = (state: Snapshot, read: Read, s: Site) => !!(state.school?.who[s] && read.who[s] && state.school.who[s] !== read.who[s])
/** Another student's school login on this computer, even on a page that has since signed out. Nothing of theirs may reach this week. */
export const stranger = (state: Snapshot, read: Read) => sites.find((s) => differs(state, read, s))
/** The one to warn about: a signed-out or unread page keeps an old sign-in, so only one that was just read. */
export const otherSignIn = (state: Snapshot, read: Read) => sites.find((s) => read.state[s] === 'ok' && differs(state, read, s))

/** Still to hand in. Schoology writes this where the score goes. */
const owed = (w: Work) => !!w.flags?.some((f) => f === 'missing' || f === 'incomplete') || /missing|incomplete|pending|\bnot\b/i.test(w.score ?? '')
const finished = (w: Work) => !!w.score || !!w.flags?.some((f) => f === 'exempt' || f === 'collected')
const latest = (c: SchoolCourse) => { const t = c.terms?.filter((t) => /^([A-F]\b|[A-F][+-]|\d)/.test(t.grade)).at(-1); return t && `${t.grade} (${t.term})` }

/** How many due dates agreeing would add: this week or later, not handed in, not in a course left out, and not already here. */
export function toAdd(state: Snapshot, read: Read, choices: Record<string, Choice>) {
  // The two sites can write one course in different capitals.
  const placed = new Map(Object.entries(choices).map(([name, c]) => [name.toLowerCase(), c]))
  const goes = (w: Work) => placed.get(plainName(w.course).toLowerCase()) ?? chosen(state, w.course) ?? 'skip'
  const here = (w: Work) => { const course = goes(w), found = { course: course as Course, day: dayOf(w.on!), title: w.title }; return course !== 'new' && (wasRemoved(state.picks, found) || state.deadlines.some((d) => d.src === w.id || workKey({ ...d, course: home(d.course) }) === workKey(found))) }
  const key = (w: Work) => workKey({ course: (goes(w) === 'new' ? plainName(w.course).toLowerCase() : goes(w)) as Course, day: dayOf(w.on!), title: w.title })
  const dated = read.work.filter((w) => w.on && dayOf(w.on) >= 0 && dayOf(w.on) <= LAST_DATE_DAY && goes(w) !== 'skip')
  const open = new Set(dated.filter(owed).map(key)), over = new Set(dated.filter(finished).map(key))
  const known = new Set(dated.filter(here).map(key))
  return new Set(dated.map(key).filter((k) => (open.has(k) || !over.has(k)) && !known.has(k))).size
}

/** The courses to add for the student's choices. Throws when the list is full. */
export function place(state: Snapshot, waiting: readonly Unplaced[], choices: Record<string, Choice>): { courses: Taken[]; picks: NonNullable<Snapshot['picks']> } {
  let courses = takenCourses(state.courses)
  const picks = { ...state.picks }
  for (const { name, names, suggest } of waiting) {
    let choice = choices[name] ?? suggest
    if (choice === 'new') {
      const had = new Set(courses.filter((c) => !c.off).map((c) => c.id))
      courses = addCourse(courses, name)
      choice = courses.find((c) => !had.has(c.id) && !c.off)!.id
    }
    // Left out only because it was empty: ask when it has grades or work.
    if (choice !== 'skip' || suggest !== 'skip') for (const n of names) picks[n] = choice
  }
  return { courses, picks }
}

/** What a read changes in the week. The student's own ticks, edits and removed work stay. */
export function merge(state: Snapshot, read: Read): Partial<Snapshot> {
  // A site that gave nothing this time keeps what it gave before.
  const old = state.school, fresh = (site: Site) => read.at[site] !== undefined
  const keep = <T,>(a: readonly T[] | undefined, b: readonly T[], of: (x: T) => Site) => [...(a ?? []).filter((x) => !fresh(of(x))), ...b]
  // The same work is often in both. Schoology comes first and has the link, but a score often shows only in PowerSchool.
  const sameKey = (w: Work) => { const course = chosen(state, w.course); return w.on && course && course !== 'skip' ? workKey({ course, day: dayOf(w.on), title: w.title }) : w.id }
  // Schoology moved or renamed work that PowerSchool, not opened this time, still has as it was: its copy follows, or the work would be there twice.
  const now = new Map(read.work.map((w) => [w.id, w]))
  const twins = new Map((old?.work ?? []).filter((w) => w.id[0] !== 'p' && w.on && now.get(w.id)?.on).map((w) => [sameKey(w), now.get(w.id)!]))
  const follow = (w: Work): Work => { const twin = w.id[0] === 'p' && twins.get(sameKey(w)); return twin ? { ...w, on: twin.on, title: twin.title } : w }
  const school: School = {
    who: { ...old?.who, ...read.who }, at: { ...old?.at, ...read.at }, from: { ...old?.from, ...read.from },
    courses: keep(old?.courses, read.courses, (c) => c.from),
    work: keep(old?.work.map(follow), read.work, (w) => (w.id[0] === 'p' ? 'powerschool' : 'schoology')),
    history: read.history.length ? read.history : old?.history ?? [],
  }
  const open = new Set(school.work.filter(owed).map(sameKey))
  const over = new Set(school.work.filter(finished).map(sameKey).filter((k) => !open.has(k)))
  const held = new Set(state.deadlines.map((d) => d.src)), taken = new Set<string>()
  // An item already in the week keeps its place, whichever site was read last. Then Schoology comes first: it has the link.
  const rank = (w: Work) => (held.has(w.id) ? 0 : w.id[0] === 'p' ? 2 : 1)
  const items = [...school.work].sort((a, b) => rank(a) - rank(b)).flatMap((w): Assignment[] => {
    const same = sameKey(w)
    if (!w.on || taken.has(same) || (over.has(same) && !held.has(w.id))) return []
    taken.add(same)
    return [{ uid: w.id, title: w.title, course: w.course, dueDate: w.on, dueTime: w.time ?? null, timeZone: null, dueAt: null, sources: [w.id[0] === 'p' ? 'PowerSchool' : 'Schoology'] }]
  })
  const done = new Set(school.work.filter((w) => over.has(sameKey(w))).map((w) => w.id))
  const grades: Snapshot['grades'] = { ...state.grades }
  const graded = (courses: readonly SchoolCourse[] = []) => courses.flatMap((c) => { const id = gradeUnder(state, c.name), last = latest(c); return id && id !== 'skip' && last && courseIds.includes(home(id)) ? [[id, last] as const] : [] })
  for (const [id, last] of graded(old?.courses)) if (grades[id] === last) delete grades[id] // a dropped course does not keep its grade
  for (const [id, last] of graded(school.courses)) grades[id] = last
  const deadlines = syncSchoology(state, items).map((d) => (d.src && done.has(d.src) ? { ...d, done: true } : d))
  // Like planTime: work due today or overdue keeps no limit.
  const plan = followWork(state, state.deadlines.flatMap((old) => { const now = old.src && deadlines.find((d) => d.src === old.src); return now && now.day !== old.day ? [{ old, day: now.day > TODAY ? now.day : undefined }] : [] }))
  return { school, grades, deadlines, ...(plan && { plan }) }
}

/** What the school says about one of the student's courses. */
export function about(state: Snapshot, id: Course) {
  const school = state.school, mine = (name: string) => chosen(state, name) === id
  if (!school) return null
  const courses = school.courses.filter((c) => mine(c.name)), all = new Map<string, Work>()
  // The same work in both: Schoology has the link, PowerSchool the score.
  for (const w of school.work) if (mine(w.course)) {
    const key = w.on ? workKey({ course: id, day: dayOf(w.on), title: w.title }) : w.id, old = all.get(key)
    all.set(key, old ? { ...w, ...old, score: old.score ?? w.score, flags: old.flags ?? w.flags } : w)
  }
  const work = [...all.values()]
  if (!courses.length && !work.length) return null
  return { power: courses.find((c) => c.from === 'powerschool'), schoology: courses.find((c) => c.from === 'schoology'), graded: work.filter((w) => w.on || w.score).sort((a, b) => (b.on ?? '').localeCompare(a.on ?? '')), materials: work.filter((w) => !w.on && !w.score && w.link) }
}

/** The block PowerSchool gives a course: "D" from "D(A)", "3" from "3(M-F)". Empty when it lists none, or more than one. */
export function blockOf(state: Snapshot, id: Course): string {
  const rows = (state.school?.courses ?? []).filter((c) => c.from === 'powerschool').map((c) => ({ name: c.name, owner: chosen(state, c.name), block: (c.period?.length ?? 0) < 16 && /^([A-Z]|\d{1,2})(?:\([^)]*\))?$/i.exec(c.period ?? '')?.[1].toUpperCase() || (c.period ? '?' : '') })) // 16 characters is where the reader cuts, so that one may be two
  let mine = rows.filter((c) => c.owner === id)
  // A school can list one AP Economics for a student who keeps Macroeconomics apart. Other subjects share a word, not a class: Pre-Calculus is not Calculus.
  if (!mine.length && subjectOf(courseName[id]) === 'econ') mine = rows.filter((c) => c.owner !== 'skip' && (!c.owner || subjectOf(courseName[c.owner]) === 'econ') && subjectOf(c.name) === 'econ' && !/macro|micro/i.test(c.name))
  const found = new Set(mine.map((c) => c.block).filter(Boolean)), [block] = found
  return found.size === 1 && block !== '?' ? block : ''
}

// The extension, as this tab last heard from it.
type Port = { read: Read | null; busy: boolean; error: string }
let port: Port = { read: null, busy: false, error: '' }
const listeners = new Set<() => void>()
const set = (next: Partial<Port>) => { port = { ...port, ...next }; listeners.forEach((f) => f()) }
export const useSchool = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => port)

/** Only the sites that pass. */
function part(read: Read, pass: (site: Site) => boolean): Read {
  const only = <T,>(o: Partial<Record<Site, T>>) => Object.fromEntries(Object.entries(o).filter(([s]) => pass(s as Site))) as Partial<Record<Site, T>>
  return { ...read, who: only(read.who), at: only(read.at), from: only(read.from), courses: read.courses.filter((c) => pass(c.from)), work: read.work.filter((w) => pass(w.id[0] === 'p' ? 'powerschool' : 'schoology')), history: pass('powerschool') ? read.history : [] }
}
/** Sites that were read but that this student has not agreed to yet. */
export const unasked = (state: Snapshot, read: Read) => sites.filter((s) => read.at[s] !== undefined && !state.school?.who[s])
/** Takes only what is newer than the save: another computer may have read later than this one. */
export const newer = (state: Snapshot, read: Read) => part(read, (s) => !!state.school?.who[s] && (read.at[s] ?? 0) > (state.school.at[s] ?? 0))

/** Asks the extension what it has. A student who agreed once gets later reads by themselves. */
export async function check() {
  const read = readMessage(await ask('get'))
  set({ read, error: '' })
  const state = getState()
  if (!read || !state.school || stranger(state, read)) return
  addNewer(state, read)
}
const addNewer = (state: Snapshot, read: Read) => {
  const next = newer(state, read)
  if (Object.keys(next.at).length) update(merge(state, next))
}
/** "This is me": the sign-in just read there is the student's own. Only that button calls this. */
export function adopt(site: Site) {
  const { read } = port, school = getState().school
  if (!school || !read?.who[site] || read.state[site] !== 'ok') return
  update({ school: { ...school, who: { ...school.who, [site]: read.who[site] } } })
  if (!stranger(getState(), read)) addNewer(getState(), read)
}
/** The student agreed: place the new courses, then add what was read. */
export function accept(choices: Record<string, Choice>) {
  const { read } = port
  if (!read || stranger(getState(), read)) return
  try {
    const waiting = unplaced(getState(), read)
    if (waiting.length) update(place(getState(), waiting, choices))
    const state = getState()
    update(merge(state, part(read, (s) => (read.at[s] ?? 0) >= (state.school?.at[s] ?? 0))))
    set({ error: '' })
  } catch (e) { set({ error: e instanceof Error ? e.message : String(e) }) }
}
/** Takes the school's own records away, here and in the extension. Due dates and courses already in the week are the student's, and stay. */
export async function disconnectSchool() {
  set({ busy: true })
  await ask('forget')
  update({ school: undefined, grades: undefined })
  set({ busy: false, read: readMessage(await ask('get')) })
}
/** Called once the saved week is here, so an old copy is never changed and sent. */
export function startSchool() {
  void check()
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void pull().catch(() => {}).then(check) })
}
