import { Upload, X } from 'lucide-react'
import { courseId, courseIds, courseName, ME, tone, type Course } from './data'
import type { Row } from './imports'
import { ACCOUNT, REAL } from './mode'
import type { Import } from './useImport'

const status: Record<Row['status'], string> = {
  new: 'New', known: 'Already added', outside: 'Past or too far off', choose: 'Needs a course',
}
const date = (d: string) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

export function SetupSchoolwork({ work }: { work: Import }) {
  const { add, sample } = work
  return (
    <div className="mt-8">
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-surface p-4 phone:flex-col phone:items-stretch">
        <label className="flex flex-1 cursor-pointer items-center gap-3 rounded-lg p-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
          <Upload size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
          <span className="text-[15px]">Drop or choose files <span className="text-sm text-muted">Schoology .ics, PowerSchool .csv</span></span>
          <input type="file" multiple accept=".ics,.csv" className="sr-only"
            onChange={(e) => { add([...e.target.files ?? []]); e.target.value = '' }} />
        </label>
        {!REAL && <button onClick={sample} className="shrink-0 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Use sample files</button>}
      </div>
      <FoundWork work={work} />
      {!ACCOUNT && <p className="mt-4 text-sm text-muted">{ME ? 'Connect Schoology and Google Calendar later, in Courses & accounts.' : 'Google Calendar and Gmail are not connected in this version.'}</p>}
    </div>
  )
}

/** The files given and the schoolwork in them. */
export function FoundWork({ work: { files, rows, errors, picks, pick, remove } }: { work: Import }) {
  return (
    <>
      {files.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {files.map(({ name }) => (
            <li key={name} className="flex max-w-full items-center gap-1 rounded-lg bg-surface-2 py-1 pr-1 pl-2.5 text-sm">
              <span className="truncate">{name}</span>
              <button onClick={() => remove(name)} aria-label={`Remove ${name}`} className="grid size-6 phone:size-11 shrink-0 place-items-center rounded text-muted hover:text-ink"><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="mt-3 max-h-28 space-y-1 overflow-auto rounded-lg bg-miss-wash px-3.5 py-2.5 text-sm break-words text-miss">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
      {files.length > 0 && !rows.length && !errors.length && <p role="status" className="mt-4 text-sm text-muted">No schoolwork with a due date in these files.</p>}
      {rows.length > 0 && (
        <ul aria-label="Schoolwork found" tabIndex={0} className="mt-3 max-h-[264px] divide-y divide-line overflow-auto">
          {rows.map((r, i) => {
            const course = courseId(r.course) ?? picks[r.course]
            return (
              <li key={i} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 ${r.status === 'new' || r.status === 'choose' ? '' : 'text-muted'}`}>
                <span className="truncate font-medium" title={r.title}>{r.title}</span>
                <span className={`text-right text-sm ${r.status === 'new' ? 'font-medium text-accent' : r.status === 'choose' ? 'font-medium text-miss' : ''}`}>{status[r.status]}</span>
                <span className="mt-1 flex min-w-0 items-center gap-2 text-sm">
                  {courseId(r.course) ? <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone[course]}`}>{courseName[course]}</span> : (
                    <>
                      <span className="truncate">{r.course}</span>
                      <select aria-label={`Course for ${r.title}`} value={course ?? ''} onChange={(e) => pick(r.course, (e.target.value || undefined) as Course | undefined)}
                        className="rounded border border-line bg-surface px-1.5 py-0.5 text-ink phone:min-w-0">
                        <option value="">Choose a course</option>
                        {courseIds.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}
                      </select>
                    </>
                  )}
                  <span className="tnum shrink-0">{date(r.dueDate)}</span>
                </span>
                <span className="mt-1 text-right text-sm text-muted">{r.sources.join(' + ')}</span>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
