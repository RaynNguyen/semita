import { matchesDeadline } from './busy'
import { DAYS, fmtTime, home } from './data'
import type { Study } from './engine/types'
import { ACCOUNT } from './mode'
import { lessonsOn } from './planWork'
import type { Snapshot } from './store'
import { apOf, askable, classes, keyOf, linkTo, topicOf, topicOfSkill, topicsOf } from './topics'

export type About = {
  kind: 'Homework' | 'Review' | 'Catching up' | 'Getting ahead' | 'Self-study'
  by: 'Added by Semita' | 'Added by you'
  movedFrom?: string
  why: string
  videos?: string
  practice?: string
  link?: string
  inClass: string[]
}

/** Against the topic the class is on now; that one is neither passed nor ahead. */
function place(state: Snapshot, key: string) {
  const ap = apOf(key), keys = topicsOf(ap).map((t) => keyOf(ap, t.n))
  const at = keys.indexOf(keyOf(ap, state.markers?.[ap] ?? '')), i = keys.indexOf(key)
  return at < 0 || i === at ? undefined : i < at ? 'Catching up' : 'Getting ahead'
}

/** What the panel says about a session, worked out when it opens. */
export function about(state: Snapshot, s: Study): About {
  const found = s.topic ?? (ACCOUNT && s.skill ? topicOfSkill(s.skill) : undefined)
  const topic = found && topicOf(found) ? found : undefined // a skill or a backup can name a topic that is not there
  const due = state.deadlines.find((d) => matchesDeadline(s, d))
  const kind = due ? 'Homework' : /^Review\b/.test(s.title) ? 'Review' : (topic && place(state, topic)) || 'Self-study'
  // A session made by hand has a random id and none of these. Saved moves and reasons do not tell: Semita moves hand-made ones too.
  // shortcut: homework time planned when overdue or due after Sunday has no beforeDay and reads "you"; save who added it to fix that.
  const semita = !!(s.topic || s.skill || s.task || s.beforeDay !== undefined) || !/^[\da-f]{8}-/.test(s.id)
  const rule = !semita ? 'You added this session, and it keeps its time unless your week changes.'
    : kind === 'Review' ? 'Semita plans a review for when it is due, so you see it again before you forget.'
    : s.beforeDay !== undefined ? 'Semita looks for free time before the day it is due.'
    : 'Semita puts study sessions in free time, spread across your week.'
  const ap = topic && apOf(topic)
  const asked = ap && classes(state).includes(ap) && askable(state, ap).find((t) => keyOf(ap, t.n) === topic)
  const link = due?.src ? state.school?.work.find((w) => w.id === due.src)?.link : undefined
  return {
    kind,
    by: semita ? 'Added by Semita' : 'Added by you',
    ...(s.from && { movedFrom: `Moved from ${DAYS[s.from.day]} ${fmtTime(s.from.start)}${s.from.start >= 720 ? ' PM' : ''}` }),
    why: s.why ?? rule,
    ...(topic && { videos: linkTo(topic) }),
    ...(asked && { practice: `#practice/${encodeURIComponent(ap)}/${asked.n}` }),
    ...(link && /^https?:\/\//i.test(link) && { link }),
    inClass: s.day < 0 ? [] : lessonsOn(state, s.day).filter((l) => home(l.course) === home(s.course)).map((l) => l.title),
  }
}
