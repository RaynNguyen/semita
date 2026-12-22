import type { Card } from 'ts-fsrs'
import { DAYS, NOW, TODAY } from './data'
import { catchUpScore, nextReview, updateMastery } from './engine/learning'
import { reviewSessions } from './engine/planner'
import type { Answer, Study } from './engine/types'
import type { Snapshot } from './store'

export const TOTAL = 8 // questions in a practice session
export const SKILL = 'SE' // what Practice drills; answers and cards are saved under the plan's name
/** The plan says "SE"; state.mastery and the screens say "Standard error". */
export const skillName = (skill: string) => skill === SKILL ? 'Standard error' : skill

// shortcut: history has no session id, so a finished session the planner later moves reads as not done; add an id when it can.
export const isDone = ({ history }: Snapshot, s: Study) => history.some((h) => h.done && h.day === s.day && h.start === s.start)
// shortcut: a session is every answer stamped NOW, so the fixed demo clock allows one; use real session ids with a real clock.
export const sessionAnswers = ({ answers }: Pick<Snapshot, 'answers'>) =>
  answers.filter((a) => a.skill === SKILL && a.at?.getTime() === NOW.getTime())

/** Rebuilt from the answers, one rating per session by its worst answer, so 8 questions never count as 8 reviews. */
// shortcut: a saved card with no answers behind it is replaced; start from it if cards are ever imported.
function reviewCard(answers: Snapshot['answers']) {
  const sessions = new Map<number, Answer[]>()
  for (const a of answers) if (a.skill === SKILL && a.at) sessions.set(a.at.getTime(), [...sessions.get(a.at.getTime()) ?? [], a])
  let card: Card | undefined
  for (const [at, all] of sessions)
    card = nextReview({ correct: all.every((a) => a.correct), sure: all.every((a) => a.sure) }, new Date(at), card)
  return card!
}

/** What one checked answer changes. The last answer also marks the review done, wherever a squeeze put it, and plans the next one. */
export function recordAnswer(state: Snapshot, answer: Answer) {
  const answers = [...state.answers, { ...answer, skill: SKILL, at: NOW }]
  const card = reviewCard(answers)
  const skill = updateMastery(answer, state.mastery[skillName(SKILL)])
  const review = state.plan.filter((s) => s.skill === SKILL && s.day >= TODAY && !isDone(state, s)).sort((a, b) => a.day - b.day)[0]
  const finished = sessionAnswers({ answers }).length === TOTAL && review
  return {
    answers,
    mastery: { ...state.mastery, [skillName(SKILL)]: skill },
    cards: { ...state.cards, [SKILL]: card },
    history: finished ? [...state.history, { day: review.day, start: review.start, done: true }] : state.history,
    plan: finished ? [...state.plan, ...reviewSessions([{ skill: SKILL, course: 'stats', mastery: skill, card }], NOW, state.plan, { examDay: state.testDay, blocked: state.blocked }).plan] : state.plan,
  }
}

// Fictional numbers for the demo student. gradeWeight is a percent of the course grade.
const DEMO_LATE_WORK = [
  { id: 'lab', name: 'Lab 3', due: 3, gradeWeight: 10, dependentTopics: 1 },
  { id: 'hw', name: 'Unit 5 HW', due: 4, gradeWeight: 5, dependentTopics: 2 },
]

/** Late work still in the plan, most important first. */
export function catchUpOrder(state: Snapshot) {
  return DEMO_LATE_WORK.flatMap((late) => {
    const session = state.plan.find((s) => s.id === late.id)
    if (!session || isDone(state, session)) return []
    const due = state.deadlines.find((d) => d.course === session.course && d.title.includes(late.name))?.day ?? late.due
    const n = late.dependentTopics
    return { ...late, session, score: catchUpScore({ ...late, due }, TODAY).score,
      reason: `Due ${DAYS[due % 7]} · ${late.gradeWeight}% of grade · ${n} later topic${n === 1 ? '' : 's'}` }
  }).sort((a, b) => b.score - a.score)
}
