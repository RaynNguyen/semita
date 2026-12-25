import { useRef, useState } from 'react'
import { pastKey, pastTable } from './pastGrades'
import type { Past } from './school'
import { getState, update } from './state'
import type { Snapshot } from './store'
import { quiet } from './ui'

const button = `${quiet} phone:min-h-11`
const head = 'py-2 pl-3 text-right font-normal text-muted whitespace-nowrap'

/** Past grades, one table for each school year. The student can hide a course and bring it back. */
export function GradeHistory({ history, picks }: { history: Past[]; picks?: Snapshot['picks'] }) {
  const [editing, setEditing] = useState(false)
  const [listed, setListed] = useState(false)
  const edit = useRef<HTMLButtonElement>(null)
  if (!history.length) return null
  const { years, hidden } = pastTable(history, picks)
  const set = (course: string, hide: boolean) => {
    const next = { ...getState().picks }
    if (hide) next[pastKey(course)] = 'skip'
    else delete next[pastKey(course)]
    update({ picks: next })
    edit.current?.focus() // the pressed button is gone
  }
  // Opened, each year starts at its newest date, the right end. A closed box has no width to scroll.
  return (
    <details className="mt-5 first:mt-0" onToggle={(e) => { if (e.currentTarget.open) e.currentTarget.querySelectorAll('[role=region]').forEach((box) => { box.scrollLeft = box.scrollWidth }) }}>
      <summary className="cursor-pointer font-medium phone:py-2.5">Grade history</summary>
      <div className="mt-3 flex flex-wrap gap-3">
        <button ref={edit} onClick={() => setEditing(!editing)} className={button}>{editing ? 'Done' : 'Edit'}</button>
        {hidden.length > 0 && <button aria-expanded={listed} onClick={() => setListed(!listed)} className={button}>{hidden.length} hidden course{hidden.length > 1 && 's'}</button>}
      </div>
      {listed && hidden.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {hidden.map((course) => <li key={course} className="flex items-center gap-3 py-1.5"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{course}</span><button aria-label={`Show ${course}`} onClick={() => set(course, false)} className={button}>Show</button></li>)}
        </ul>
      )}
      {years.map(({ year, columns, rows }) => {
        const id = `grades-${year ?? 'other'}`
        return (
          // Many terms scroll inside this box, never the page. It takes focus so the keyboard can scroll it.
          <div key={id} role="region" aria-labelledby={id} tabIndex={0} className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <caption id={id} className="pb-1 text-left font-semibold">{year === null ? 'Year not given' : `${year}–${String(year + 1).slice(2)}`}</caption>
              <thead><tr className="border-b border-line"><th scope="col" className="sticky left-0 bg-bg pr-3 py-2 text-left font-normal text-muted">Course</th>{columns.map((c) => <th key={c} scope="col" className={head}>{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ course, cells }) => (
                  <tr key={course}>
                    <th scope="row" className="sticky left-0 bg-bg pr-3 w-full py-2 text-left font-normal">
                      <span className="flex min-w-32 flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{course}</span>
                        {editing && <button aria-label={`Hide ${course}`} onClick={() => set(course, true)} className={button}>Hide</button>}
                      </span>
                    </th>
                    {cells.map((grade, i) => <td key={columns[i]} className="tnum py-2 pl-3 text-right font-medium whitespace-nowrap">{grade}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </details>
  )
}
