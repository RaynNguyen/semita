import { useRef, useState } from 'react'
import { planTime } from './busy'
import { DAYS, fmtDur, fmtTime, type Deadline } from './data'
import { sessionOf } from './due'
import { update, useStudy } from './state'
import { small } from './ui'

/** One click from a due date to time in the week. */
export function PlanTime({ deadline }: { deadline: Deadline }) {
  const study = useStudy()
  const [state, setState] = useState<'planned' | 'full'>()
  const move = useRef(false) // the button goes away, so focus moves to what replaced it
  const session = sessionOf(study, deadline)
  const plan = () => {
    const next = planTime(study, deadline)
    if (next) { move.current = true; update({ plan: next }) }
    setState(next ? 'planned' : 'full')
  }
  return (
    <span className="flex shrink-0">
      {session ? <span tabIndex={-1} ref={(el) => { if (el && move.current) { move.current = false; el.focus() } }} className="tnum text-sm text-muted">Planned {DAYS[session.day]} {fmtTime(session.start)} · {fmtDur(session.dur)}</span>
        : state !== 'full' && <button onClick={plan} aria-label={`Plan time for ${deadline.title}`} className={`${small} phone:min-h-11`}>Plan time</button>}
      <span role="status" className={!session && state === 'full' ? 'text-sm text-miss' : 'sr-only'}>{session ? state === 'planned' && `Time planned for ${deadline.title}.` : state === 'full' && 'No free time left'}</span>
    </span>
  )
}
