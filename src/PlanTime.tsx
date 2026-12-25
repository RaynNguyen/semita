import { useRef, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { planTime } from './busy'
import { DAYS, fmtDur, fmtTime, type Deadline } from './data'
import { sessionOf } from './due'
import { update, useStudy } from './state'
import { small } from './ui'

/** One click from a due date to time in the week. */
export function PlanTime({ deadline, column }: { deadline: Deadline; column?: boolean }) {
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
    <span className={`flex ${column ? 'min-w-0' : 'shrink-0'}`}>
      {/* In the Homework table the "Planned when" header says the word; a phone has no header, so an icon does. */}
      {session ? <span tabIndex={-1} title={column ? `${DAYS[session.day]} ${fmtTime(session.start)} · ${fmtDur(session.dur)}` : undefined} ref={(el) => { if (el && move.current) { move.current = false; el.focus() } }} className={`tnum text-muted ${column ? 'truncate text-xs phone:flex phone:items-center phone:gap-1' : 'text-sm'}`}>
        {column && <CalendarClock aria-hidden size={16} strokeWidth={1.75} className="hidden shrink-0 phone:block" />}
        <span className={column ? 'sr-only' : ''}>Planned </span>{DAYS[session.day]} {fmtTime(session.start)} <span className={column ? 'phone:sr-only' : 'phone:inline-block'}>· {fmtDur(session.dur)}</span>
      </span>
        : state !== 'full' && <button onClick={plan} aria-label={`Plan time for ${deadline.title}`} className={`${small} phone:min-h-11`}>Plan time</button>}
      <span role="status" className={!session && state === 'full' ? 'text-sm text-miss' : 'sr-only'}>{session ? state === 'planned' && `Time planned for ${deadline.title}.` : state === 'full' && 'No free time left'}</span>
    </span>
  )
}
