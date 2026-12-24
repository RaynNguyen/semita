import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { span } from './DailyPlans'
import { courseIds, courseName, dateOf, dayOf, dot, isoOf, LAST_DATE_DAY, TODAY, type Course, type Deadline } from './data'
import { groupsOf, markDone, OVERDUE_DAYS, removeWork, takeBack, testKind } from './due'
import { PlanTime } from './PlanTime'
import { getState, update, useStudy } from './state'
import type { Snapshot } from './store'
import { card, field, float, primary, quiet, title as pageTitle } from './ui'

const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const input = `${field} px-3 py-2`

const folds = (name: string, items: readonly Deadline[]) => name === 'Done' || (name === 'Later' && items.length > 10)
type Change = { said: string; before: Snapshot; after: Partial<Snapshot>; work: Deadline }

/** Everything due, by day. */
export function Homework() {
  const study = useStudy()
  const [last, setLast] = useState<Change | null>(null)
  const [adding, setAdding] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const focus = useRef('') // what gets the keyboard after the row it was on has moved
  useEffect(() => {
    const next = focus.current ? root.current?.querySelector<HTMLElement>(focus.current) : null
    next?.closest('details')?.setAttribute('open', '') // the row can come back inside a folded group
    next?.focus({ preventScroll: true })
    if (next?.closest('details')) next.scrollIntoView({ block: 'nearest' })
    focus.current = ''
  })

  const change = (work: Deadline, said: string, after: Partial<Snapshot>) => {
    setLast({ said, before: study, after, work })
    focus.current = '[data-undo]'
    update(after)
  }
  const undo = () => {
    const patch = takeBack(getState(), last!.before, last!.after, last!.work)
    focus.current = `[data-row="${patch.deadlines!.indexOf(last!.work)}"] input`
    setLast(null)
    update(patch)
  }
  const tick = (d: Deadline) => {
    // Unticking what was just ticked is the same as Undo, so its session comes back too.
    if (d.done && last?.after.deadlines?.includes(d)) return undo()
    change(d, d.done ? `${d.title} is not done.` : `Done: ${d.title}.`, markDone(study, d, !d.done))
  }

  const row = (d: Deadline) => {
    const i = study.deadlines.indexOf(d), kind = testKind(d)
    return (
      <li key={i} data-row={i} className="flex items-center gap-2 py-1.5 text-sm phone:flex-wrap phone:justify-end">
        <label className="grid size-9 shrink-0 cursor-pointer place-items-center phone:size-11">
          <input type="checkbox" checked={!!d.done} onChange={() => tick(d)} aria-label={`${d.title} done`} className="size-5 min-h-0! min-w-0! accent-accent" />
        </label>
        <div className={`min-w-0 flex-1 ${d.done ? '' : 'phone:basis-[calc(100%-52px)]'}`}>
          <p className={`break-words ${d.done ? 'text-muted line-through' : kind ? 'font-medium' : ''}`}>
            {kind && !d.done && <span className="mr-1.5 rounded-md bg-miss-wash px-1.5 py-0.5 text-xs font-medium text-miss">{kind}</span>}{d.title}
          </p>
          <p className="flex items-center gap-1.5 text-muted"><span className={`mark size-2 shrink-0 rounded-full ${dot[d.course]}`} /><span className="truncate">{courseName[d.course]}</span><span className="tnum shrink-0">· {date(d.day)}</span></p>
        </div>
        {!d.done && <PlanTime key={`${d.day} ${d.title}`} deadline={d} />}
        {/* The second click of a double click on Add lands here, because the form above has closed. */}
        <button onClick={(e) => e.detail < 2 && change(d, `Removed ${d.title}.`, removeWork(study, d))} aria-label={`Remove ${d.title}`} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink phone:size-11"><X size={16} strokeWidth={1.75} /></button>
      </li>
    )
  }

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title')).trim()
    if (!title) return
    const work = { title, course: form.get('course') as Course, day: dayOf(String(form.get('date'))) }, all = [...getState().deadlines, work]
    update({ deadlines: all })
    setAdding(false)
    // Where the new row would be folded away, its group opens and the keyboard goes to it.
    focus.current = groupsOf(all).some(([name, items]) => folds(name, items) && items.includes(work)) ? `[data-row="${all.length - 1}"] input` : '[data-add]'
  }

  const close = () => { setAdding(false); focus.current = '[data-add]' }

  const groups = groupsOf(study.deadlines)
  return (
    <div ref={root} onKeyDown={(e) => { if (adding && e.key === 'Escape') close() }} className="mx-auto max-w-[820px] px-8 pt-8 pb-12 phone:px-4 phone:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={pageTitle}>Homework</h1>
        <div className="flex gap-2"><a href="#classes/plans" className={`${quiet} phone:flex phone:min-h-11 phone:items-center`}>Daily plans</a><button data-add aria-expanded={adding} onClick={() => setAdding(!adding)} className={`${quiet} phone:min-h-11`}>Add homework</button></div>
      </div>

      {adding && (courseIds.length ? (
        <form onSubmit={add} aria-label="Add homework" className={`${card} mt-4 flex flex-wrap items-end gap-3 p-4`}>
          <label className="flex min-w-0 flex-[2_1_200px] flex-col gap-1 text-sm">Title<input name="title" required autoFocus maxLength={200} className={input} /></label>
          <label className="flex min-w-0 flex-[1_1_160px] flex-col gap-1 text-sm">Course<select name="course" className={input}>{courseIds.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-sm phone:flex-[1_0_150px]">Due<input type="date" name="date" required defaultValue={isoOf(TODAY + 1)} min={isoOf(TODAY - OVERDUE_DAYS)} max={isoOf(LAST_DATE_DAY)} className={input} /></label>
          <button className={`${primary} phone:min-h-11`}>Add</button>
          <button type="button" onClick={close} className={`${quiet} phone:min-h-11`}>Cancel</button>
        </form>
      ) : <p className={`${card} mt-4 p-4 text-sm`}>Add a course first. <a href="#connections" className="font-medium text-accent underline phone:inline-flex phone:min-h-11 phone:items-center">Courses & accounts</a></p>)}

      {/* A plan read to the end of term can put dozens under Later. */}
      {groups.map(([name, items]) => folds(name, items) ? (
        <details key={name} className="mt-6">
          <summary className="cursor-pointer py-2 text-sm font-medium text-muted phone:min-h-11"><h2 className="inline">{name} <span className="tnum">{items.length}{name === 'Later' && `, ${span(items[0].day, items.at(-1)!.day)}`}</span></h2></summary>
          <ul aria-label={name} className={`${card} mt-1 divide-y divide-line px-3`}>{items.map(row)}</ul>
        </details>
      ) : (
        <section key={name} className="mt-6">
          <h2 className={`text-sm font-medium ${name === 'Overdue' ? 'text-miss' : 'text-muted'}`}>{name}</h2>
          <ul aria-label={name} className={`${card} mt-2 divide-y divide-line px-3`}>{items.map(row)}</ul>
        </section>
      ))}
      {!study.deadlines.some((d) => !d.done) && <p className="mt-6 text-sm text-muted">Nothing due.</p>}

      {/* Stays in view, so Undo is one tap from a long list too. */}
      <div role="status" className="sticky bottom-3 mt-4">
        {last && (
          <div className={`${float} flex items-center justify-between gap-3 rounded-xl py-1.5 pr-2 pl-4 text-sm`}>
            <p className="min-w-0 break-words">{last.said}</p>
            <button data-undo onClick={undo} className="shrink-0 rounded-full px-3 py-1.5 font-medium text-accent hover:bg-surface-2 phone:min-h-11">Undo</button>
          </div>
        )}
      </div>
    </div>
  )
}
