import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { span } from './DailyPlans'
import { courseIds, courseName, dateOf, dayOf, dot, home, isoOf, LAST_DATE_DAY, TODAY, type Course, type Deadline, type DeadlineKind } from './data'
import { fromOf, groupsOf, kindOf, KINDS, markDone, OVERDUE_DAYS, removeWork, shown, takeBack, withKind } from './due'
import { PlanTime } from './PlanTime'
import { getState, update, useStudy } from './state'
import type { Snapshot } from './store'
import { card, field, float, primary, quiet, title as pageTitle } from './ui'

const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const input = `${field} px-3 py-2`
const kinds = Object.entries(KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)
// A table from 1000px up. The header row and every work row share these columns.
const columns = 'grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_7rem_5.5rem_minmax(4.75rem,.8fr)_minmax(8.5rem,1.1fr)_2rem_2rem] items-center gap-x-1.5'

const folds = (name: string, items: readonly Deadline[]) => name === 'Done' || (name === 'Later' && items.length > 10)
type Change = { said: string; before: Snapshot; after: Partial<Snapshot>; work: Deadline }

/** Everything due, by day. */
export function Homework() {
  const study = useStudy()
  const [last, setLast] = useState<Change | null>(null)
  const [adding, setAdding] = useState(false)
  const [course, setCourse] = useState<Course | ''>('')
  const [type, setType] = useState<DeadlineKind | ''>('')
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

  const retype = (d: Deadline, kind: DeadlineKind) => {
    // Undo holds the row as it was, so it cannot outlive a change to that row.
    if (last?.after.deadlines?.includes(d)) setLast(null)
    if (type && type !== kind) focus.current = '[data-filter="type"]' // the row leaves the list
    update({ deadlines: withKind(getState().deadlines, d, kind) })
  }
  const clear = () => { setCourse(''); setType('') }

  const row = (d: Deadline) => {
    const i = study.deadlines.indexOf(d), kind = kindOf(d)
    // On a phone: what, then class and date, then type, source and time on one line.
    return (
      <li key={i} data-row={i} className={`${columns} py-1.5 text-sm phone:grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] phone:gap-x-1`}>
        <p className={`col-start-1 row-start-1 min-w-0 break-words phone:col-start-2 ${d.done ? 'text-muted line-through' : kind === 'test' ? 'font-medium' : ''}`}>{d.title}</p>
        <div className="contents phone:col-span-2 phone:col-start-2 phone:row-start-2 phone:flex phone:min-w-0 phone:items-center phone:gap-1.5 phone:text-muted">
          <p className="col-start-2 row-start-1 flex min-w-0 items-center gap-1.5 text-muted"><span className={`mark size-2 shrink-0 rounded-full ${dot[d.course]}`} /><span className="truncate" title={courseName[d.course]}><span className="sr-only">Class: </span>{courseName[d.course]}</span></p>
          <p className="tnum col-start-4 row-start-1 shrink-0 text-muted"><span aria-hidden className="hidden phone:inline">· </span><span className="sr-only">Due </span>{date(d.day)}</p>
        </div>
        <div className="contents phone:col-span-2 phone:col-start-2 phone:row-start-3 phone:flex phone:min-w-0 phone:items-center phone:gap-1">
          {/* The hidden word gives the select the width of its chosen type, not of the longest one. */}
          <span className="relative col-start-3 row-start-1 -ml-1.5 flex h-8 shrink-0 items-center justify-self-start phone:h-11">
            <span aria-hidden className={`invisible whitespace-nowrap pr-[1.125rem] pl-1.5 phone:text-base ${kind === 'test' && !d.done ? 'font-medium' : ''}`}>{KINDS[kind]}</span>
            <select value={kind} onChange={(e) => retype(d, e.target.value as DeadlineKind)} aria-label={`Type of ${d.title}`} className={`absolute inset-0 size-full appearance-none rounded-[10px] border border-transparent bg-surface pl-[5px] text-sm hover:border-edge focus-visible:border-edge ${kind === 'test' && !d.done ? 'font-medium text-miss' : ''}`}>{kinds}</select>
            <ChevronDown aria-hidden size={12} strokeWidth={1.75} className="pointer-events-none absolute right-1 text-muted" />
          </span>
          <p className="col-start-5 row-start-1 min-w-0 break-words text-xs text-muted phone:flex-1 phone:truncate phone:text-sm"><span aria-hidden className="hidden phone:inline">· </span><span className="sr-only">From </span>{fromOf(study, d)}</p>
          <div className="col-start-6 row-start-1 min-w-0 phone:shrink-0 phone:[&_.tnum]:text-xs phone:[&_button]:px-2.5">{!d.done && <PlanTime key={`${d.day} ${d.title}`} deadline={d} column />}</div>
        </div>
        <label className="col-start-7 row-start-1 grid size-8 cursor-pointer place-items-center phone:col-start-1 phone:size-11">
          {/* The second click of a double click on Add can land on a tick or a Remove, because the form above has closed. */}
          <input type="checkbox" checked={!!d.done} onChange={(e) => (e.nativeEvent as MouseEvent).detail < 2 && tick(d)} aria-label={`${d.title} done`} className="size-5 min-h-0! min-w-0! accent-accent" />
        </label>
        <button onClick={(e) => e.detail < 2 && change(d, `Removed ${d.title}.`, removeWork(study, d))} aria-label={`Remove ${d.title}`} className="col-start-8 row-start-1 grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink phone:col-start-3 phone:size-11"><X size={16} strokeWidth={1.75} /></button>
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
    clear() // so the new row is not filtered away
    // Where the new row would be folded away, its group opens and the keyboard goes to it.
    focus.current = groupsOf(all).some(([name, items]) => folds(name, items) && items.includes(work)) ? `[data-row="${all.length - 1}"] input` : '[data-add]'
  }

  const close = () => { setAdding(false); focus.current = '[data-add]' }

  const list = shown(study.deadlines, course, type), groups = groupsOf(list)
  // The chosen class stays in its list after its last row is gone.
  const classes = [...new Set([...study.deadlines.map((d) => home(d.course)), ...(course ? [course] : [])])]
  return (
    <div ref={root} onKeyDown={(e) => { if (adding && e.key === 'Escape') close() }} className="mx-auto max-w-[1100px] px-8 pt-8 pb-12 phone:px-4 phone:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={pageTitle}>Homework</h1>
        <div className="flex gap-2"><a href="#plans" className={`${quiet} phone:flex phone:min-h-11 phone:items-center`}>Daily plans</a><button data-add aria-expanded={adding} onClick={() => setAdding(!adding)} className={`${quiet} phone:min-h-11`}>Add homework</button></div>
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

      {study.deadlines.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select data-filter="class" aria-label="Class" value={course} onChange={(e) => setCourse(e.target.value as Course | '')} className={`${input} w-56 max-w-full phone:w-auto phone:flex-1`}><option value="">All classes</option>{classes.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}</select>
          <select data-filter="type" aria-label="Type" value={type} onChange={(e) => setType(e.target.value as DeadlineKind | '')} className={`${input} phone:flex-1`}><option value="">All types</option>{kinds}</select>
          <div role="status" className={`tnum flex items-center gap-1 text-sm text-muted ${course || type ? 'phone:basis-full' : ''}`}>
            {(course || type) && <><span>Showing {list.length} of {study.deadlines.length} ·</span><button onClick={() => { focus.current = '[data-filter="class"]'; clear() }} className="rounded-full px-2 py-1 font-medium text-accent underline phone:min-h-11">Clear</button></>}
          </div>
        </div>
      )}

      {/* The names are for the eye: each cell says its own to a screen reader. */}
      {list.length > 0 && (
        <div aria-hidden className={`${columns} mt-6 -mb-4 border-x border-transparent px-3 text-xs font-medium text-muted phone:hidden`}>
          <span>What</span><span>Class</span><span>Type</span><span>Due</span><span>From where</span><span>Planned when</span><Check size={14} className="justify-self-center" /><span />
        </div>
      )}

      {/* A plan read to the end of term can put dozens under Later. */}
      {groups.map(([name, items]) => folds(name, items) ? (
        <details key={name} className="mt-6">
          <summary className="cursor-pointer py-2 text-sm font-medium text-muted phone:min-h-11"><h2 className="inline">{name} <span className="tnum">{items.length}{name === 'Later' && `, ${span(items[0].day, items.at(-1)!.day)}`}</span></h2></summary>
          <ul aria-label={name} className={`${card} mt-1 divide-y divide-line px-3 phone:px-1.5`}>{items.map(row)}</ul>
        </details>
      ) : (
        <section key={name} className="mt-6">
          <h2 className={`text-sm font-medium ${name === 'Overdue' ? 'text-miss' : 'text-muted'}`}>{name}</h2>
          <ul aria-label={name} className={`${card} mt-2 divide-y divide-line px-3 phone:px-1.5`}>{items.map(row)}</ul>
        </section>
      ))}
      {!study.deadlines.some((d) => !d.done) ? <p className="mt-6 text-sm text-muted">Nothing due.</p> : !list.length && <p className="mt-6 text-sm text-muted">Nothing matches.</p>}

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
