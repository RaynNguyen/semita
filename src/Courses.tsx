import { type FormEvent, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { addCourse, combineEcon, courseIds, courseName, dot, econSwitch, separateEcon, sharedEcon, takenCourses, type Course } from './data'
import { reread } from './links'
import { ACCOUNT } from './mode'
import { getState, update, useStudy } from './state'
import { apsFor, maps } from './topics'
import { quiet } from './ui'

/** The student's own list of courses. Setup and Courses & accounts both show it, and every change is saved at once. */
export function Courses() {
  useStudy() // redraws when the list changes
  const [error, setError] = useState('')
  /** Whether saved work still names a course. */
  const used = (id: Course) => {
    const { plan, deadlines, picks, grades, plans } = getState()
    return [...plan, ...deadlines].some((x) => x.course === id) || Object.values(picks ?? {}).includes(id) || !!grades?.[id] || !!plans?.[id]
  }
  const add = (name: string) => {
    const { courses } = getState()
    const next = addCourse(takenCourses(courses), name, used)
    update({ courses: next })
    void reread()
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    tryAdd(String(new FormData(form).get('name')).trim(), () => form.reset())
  }
  const tryAdd = (name: string, then?: () => void) => {
    try { add(name); then?.(); setError('') } catch (x) { setError(x instanceof Error ? x.message : String(x)) }
  }
  // AP courses Semita has units for, to add with one press.
  const list = takenCourses(getState().courses)
  const offered = ACCOUNT ? Object.keys(maps).filter((ap) => !list.some((c) => !c.off && c.name.toLowerCase() === `ap ${ap}`.toLowerCase())) : []
  const join = (on: boolean) => {
    try { update({ courses: (on ? combineEcon : separateEcon)(takenCourses(getState().courses), used) }); setError('') } catch (x) { setError(x instanceof Error ? x.message : String(x)) }
  }
  const remove = (id: Course) => {
    const gone = ACCOUNT ? apsFor(id) : []
    let next = takenCourses(getState().courses)
    if (sharedEcon(next)?.id === id) next = separateEcon(next, () => true) // or Micro and Macro would go with it
    update({ courses: next.map((c) => (c.id === id ? { ...c, off: true } : c)) })
    const { aps } = getState()
    if (gone.length && aps) update({ aps: aps.filter((ap) => !gone.includes(ap) || courseIds.some((other) => apsFor(other).includes(ap))) })
  }
  return (
    <>
      <ul aria-label="Your courses" className="grid grid-cols-2 gap-2 phone:grid-cols-[minmax(0,1fr)]">
        {courseIds.map((id) => (
          <li key={id} className="flex h-11 phone:h-12 min-w-0 items-center gap-3 rounded-lg border border-line bg-surface pr-1.5 pl-3.5">
            <span className={`mark size-2.5 shrink-0 rounded-full ${dot[id]}`} />
            <span className="min-w-0 flex-1 truncate" title={courseName[id]}>{courseName[id]}</span>
            {courseIds.length > 1 && <button type="button" onClick={() => remove(id)} aria-label={`Remove ${courseName[id]}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={16} /></button>}
          </li>
        ))}
      </ul>
      {econSwitch(list) && (
        <label className="mt-3 flex min-h-6 w-fit cursor-pointer items-center gap-3 text-sm phone:min-h-11">
          <input type="checkbox" role="switch" checked={!!sharedEcon(list)} onChange={(e) => join(e.target.checked)} className="size-5 min-h-0! min-w-0! shrink-0 accent-accent" />
          Micro and Macro are one class
        </label>
      )}
      {offered.length > 0 && (
        <div role="group" aria-label="AP courses with units" className="mt-3 flex flex-wrap gap-2">
          {offered.map((ap) => <button key={ap} type="button" onClick={() => tryAdd(`AP ${ap}`)} className={`${quiet} flex items-center gap-1.5 phone:min-h-11`}><Plus size={14} />AP {ap}</button>)}
        </div>
      )}
      <form onSubmit={submit} className="mt-3 flex gap-2 phone:flex-col">
        <input name="name" required pattern=".*\S.*" maxLength={60} autoComplete="off" aria-label="Course name" placeholder="Add a course, like AP Biology" onChange={() => setError('')} className="h-11 min-w-0 flex-1 rounded-[10px] border border-edge bg-surface px-3.5 phone:flex-none" />
        <button className={`${quiet} shrink-0`}>Add course</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
      <p className="mt-2 text-sm text-muted">Sessions you planned stay when you remove a course.</p>
    </>
  )
}
