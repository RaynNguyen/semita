import { useState } from 'react'
import { planTime } from './busy'
import { DAYS, fmtDur, fmtTime, type Deadline } from './data'
import { sessionOf } from './due'
import { update, useStudy } from './state'

/** One click from a due date to time in the week. */
export function PlanTime({ deadline }: { deadline: Deadline }) {
  const study = useStudy()
  const [full, setFull] = useState(false)
  const session = sessionOf(study, deadline)
  if (session) return <span className="tnum shrink-0 text-sm text-accent">Planned {DAYS[session.day]} {fmtTime(session.start)} · {fmtDur(session.dur)}</span>
  if (full) return <span role="status" className="shrink-0 text-sm text-miss">No free time left</span>
  return <button onClick={() => { const plan = planTime(study, deadline); if (plan) update({ plan }); else setFull(true) }} aria-label={`Plan time for ${deadline.title}`} className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium phone:min-h-11">Plan time</button>
}
