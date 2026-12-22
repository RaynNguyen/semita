import { type FormEvent, useState } from 'react'
import { X } from 'lucide-react'
import { addCourse, courseIds, courseName, dot, takenCourses, type Course } from './data'
import { reread } from './links'
import { getState, update, useStudy } from './state'

/** The student's own list of courses. Setup and Courses & accounts both show it, and every change is saved at once. */
export function Courses() {
  useStudy() // redraws when the list changes
  const [error, setError] = useState('')
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    try {
      const { courses, plan, deadlines, picks, grades } = getState()
      const used = (id: Course) => [...plan, ...deadlines].some((x) => x.course === id) || Object.values(picks ?? {}).includes(id) || !!grades?.[id]
      update({ courses: addCourse(takenCourses(courses), String(new FormData(form).get('name')).trim(), used) })
      form.reset(); setError('')
      void reread()
    } catch (x) { setError(x instanceof Error ? x.message : String(x)) }
  }
  const remove = (id: Course) => update({ courses: takenCourses(getState().courses).map((c) => (c.id === id ? { ...c, off: true } : c)) })
  return (
    <>
      <ul aria-label="Your courses" className="grid grid-cols-2 gap-2 phone:grid-cols-[minmax(0,1fr)]">
        {courseIds.map((id) => (
          <li key={id} className="flex h-11 phone:h-12 min-w-0 items-center gap-3 rounded-lg border border-line bg-surface pr-1.5 pl-3.5">
            <span className={`size-2.5 shrink-0 rounded-full ${dot[id]}`} />
            <span className="min-w-0 flex-1 truncate" title={courseName[id]}>{courseName[id]}</span>
            {courseIds.length > 1 && <button type="button" onClick={() => remove(id)} aria-label={`Remove ${courseName[id]}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={16} /></button>}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 flex gap-2 phone:flex-col">
        <input name="name" required pattern=".*\S.*" maxLength={60} autoComplete="off" aria-label="Course name" placeholder="Add a course, like AP Biology" onChange={() => setError('')} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3.5 phone:flex-none" />
        <button className="shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-medium">Add course</button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
      <p className="mt-2 text-sm text-muted">Sessions you planned stay when you remove a course.</p>
    </>
  )
}
