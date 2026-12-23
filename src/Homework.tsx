import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { courseIds, courseName, dateOf, dayOf, dot, isoOf, LAST_DATE_DAY, TODAY, type Course, type Deadline } from './data'
import { groupsOf, markDone, OVERDUE_DAYS, removeWork, takeBack, testKind } from './due'
import { PlanTime } from './PlanTime'
import { getState, update, useStudy } from './state'
import type { Snapshot } from './store'

const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const button = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium phone:min-h-11'
const field = 'min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm'

type Change = { said: string; before: Snapshot; after: Partial<Snapshot>; work: Deadline }

/** Everything due, by day. */
export function Homework() {
  const study = useStudy()
  const [last, setLast] = useState<Change | null>(null)
  const [adding, setAdding] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const focus = useRef('') // what gets the keyboard after the row it was on has moved
  useEffect(() => {
    if (focus.current) root.current?.querySelector<HTMLElement>(focus.current)?.focus({ preventScroll: true })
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
            {kind && !d.done && <span className="mr-1.5 rounded bg-miss-wash px-1.5 py-0.5 text-xs font-medium text-miss">{kind}</span>}{d.title}
          </p>
          <p className="flex items-center gap-1.5 text-muted"><span className={`size-2 shrink-0 rounded-full ${dot[d.course]}`} /><span className="truncate">{courseName[d.course]}</span><span className="tnum shrink-0">· {date(d.day)}</span></p>
        </div>
        {!d.done && <PlanTime key={`${d.day} ${d.title}`} deadline={d} />}
        {/* The second click of a double click on Add lands here, because the form above has closed. */}
        <button onClick={(e) => e.detail < 2 && change(d, `Removed ${d.title}.`, removeWork(study, d))} aria-label={`Remove ${d.title}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink phone:size-11"><X size={16} strokeWidth={1.75} /></button>
      </li>
    )
  }

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title')).trim()
    if (!title) return
    update({ deadlines: [...getState().deadlines, { title, course: form.get('course') as Course, day: dayOf(String(form.get('date'))) }] })
    setAdding(false)
    focus.current = '[data-add]'
  }

  const groups = groupsOf(study.deadlines)
  return (
    <div ref={root} className="mx-auto max-w-[820px] px-8 pt-8 pb-12 phone:px-4 phone:pt-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-[30px] font-medium">Homework</h1>
        <div className="flex gap-2"><a href="#classes/plans" className={`${button} phone:flex phone:items-center`}>Daily plans</a><button data-add aria-expanded={adding} onClick={() => setAdding(!adding)} className={button}>Add homework</button></div>
      </div>

      {adding && (courseIds.length ? (
        <form onSubmit={add} aria-label="Add homework" className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
          <label className="flex min-w-0 flex-[2_1_200px] flex-col gap-1 text-sm">Title<input name="title" required autoFocus maxLength={200} className={field} /></label>
          <label className="flex min-w-0 flex-[1_1_160px] flex-col gap-1 text-sm">Course<select name="course" className={field}>{courseIds.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-sm phone:flex-[1_0_150px]">Due<input type="date" name="date" required defaultValue={isoOf(TODAY + 1)} min={isoOf(TODAY - OVERDUE_DAYS)} max={isoOf(LAST_DATE_DAY)} className={field} /></label>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent phone:min-h-11">Add</button>
        </form>
      ) : <p className="mt-4 rounded-2xl border border-line bg-surface p-4 text-sm">Add a course first. <a href="#connections" className="font-medium text-accent underline">Courses & accounts</a></p>)}

      {groups.map(([name, items]) => name === 'Done' ? (
        <details key={name} className="mt-6">
          <summary className="cursor-pointer py-2 text-sm font-medium text-muted phone:min-h-11">Done <span className="tnum">{items.length}</span></summary>
          <ul aria-label="Done" className="mt-1 divide-y divide-line rounded-2xl border border-line bg-surface px-3">{items.map(row)}</ul>
        </details>
      ) : (
        <section key={name} className="mt-6">
          <h2 className={`text-sm font-medium ${name === 'Overdue' ? 'text-miss' : 'text-muted'}`}>{name}</h2>
          <ul aria-label={name} className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface px-3">{items.map(row)}</ul>
        </section>
      ))}
      {!study.deadlines.some((d) => !d.done) && <p className="mt-6 text-sm text-muted">Nothing due.</p>}

      {/* Stays in view, so Undo is one tap from a long list too. */}
      <div role="status" className="sticky bottom-3 mt-4">
        {last && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface py-1.5 pr-2 pl-4 text-sm shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)]">
            <p className="min-w-0 truncate">{last.said}</p>
            <button data-undo onClick={undo} className="shrink-0 rounded-lg px-3 py-1.5 font-medium text-accent hover:bg-surface-2 phone:min-h-11">Undo</button>
          </div>
        )}
      </div>
    </div>
  )
}
