import { courseIds, courseName, planFor } from './data'
import { fileOf } from './gdoc'
import { ACCOUNT } from './mode'
import { Notice } from './Notice'
import { stalePlans } from './planWork'
import { useStudy } from './state'
import { card, quiet } from './ui'

/** Says a linked plan has not been read for over a week. Nothing otherwise. `here`: shown on Daily plans itself, in full. Today gets one line. */
export function PlanReminder({ here }: { here?: boolean }) {
  const study = useStudy(), old = stalePlans(study, courseIds, Date.now())
  if (!old.length) return null
  if (!here) return (
    <p className="tnum mt-4 flex flex-wrap items-center gap-x-3 text-sm">
      {old.length > 1 ? `${old.length} daily plans were` : '1 daily plan was'} last checked over 7 days ago.
      <a href="#plans" className={`${quiet} inline-flex items-center phone:min-h-11`}>Open Daily plans</a>
    </p>
  )
  const checkAll = ACCOUNT && old.some((id) => fileOf(planFor(study, id)!.link!))
  return (
    <div className={`${card} mt-4 px-6 py-4 phone:px-4`}>
      <Notice
        happened={old.length > 1 ? `${old.length} plans were last checked over 7 days ago.` : `The plan for ${courseName[old[0]]} was last checked over 7 days ago.`}
        means="New homework or tests may be missing."
        now={checkAll ? 'Press Check all plans.' : 'Press Update on the plan to read it again.'}
        why="Teachers change plans during the term. Semita reads them only when you ask, because Google lets it read only while you are here. Check once a week to stop this."
      />
    </div>
  )
}
