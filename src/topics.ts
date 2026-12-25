import type { Card } from 'ts-fsrs'
import type { ConceptQuestion } from './ai/types'
import { planTopics } from './busy'
import { apsOf, channels } from './channels'
import { courseIds, DAYS, GOAL, home, isoOf, LAST_DATE_DAY, ME, NOW, ownName, TODAY, type Course, type Deadline } from './data'
import { drill, drillTopics } from './drills'
import { nextReview } from './engine/learning'
import { reviewSessions } from './engine/planner'
import { ACCOUNT, REAL } from './mode'
import { hasQuestions } from './questions'
import type { Study } from './engine/types'
import { isDone, sameDay, SKILL, toggleDone } from './progress'
import type { Snapshot } from './store'
import data from './topics.json'

export type Video = { id: string; by: string; title: string; min: number; away?: boolean } // away: its owner lets it play only on YouTube
export type Topic = { n: string; name: string; videos: Video[] }
export type Unit = { n: number; name: string; khan: string; review: Video; topics: Topic[] }
/** Units and topics from College Board's course pages, read 2026-12-22. topics.test.ts checks every video against its topic. */
export const maps: Partial<Record<string, Unit[]>> = data

export type Asked = ConceptQuestion & { right?: boolean; at?: Date; bank?: true; open?: true; src?: string; ref?: string } // right, at: the last answer; the rest: a copied question, its source and its place there
export type Saved = { known?: boolean; notes?: string; questions?: Asked[]; card?: Card }
export type Status = 'new' | 'started' | 'known'

/** One name for a topic everywhere: "Chemistry 6.4". */
export const keyOf = (ap: string, n: string) => `${ap} ${n}`
/** What an account with nothing planned should do next. */
export const firstStep = (state: Snapshot) => !courseIds.length ? { href: '#setup', text: 'Add your courses' }
  : classes(state).some((ap) => topicsOf(ap).length) ? { href: '#classes', text: 'Plan a unit' }
  : state.deadlines.some((d) => !d.done) ? { href: '#homework', text: 'Plan your homework' } : { href: '#homework', text: 'Add homework' }
export const apOf = (key: string) => key.slice(0, key.lastIndexOf(' '))
export const topicsOf = (ap: string) => maps[ap]?.flatMap((u) => u.topics) ?? []
export const topicOf = (key: string) => topicsOf(apOf(key)).find((t) => keyOf(apOf(key), t.n) === key)
export const linkTo = (key: string) => `#classes/${encodeURIComponent(apOf(key))}/${key.slice(key.lastIndexOf(' ') + 1)}`

/** The topic behind a skill that Practice drills, so a wrong answer can lead back to its video. */
const skillTopics: Record<string, string> = {
  [SKILL]: '4.1', 'One-variable data': '1.7', 'Collecting data': '1.11', Probability: '2.4', 'Random variables': '2.8',
  Binomial: '2.10', 'Normal distribution': '2.11', 'Sampling distributions': '2.12', 'Linear regression': '5.3',
}
export const topicOfSkill = (skill: string) => Object.hasOwn(skillTopics, skill) ? keyOf('Statistics', skillTopics[skill]) : undefined

const ownAps = (id: Course) => { const ap = ownName[id].replace(/^AP /i, ''); return channels[ap] ? [ap] : /^AP econ(omics)?$/i.test(ownName[id]) ? apsOf.econ! : apsOf[id] ?? [] }
/** A course and the ones inside it: a shared class also covers theirs, whatever it is named. */
const members = (id: Course) => [id, ...(Object.keys(ownName) as Course[]).filter((c) => c !== id && home(c) === id)]
export const apsFor = (id: Course) => [...new Set(members(id).flatMap(ownAps))]
/** The AP classes a course named "AP …" stands for. A plain "Pre-Calculus" is not one. */
export const apClass = (id: Course) => [...new Set(members(id).filter((c) => /^AP\s/i.test(ownName[c])).flatMap(ownAps))]
/** The AP classes on the Classes screen. An account always lists the ones among its courses, then any it added there. Elsewhere: the student's choice, or the ones among their courses. The demo adds economics so all four maps can be seen. */
export const classes = ({ aps }: Snapshot) => (ACCOUNT ? [...new Set([...courseIds.flatMap(apClass), ...aps ?? []])] : aps ?? [...new Set([...courseIds.flatMap(apsFor), ...(REAL ? [] : ['Microeconomics', 'Macroeconomics'])])]).filter((ap) => Object.hasOwn(channels, ap))
/** The course whose color and sessions an AP class uses. */
export const courseFor = (ap: string) => courseIds.find((id) => apsFor(id).includes(ap)) ?? (Object.keys(apsOf) as Course[]).find((id) => apsOf[id]!.includes(ap))

export const statusOf = (saved?: Saved): Status =>
  saved?.known || (saved?.questions?.length && saved.questions.every((q) => q.right)) ? 'known' : saved?.notes?.trim() || saved?.questions?.length ? 'started' : 'new'
export const statusAt = ({ topics }: Snapshot, key: string) => statusOf(topics?.[key])
export const knownIn = (state: Snapshot, keys: readonly string[]) => keys.filter((k) => statusAt(state, k) === 'known').length
export const saveTopic = ({ topics }: Snapshot, key: string, patch: Partial<Saved>) => ({ topics: { ...topics, [key]: { ...topics?.[key], ...patch } } })

/** Where the student is against the topic the class has reached. */
export function pace(state: Snapshot, ap: string) {
  const keys = topicsOf(ap).map((t) => keyOf(ap, t.n))
  const at = keys.indexOf(keyOf(ap, state.markers?.[ap] ?? ''))
  if (at < 0) return null
  return { ahead: Math.max(0, keys.findLastIndex((k) => statusAt(state, k) !== 'new') - at), behind: at + 1 - knownIn(state, keys.slice(0, at + 1)) }
}

/** The topics a test covers: the ones the student chose, or the whole unit when its title says "Unit 6 test". */
function covers(d: Deadline, ap: string) {
  if (d.topics) return d.topics.filter((k) => apOf(k) === ap && topicOf(k)) // a backup can name a topic that is not there
  const unit = /\b(test|exam|quiz)\b/i.test(d.title) && /\bunit (\d)\b/i.exec(d.title)?.[1]
  // "AP Economics" is two classes with their own Unit 6, so the title has to say which.
  const clear = apsFor(d.course).length === 1 ? apsFor(d.course)[0] === ap : d.title.toLowerCase().includes(ap.slice(0, 5).toLowerCase())
  return unit && clear ? maps[ap]?.find((u) => u.n === +unit)?.topics.map((t) => keyOf(ap, t.n)) ?? [] : []
}
export function testsFor(state: Snapshot, ap: string) {
  const goal = { title: GOAL.test, day: state.testDay, course: 'stats' as Course, topics: topicsOf('Statistics').filter((t) => ME || t.n.startsWith('4.')).map((t) => keyOf('Statistics', t.n)) }
  return [...(ACCOUNT ? [] : [goal]), ...state.deadlines.filter((d) => !d.done)].map((d) => ({ title: d.title, day: d.day, topics: covers(d, ap) }))
    .filter((t) => t.topics.length && t.day >= TODAY).sort((a, b) => a.day - b.day)
}
/** A test on a run of topics. Throws when the dates or the order make no sense. */
export function makeTest(ap: string, from: string, to: string, day: number): Deadline {
  const all = topicsOf(ap), a = all.findIndex((t) => t.n === from), b = all.findIndex((t) => t.n === to)
  if (a > b) throw new Error('The first topic comes after the last one.')
  if (!(day > TODAY && day <= LAST_DATE_DAY)) throw new Error(`Choose a date after ${isoOf(TODAY)}.`)
  const unit = maps[ap]!.find((u) => u.topics[0].n === from && u.topics.at(-1)!.n === to)
  return { title: unit ? `Unit ${unit.n} test` : `Test on ${from} to ${to}`, day, course: courseFor(ap)!, topics: all.slice(a, b + 1).map((t) => keyOf(ap, t.n)) }
}

export const sessionTitle = (key: string) => { const t = topicOf(key)!; return `${t.n} ${t.name}` }
/** The first session for a topic that is still to do this week. */
export const plannedFor = (state: Snapshot, key: string) =>
  state.plan.filter((s) => s.topic === key && s.day >= 0 && !isDone(state, s)).sort((a, b) => a.day - b.day || a.start - b.start)[0]

/** Plans topics of one class in order. The ones that do not fit wait for next week. */
export function planKeys(state: Snapshot, ap: string, keys: readonly string[]) {
  const test = testsFor(state, ap).find((t) => t.day > TODAY && t.day < DAYS.length && t.topics.some((k) => keys.includes(k)))
  const { plan, added } = planTopics(state, keys.map((key) => ({ id: crypto.randomUUID(), title: sessionTitle(key), topic: key, course: courseFor(ap)!, day: -1, start: -1, dur: 30, ...(test?.topics.includes(key) && { beforeDay: test.day }) })))
  return { plan, later: [...(state.later ?? []).filter((k) => !keys.includes(k)), ...keys.slice(added)], added }
}
/** Plans the topics that waited, a class at a time, now that a new week has started. */
export function planLater(state: Snapshot): Snapshot {
  const waiting = (state.later ?? []).filter((k) => topicOf(k) && courseFor(apOf(k)) && statusAt(state, k) !== 'known' && !plannedFor(state, k))
  return [...new Set(waiting.map(apOf))].reduce((s, ap) => {
    const { plan, later } = planKeys(s, ap, waiting.filter((k) => apOf(k) === ap))
    return { ...s, plan, later }
  }, { ...state, later: waiting })
}

/** Reviews due by Sunday for topics the student answered questions on. Named by topic, not skill, so Practice does not claim them. */
export function topicReviews(state: Snapshot, plan: readonly Study[], topics: Snapshot['topics'] = {}): Study[] {
  const due = Object.entries(topics).filter(([key, t]) => t.card && topicOf(key) && !plan.some((s) => s.topic === key && s.day >= 0 && !isDone(state, s)))
    .map(([key, t]) => ({ skill: key, course: courseFor(apOf(key))!, mastery: statusOf(t) === 'known' ? 1 : 0, card: t.card! }))
  return reviewSessions(due, NOW, [...plan, ...state.events ?? []], { blocked: state.blocked }).plan
    .map(({ skill, day, start, dur, course }) => ({ id: `review-${skill}-${NOW.getTime()}`, title: `Review · ${sessionTitle(skill!)}`, topic: skill, course, day, start, dur }))
}

/** What one checked answer changes. */
export function answerTopic(state: Snapshot, key: string, index: number, right: boolean): Partial<Snapshot> {
  const saved = state.topics![key]
  return settle(state, key, { ...saved, questions: saved.questions!.map((q, i) => (i === index ? { ...q, right, at: NOW } : q)), ...(!right && { known: false }) })
}
/** Draws new numbers. Questions made from the student's own notes stay. */
export const newNumbers = (state: Snapshot, key: string) =>
  saveTopic(state, key, { questions: [...(drillTopics.includes(key) ? drill(key) : []), ...(state.topics?.[key]?.questions ?? []).filter((q) => q.by !== 'code')] })
/** The topics of a class that have questions: worked out by code, copied from open sources, or saved from notes. */
export const askable = (state: Snapshot, ap: string) =>
  topicsOf(ap).filter((t) => hasQuestions(keyOf(ap, t.n)) || state.topics?.[keyOf(ap, t.n)]?.questions?.length)
export const discardQuestion = (state: Snapshot, key: string, index: number) =>
  settle(state, key, { ...state.topics![key], questions: state.topics![key].questions!.filter((_q, i) => i !== index) })

/** When every question was answered today, that sets the topic's next review and finishes its session. */
function settle(state: Snapshot, key: string, next: Saved): Partial<Snapshot> {
  const questions = next.questions!
  const finished = questions.length > 0 && questions.every((q) => q.at && sameDay(q.at, NOW)) && !(next.card?.last_review && sameDay(next.card.last_review, NOW))
  if (!finished) return saveTopic(state, key, next)
  const topic = { ...next, card: nextReview({ correct: questions.every((q) => q.right), sure: true }, NOW, next.card) }
  const session = plannedFor(state, key)
  const history = session ? toggleDone(state, session) : state.history
  return { ...saveTopic(state, key, topic), history, plan: [...state.plan, ...topicReviews({ ...state, history }, state.plan, { [key]: topic })] }
}

/** Marks topics known and frees the time planned for them. Reviews stay: they are for what is known. */
export function markKnown(state: Snapshot, keys: readonly string[]) {
  const plan = state.plan.filter((s) => !(s.topic && keys.includes(s.topic) && !s.title.startsWith('Review') && !isDone(state, s)))
  return { topics: { ...state.topics, ...Object.fromEntries(keys.map((k) => [k, { ...state.topics?.[k], known: true }])) }, plan }
}

/** Takes "known" back. A topic known from its answers also has to be answered again. */
export const markUnknown = (state: Snapshot, keys: readonly string[]) => ({ topics: { ...state.topics, ...Object.fromEntries(keys.map((k) => {
  const saved = { ...state.topics?.[k], known: false }
  return [k, statusOf(saved) === 'known' ? { ...saved, questions: saved.questions!.map(({ right: _r, at: _a, ...q }) => q) } : saved]
})) } })

/** Adds a page of notes below what the topic has. `before` is what this page said when it was last saved there: when it only grew, the second save replaces the first. */
export function addToTopic(state: Snapshot, key: string, text: string, questions: readonly Asked[], before?: string) {
  const old = state.topics?.[key], notes = old?.notes?.trimEnd() ?? '', asked = old?.questions ?? []
  const last = before && text.trim().startsWith(before) ? before : text.trim()
  const rest = last && notes.endsWith(last) ? notes.slice(0, -last.length).trimEnd() : notes
  return saveTopic(state, key, { notes: [rest, text.trim()].filter(Boolean).join('\n\n'), questions: [...asked, ...questions.filter((q) => !asked.some((x) => x.prompt === q.prompt))] })
}
