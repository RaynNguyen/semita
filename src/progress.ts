import type { Card } from 'ts-fsrs'
import { DAYS, ME, NOW, TODAY } from './data'
import { ACCOUNT, REAL } from './mode'
import { catchUpScore, nextReview, updateMastery } from './engine/learning'
import { reviewSessions } from './engine/planner'
import type { Answer, History, Study } from './engine/types'
import type { Snapshot } from './store'

export const TOTAL = 8 // questions in a practice session
export const SKILL = 'SE' // what the demo drills; answers and cards are saved under the plan's name
/** The plan says "SE"; state.mastery and the screens say "Standard error". */
export const skillName = (skill: string) => skill === SKILL ? 'Standard error' : skill

const finishes = (h: History, s: Study) => h.done && (h.id === undefined ? h.day === s.day && h.start === s.start : h.id === s.id)
export const isDone = ({ history }: Snapshot, s: Study) => history.some((h) => finishes(h, s))
/** Marks a session finished, or takes that back. */
export const toggleDone = (state: Snapshot, s: Study) =>
  isDone(state, s) ? state.history.filter((h) => !finishes(h, s)) : [...state.history, { id: s.id, day: s.day, start: s.start, done: true }]
const dayKey = (at: Date) => Math.floor(at.getTime() / 86400000)
export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b)
/** A session is a skill's answers on one day, so each skill has at most one session a day. */
export const sessionAnswers = ({ answers }: Pick<Snapshot, 'answers'>, skill = SKILL) =>
  answers.filter((a) => a.skill === skill && a.at && sameDay(a.at, NOW))
/** Questions in one session; a topic with few of its own has a shorter one. */
export const totalFor = (skill: string) => ME ? Math.min(TOTAL, ME.items.filter((i) => i.skill === skill).length) : TOTAL
/** What Practice opens: the next unfinished topic in the plan that was not already done today. An account has none: its questions belong to topics. */
export const practiceSkill = (state: Snapshot) => ACCOUNT ? undefined : !REAL ? SKILL : [...state.plan].sort((a, b) => a.day - b.day || a.start - b.start)
  .find((s) => s.day >= 0 && s.skill && !isDone(state, s) && sessionAnswers(state, s.skill).length < totalFor(s.skill))?.skill

/** Rebuilt from the answers, one rating per session by its worst answer, so 8 questions never count as 8 reviews. */
// shortcut: a saved card with no answers behind it is replaced; start from it if cards are ever imported.
function reviewCard(answers: Snapshot['answers'], skill: string) {
  const sessions = new Map<number, Snapshot['answers']>()
  for (const a of answers) if (a.skill === skill && a.at) sessions.set(dayKey(a.at), [...sessions.get(dayKey(a.at)) ?? [], a])
  let card: Card | undefined
  for (const all of sessions.values())
    card = nextReview({ correct: all.every((a) => a.correct), sure: all.every((a) => a.sure) }, all[0].at!, card)
  return card!
}

/** What one checked answer changes. The last answer also marks the review done, wherever a squeeze put it, and plans the next one. */
export function recordAnswer(state: Snapshot, answer: Answer & { q?: string }, skill = SKILL) {
  const answers = [...state.answers, { ...answer, skill, at: NOW }]
  const card = reviewCard(answers, skill)
  const mastery = updateMastery(answer, state.mastery[skillName(skill)])
  const review = state.plan.filter((s) => s.skill === skill && s.day >= 0 && !isDone(state, s)).sort((a, b) => a.day - b.day)[0]
  const finished = sessionAnswers({ answers }, skill).length === totalFor(skill) && review
  const next = finished ? reviewSessions([{ skill, course: 'stats', mastery, card }], NOW, [...state.plan, ...state.events ?? []], { examDay: state.testDay, blocked: state.blocked, ...(ME && { minSessionMin: 20 }) }).plan : []
  return {
    answers,
    mastery: { ...state.mastery, [skillName(skill)]: mastery },
    cards: { ...state.cards, [skill]: card },
    history: finished ? toggleDone(state, review) : state.history,
    plan: finished ? [...state.plan, ...next.map((s) => (state.plan.some((x) => x.id === s.id) ? { ...s, id: `${s.id}-${NOW.getTime()}` } : s))] : state.plan,
  }
}

/** The next test the student added, for an account's countdown. */
export const nextTest = ({ deadlines }: Pick<Snapshot, 'deadlines'>) => deadlines
  .filter((d) => !d.done && d.day >= TODAY && (d.topics || d.test || /\b(tests?|exams?|midterms?|finals)\b/i.test(d.title))).sort((a, b) => a.day - b.day)[0]

// Fictional numbers for the demo student. gradeWeight is a percent of the course grade.
const DEMO_LATE_WORK = [
  { id: 'lab', name: 'Lab 3', due: 3, gradeWeight: 10, dependentTopics: 1 },
  { id: 'hw', name: 'Unit 5 HW', due: -3, gradeWeight: 1, dependentTopics: 2 },
]

/** Late work still in the plan, most important first. */
export function catchUpOrder(state: Snapshot) {
  return DEMO_LATE_WORK.flatMap((late) => {
    const session = state.plan.find((s) => s.id === late.id)
    if (!session || isDone(state, session)) return []
    const due = state.deadlines.find((d) => d.course === session.course && d.title.includes(late.name))?.day ?? late.due
    const n = late.dependentTopics
    return { ...late, session, score: catchUpScore({ ...late, due }, TODAY).score,
      reason: `${due < 0 ? 'Late' : `Due ${DAYS[due % 7]}`} · ${late.gradeWeight}% of grade · ${n} later topic${n === 1 ? '' : 's'}` }
  }).sort((a, b) => b.score - a.score)
}
