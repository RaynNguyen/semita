import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import type { Card } from 'ts-fsrs'
import type { Task, Answer } from './types'

// Research may change these catch-up weights and BKT priors.
export const weights = {
  overdue: 1.5, dependency: 0.5, baseline: 1, urgencyOffset: 1,
  pInit: 0.3, pLearn: 0.1, pSlip: 0.1, pGuess: 0.25, unsureGuess: 0.5, weak: 0.6,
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
  const known = prior * (answer.correct ? 1 - weights.pSlip : weights.pSlip)
  const guess = answer.sure ? weights.pGuess : weights.unsureGuess
  const unknown = (1 - prior) * (answer.correct ? guess : 1 - weights.pGuess)
  const posterior = known / (known + unknown)
  return posterior + (1 - posterior) * weights.pLearn
}

export function nextReview(answer: Answer, at: Date, card: Card = createEmptyCard(at)) {
  const rating = !answer.correct ? Rating.Again : answer.sure ? Rating.Good : Rating.Hard
  return fsrs({ enable_fuzz: false }).next({ ...card }, at, rating).card
}
