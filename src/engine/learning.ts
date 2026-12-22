import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import type { Card } from 'ts-fsrs'
import type { Task, Answer } from './types'

// Research may change these catch-up weights and mastery rates.
export const weights = {
  overdue: 1.5, dependency: 0.5, baseline: 1, urgencyOffset: 1,
  pInit: 0.3, wrong: 0.2, sure: 0.14, unsure: 0.035, weak: 0.6,
}

export function catchUpScore(task: Task, today: number) {
  const days = task.due - today
  const urgency = days < 0 ? weights.overdue : 1 / (weights.urgencyOffset + days)
  const when = days < 0 ? 'Overdue' : days === 0 ? 'Due today' : 'Due in ' + days + ' days'
  return {
    score: task.gradeWeight * urgency * (weights.baseline + weights.dependency * task.dependentTopics),
    reason: when + '. Grade weight ' + task.gradeWeight + '. Dependent topics ' + task.dependentTopics + '.',
  }
}

export function updateMastery(answer: Answer, prior = weights.pInit) {
  const current = Math.max(0, Math.min(1, prior))
  const rate = !answer.correct ? weights.wrong : answer.sure ? weights.sure : weights.unsure
  const next = current + rate * (Number(answer.correct) - current)
  const rounded = Math.round(next * 100) / 100
  if (answer.correct && !answer.sure) return Math.max(current, Math.min(weights.weak - 0.01, rounded))
  return rounded
}

export function nextReview(answer: Answer, at: Date, card: Card = createEmptyCard(at)) {
  const rating = !answer.correct ? Rating.Again : answer.sure ? Rating.Good : Rating.Hard
  return fsrs({ enable_fuzz: false, enable_short_term: false }).next({ ...card }, at, rating).card
}
