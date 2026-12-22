import { useState } from 'react'
import { X } from 'lucide-react'
import { dropDeadline } from './applyEmail'
import { courseName, dateOf, dot, TODAY, type Deadline } from './data'
import { PlanTime } from './PlanTime'
import { update, useStudy } from './state'
import type { Snapshot } from './store'

const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Everything still due, this week and later, with a way to remove what is wrong. */
export function DueDates() {
  const study = useStudy()
  const [gone, setGone] = useState<{ title: string; before: Partial<Snapshot> } | null>(null)
  const list = study.deadlines.filter((d) => d.day >= TODAY).sort((a, b) => a.day - b.day)
  const remove = (d: Deadline) => {
    setGone({ title: d.title, before: { deadlines: study.deadlines, picks: study.picks } })
    update(dropDeadline(study, d))
  }
  return (
    <>
      <button popoverTarget="due-dates" className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium phone:px-3">Due dates <span className="tnum text-muted">{list.length}</span></button>
      <div id="due-dates" popover="auto" aria-label="Due dates" className="fixed inset-auto top-[76px] right-8 m-0 max-h-[70vh] w-[500px] overflow-auto overscroll-contain rounded-2xl border border-line bg-surface p-5 text-ink shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)] phone:inset-x-2 phone:top-auto phone:bottom-[calc(var(--tabs)+8px)] phone:w-auto phone:p-4">
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((d, i) => (
              <li key={i} className="flex items-center gap-3 py-2 text-sm phone:flex-wrap phone:justify-end">
                <span title={courseName[d.course]} className={`size-2 shrink-0 rounded-full ${dot[d.course]}`} />
                <span className="min-w-0 flex-1 truncate phone:basis-[calc(100%-24px)] phone:whitespace-normal" title={d.title}>{d.title}</span>
                <span className="tnum shrink-0 text-muted">{date(d.day)}</span>
                <PlanTime deadline={d} />
                <button onClick={() => remove(d)} aria-label={`Remove ${d.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={16} strokeWidth={1.75} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Nothing due.</p>}
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <p role="status" className="min-w-0 truncate text-muted">{gone && `Removed ${gone.title}.`}</p>
          {gone ? <button onClick={() => { update(gone.before); setGone(null) }} className="shrink-0 font-medium text-accent hover:underline">Undo</button>
            : <a href="#inbox" className="shrink-0 font-medium text-accent hover:underline phone:flex phone:min-h-11 phone:items-center">Add one in Inbox</a>}
        </div>
      </div>
    </>
  )
}
