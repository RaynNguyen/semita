import { type ReactNode, useState } from 'react'
import { CalendarDays, GraduationCap, type LucideIcon, NotebookPen } from 'lucide-react'
import type { Assignment } from './connect/imports'
import { Courses } from './Courses'
import { GetExtension, SchoolSync } from './SchoolPage'
import { useSchool } from './school'
import { FoundWork } from './SetupSchoolwork'
import { useImport } from './useImport'
import { disconnect, sync, useConnections } from './links'
import { courseIds, courseName, dateOf, dayOf, dot, LAST_DATE_DAY, ME, TODAY, type Course } from './data'
import { ACCOUNT } from './mode'
import { getState, update, useStudy } from './state'
import { courseOf, syncSchoology } from './sync'

const quiet = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium disabled:opacity-40'
const primary = 'rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-40'
const dateName = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

export function Row({ icon: Icon, name, status, error, actions, children }: { icon: LucideIcon; name: string; status: ReactNode; error?: string; actions: ReactNode; children?: ReactNode }) {
  return (
    <section aria-label={name} className="py-5">
      <div className="flex items-center gap-4 phone:flex-wrap phone:gap-y-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-wash text-accent"><Icon size={19} strokeWidth={1.75} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{name}</h3>
          <p role="status" className="tnum text-sm text-muted">{status}</p>
        </div>
        <div className="flex shrink-0 gap-2 phone:basis-full phone:pl-14 phone:empty:hidden">{actions}</div>
      </div>
      {error && <p role="alert" className="mt-3 ml-14 text-sm text-miss">{error}</p>}
      {children && <div className="mt-4 ml-14 phone:ml-0">{children}</div>}
    </section>
  )
}

const dateTime = (at: Date) => at.toLocaleString('en-US', { ...(at.toDateString() !== new Date().toDateString() && { month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit' })

/** Schoology and PowerSchool come from the student's own tools: Update runs one, opening Semita reads what it last saved. */
function School({ kind, icon, name, children }: { kind: 'schoology' | 'powerschool'; icon: LucideIcon; name: string; children: ReactNode }) {
  const { on, busy, at, error, note } = useConnections()[kind]
  return (
    <Row icon={icon} name={name} error={error}
      status={busy ? 'Checking…' : on ? [at ? `Updated ${dateTime(at)}.` : 'Not updated yet.', note].filter(Boolean).join(' ') : 'Not set up. The README explains how.'}
      actions={on && <button disabled={busy} onClick={() => sync(kind, '')} className={quiet}>Update</button>}>
      {on && children}
    </Row>
  )
}

function Google() {
  const { on, busy, at, error, note } = useConnections().google
  const [open, setOpen] = useState(false)
  return (
    <Row icon={CalendarDays} name="Google Calendar" error={error}
      status={busy ? 'Checking…' : on ? [at ? `Updated ${dateTime(at)}.` : 'Connected, not updated yet.', !error && note].filter(Boolean).join(' ') : 'Semita plans around your events. It cannot change them.'}
      actions={on ? <>
        <button disabled={busy} onClick={() => sync('google')} className={quiet}>Update</button>
        <button disabled={busy} onClick={disconnect} className={quiet}>Disconnect</button>
      </> : <button aria-expanded={open} onClick={() => setOpen(!open)} className={open ? quiet : primary}>{open ? 'Cancel' : 'Connect'}</button>}>
      {!on && open && (
        <form onSubmit={(e) => { e.preventDefault(); void sync('google', String(new FormData(e.currentTarget).get('link'))) }}>
          <ol className="list-decimal space-y-1 pl-4 text-sm">
            <li>On a computer, open Google Calendar, then Settings.</li>
            <li>Under Settings for my calendars, choose your calendar.</li>
            <li>Under Integrate calendar, copy Secret address in iCal format.</li>
            <li>If it is missing, your school has turned it off. Try your personal account.</li>
          </ol>
          <div className="mt-4 flex gap-2">
            {/* Hidden like a password: the link opens the calendar for anyone who sees it. */}
            <input name="link" type="password" required autoFocus autoComplete="off" aria-label="Google Calendar link" placeholder="Paste the link" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm" />
            <button disabled={busy} className={`${primary} shrink-0`}>{busy ? 'Checking…' : 'Connect'}</button>
          </div>
          <p className="mt-2 text-sm text-muted">The link is private. Semita keeps it on this Mac.</p>
        </form>
      )}
    </Row>
  )
}

function Work() {
  const study = useStudy()
  const { work } = useConnections()
  const items = work.map((x) => ({ x, day: dayOf(x.dueDate), course: courseOf(study, x) }))
    .filter(({ day, course }) => day >= TODAY && day <= LAST_DATE_DAY && course !== 'skip').sort((a, b) => a.day - b.day)
  const pick = ({ course }: Assignment, choice: Course | 'skip') => {
    const picks = { ...study.picks, [course]: choice }
    update({ picks, deadlines: syncSchoology({ ...getState(), picks }, work) })
  }
  if (!items.length) return <p className="text-sm text-muted">Nothing due yet. New work shows up here.</p>
  return (
    <ul aria-label="Due in Schoology" className="divide-y divide-line">
      {items.map(({ x, day, course }) => (
        <li key={x.uid} className="flex items-center gap-3 py-2 text-sm phone:flex-wrap">
          <span className={`size-2 shrink-0 rounded-full ${course ? dot[course as Course] : 'bg-line'}`} />
          <span className="min-w-0 flex-1 truncate" title={x.title}>{x.title}</span>
          {!course && (
            <select aria-label={`Course for ${x.title}`} value="" onChange={(e) => pick(x, e.target.value as Course | 'skip')} className="rounded border border-line bg-surface px-1.5 py-1">
              <option value="" disabled>Choose a course</option>
              {courseIds.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}
              <option value="skip">Not schoolwork</option>
            </select>
          )}
          <span className="tnum shrink-0 text-muted">{dateName(day)}</span>
        </li>
      ))}
    </ul>
  )
}

function Grades() {
  const { grades = {} } = useStudy()
  const list = courseIds.filter((id) => grades[id])
  if (!list.length) return <p className="text-sm text-muted">No grades posted yet.</p>
  return <ul aria-label="Grades" className="divide-y divide-line text-sm">{list.map((id) => <li key={id} className="flex items-center gap-3 py-2"><span className={`size-2 rounded-full ${dot[id]}`} /><span className="flex-1">{courseName[id]}</span><span className="tnum">{grades[id]}</span></li>)}</ul>
}

const fileButton = `${quiet} phone:flex phone:min-h-11 phone:items-center cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`

/** The demo signs in to nothing: it reads the files Schoology and PowerSchool export. */
function DemoAccounts() {
  const work = useImport()
  const { school } = useStudy(), { read } = useSchool()
  const [note, setNote] = useState('')
  const fresh = work.rows.filter((r) => r.status === 'new').length
  const choose = (name: string, accept: string) => (
    <label className={fileButton}>Choose file
      <input type="file" accept={accept} aria-label={`Choose a ${name} file`} className="sr-only" onChange={(e) => { setNote(''); void work.add([...e.target.files ?? []]); e.target.value = '' }} />
    </label>
  )
  const save = () => { update({ deadlines: work.deadlines }); work.clear(); setNote(`${fresh} added. Homework lists them.`) }
  // A student without the extension can set it up, or add files.
  if (ACCOUNT && (school || read)) return <SchoolSync />
  return (
    <>
      {ACCOUNT && <GetExtension />}
      <Row icon={NotebookPen} name="Schoology" status="Add your calendar file (.ics) to bring in due dates." actions={choose('Schoology', '.ics')} />
      <Row icon={GraduationCap} name="PowerSchool" status="Add a file of your assignments (.csv)." actions={choose('PowerSchool', '.csv')} />
      {!ACCOUNT && <Row icon={CalendarDays} name="Google Calendar" status="Not connected in this demo. It connects when you run your own copy." actions={null} />}
      <div className="py-5">
        {ACCOUNT ? <p role="status" className="text-sm text-muted empty:hidden">{note}</p> : <div className="flex items-center justify-between gap-6 phone:flex-col phone:items-start phone:gap-3">
          <p role="status" className="text-sm text-muted">{note || 'No school files here? Try it with made-up ones.'}</p>
          <button onClick={() => { setNote(''); void work.sample() }} className={quiet}>Use sample files</button>
        </div>}
        <FoundWork work={work} />
        {work.files.length > 0 && <button disabled={!fresh} onClick={save} className={`${primary} mt-4`}>{fresh ? `Add ${fresh} due date${fresh === 1 ? '' : 's'}` : work.rows.some((r) => r.status === 'choose') ? 'Choose a course first' : 'Nothing new to add'}</button>}
      </div>
    </>
  )
}

export function Connections() {
  return (
    <div className="mx-auto max-w-[820px] px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <h1 className="font-display text-[30px] font-medium">Courses & accounts</h1>
      <h2 className="mt-6 mb-3 font-display text-xl font-medium">Your courses</h2>
      <Courses />
      <h2 className="mt-10 font-display text-xl font-medium">{ACCOUNT ? 'Your schoolwork' : 'Your accounts'}</h2>
      <div className="mt-1 divide-y divide-line">
        {ME ? <>
          <School kind="schoology" icon={NotebookPen} name="Schoology"><Work /></School>
          <School kind="powerschool" icon={GraduationCap} name="PowerSchool"><Grades /></School>
          <Google />
        </> : <DemoAccounts />}
      </div>
    </div>
  )
}
