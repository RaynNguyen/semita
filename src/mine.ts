import { CLOCK, TODAY, NOW, type Item } from './data'
import { squeeze, reviewSessions } from './engine/planner'
import type { Event, Study } from './engine/types'
import { isDone, sameDay } from './progress'
import type { Snapshot } from './store'
import { planLater, topicReviews } from './topics'

/** Gives each session a time from now on, on the lightest day. Its skill is left out so reviews spread instead of piling on today. */
const spread = (sessions: readonly Study[], events?: readonly Event[]) => {
  const old = new Map(sessions.map((s) => [s.id, s]))
  return squeeze(sessions.map(({ skill: _, ...s }) => ({ ...s, day: -1, start: -1 })), { type: 'block', from: 7, to: 7 }, { today: TODAY, now: CLOCK, events })
    .plan.map(({ id, day, start, dur }): Study => ({ ...old.get(id)!, day, start, dur }))
}

/** The first week: one short session on every topic. */
export const starterWeek = (skills: readonly string[], events?: readonly Event[]) =>
  spread(skills.map((skill) => ({ id: 'first-' + skill, title: skill, skill, course: 'stats', day: -1, start: -1, dur: 25 })), events)

/** Every question for a skill in the order to ask it: new, then last missed, then longest ago. Today's answers do not count, so the set holds still during a session. */
export function pickQuestions<T extends Pick<Item, 'id' | 'skill'>>(items: readonly T[], answers: Snapshot['answers'], skill: string) {
  const last = new Map(answers.filter((a) => a.q && a.at && !sameDay(a.at, NOW)).map((a) => [a.q, a]))
  const rank = ({ id }: T) => { const a = last.get(id); return !a ? 0 : a.correct && a.sure ? 2 : 1 }
  return items.filter((i) => i.skill === skill)
    .sort((a, b) => rank(a) - rank(b) || (last.get(a.id)?.at!.getTime() ?? 0) - (last.get(b.id)?.at!.getTime() ?? 0))
}

/** Moves a save on by whole weeks: finished work leaves, unfinished work gets a new time, and reviews due by Sunday join. Topics that waited for this week come last. */
export function rollWeek(state: Snapshot, weeks: number): Snapshot {
  const by = weeks * 7
  const left = state.plan.filter((s) => !isDone(state, s)).map((s) => ({
    ...s, moved: undefined, why: undefined, task: s.task && { ...s.task, due: s.task.due - by },
    beforeDay: s.beforeDay !== undefined && s.beforeDay - by > TODAY ? s.beforeDay - by : undefined, // an overdue session still needs a time
  }))
  const events = (state.events ?? []).map((e) => ({ ...e, day: e.day - by })).filter((e) => e.day >= 0)
  const plan = spread(left, events)
  const testDay = state.testDay - by
  const due = Object.entries(state.cards).filter(([skill]) => !plan.some((s) => s.skill === skill))
    .map(([skill, card]) => ({ skill, course: 'stats' as const, mastery: state.mastery[skill] ?? 0, card }))
  const reviewed = [...plan, ...reviewSessions(due, NOW, [...plan, ...events], { examDay: testDay }).plan]
  const history = state.history.map((h) => ({ ...h, day: h.day - by }))
  return planLater({
    ...state, testDay, blocked: [], events, history,
    plan: [...reviewed, ...topicReviews({ ...state, history, events, blocked: [] }, reviewed, state.topics)],
    deadlines: state.deadlines.map((d) => ({ ...d, day: d.day - by })).filter((d) => d.day >= TODAY),
  })
}
