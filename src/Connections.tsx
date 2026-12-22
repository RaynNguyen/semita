import { type ReactNode, useState } from 'react'
import { CalendarDays, GraduationCap, type LucideIcon, NotebookPen } from 'lucide-react'
import { readGrades, tableRows } from './connect/grades'
import type { Assignment } from './connect/imports'
import { disconnect, type Kind, sync, useConnections } from './links'
import { courseIds, courseName, dateOf, dayOf, dot, LAST_DATE_DAY, TODAY, type Course } from './data'
import { getState, update, useStudy } from './state'
import { courseOf, syncSchoology } from './sync'

const quiet = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium disabled:opacity-40'
const primary = 'rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-40'
const field = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm'
const dateName = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

function Row({ icon: Icon, name, status, error, actions, children }: { icon: LucideIcon; name: string; status: ReactNode; error?: string; actions: ReactNode; children?: ReactNode }) {
  return (
    <section aria-label={name} className="py-5">
      <div className="flex items-center gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-wash text-accent"><Icon size={19} strokeWidth={1.75} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-medium">{name}</h2>
          <p role="status" className="tnum text-sm text-muted">{status}</p>
        </div>
        <div className="flex shrink-0 gap-2">{actions}</div>
      </div>
      {error && <p role="alert" className="mt-3 ml-14 text-sm text-miss">{error}</p>}
      {children && <div className="mt-4 ml-14">{children}</div>}
    </section>
  )
}

function Link({ kind, icon, name, what, steps, children }: { kind: Kind; icon: LucideIcon; name: string; what: string; steps: ReactNode[]; children?: ReactNode }) {
  const { on, busy, at, error, note } = useConnections()[kind]
  const [open, setOpen] = useState(false)
  const time = at?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return (
    <Row icon={icon} name={name} error={error}
      status={busy ? 'Checking…' : on ? [at ? `Updated ${time}.` : 'Connected, not updated yet.', !error && note].filter(Boolean).join(' ') : what}
      actions={on ? <>
        <button disabled={busy} onClick={() => sync(kind)} className={quiet}>Update</button>
        <button disabled={busy} onClick={() => disconnect(kind)} className={quiet}>Disconnect</button>
      </> : <button aria-expanded={open} onClick={() => setOpen(!open)} className={open ? quiet : primary}>{open ? 'Cancel' : 'Connect'}</button>}>
      {!on && open ? (
        <form onSubmit={(e) => { e.preventDefault(); void sync(kind, String(new FormData(e.currentTarget).get('link'))) }}>
          <ol className="list-decimal space-y-1 pl-4 text-sm">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <div className="mt-4 flex gap-2">
            {/* Hidden like a password: the link opens the calendar for anyone who sees it. */}
            <input name="link" type="password" required autoFocus autoComplete="off" aria-label={`${name} link`} placeholder="Paste the link" className={field} />
            <button disabled={busy} className={`${primary} shrink-0`}>{busy ? 'Checking…' : 'Connect'}</button>
          </div>
          <p className="mt-2 text-sm text-muted">The link is private. Semita keeps it on this Mac.</p>
        </form>
      ) : on && children}
    </Row>
  )
}

function Work() {
  const study = useStudy()
  const items = useConnections().work.map((x) => ({ x, day: dayOf(x.dueDate), course: courseOf(study, x) }))
    .filter(({ day, course }) => day >= TODAY && day <= LAST_DATE_DAY && course !== 'skip').sort((a, b) => a.day - b.day)
  const pick = ({ course }: Assignment, choice: Course | 'skip') => {
    const picks = { ...study.picks, [course]: choice }
    update({ picks, deadlines: syncSchoology({ ...getState(), picks }, items.map((i) => i.x)) })
  }
  if (!items.length) return <p className="text-sm text-muted">Nothing due yet. New work shows up here.</p>
  return (
    <ul aria-label="Due in Schoology" className="divide-y divide-line">
      {items.map(({ x, day, course }) => (
        <li key={x.uid} className="flex items-center gap-3 py-2 text-sm">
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

function PowerSchool() {
  const { grades } = useStudy()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const read = (html: string) => {
    const found = readGrades(tableRows(html))
    setNote(''); setError('')
    if (!found.courses) return setError('No grades table in that. Copy the whole Grades and Attendance page.')
    if (!Object.keys(found.grades).length) return setNote(`Read ${found.courses} courses. PowerSchool has no grades posted yet.`)
    update({ grades: found.grades }); setOpen(false)
  }
  const list = courseIds.filter((id) => grades?.[id])
  return (
    <Row icon={GraduationCap} name="PowerSchool" error={error} status={note || (list.length ? 'Pasted grades. Paste again to update.' : 'Your grades, pasted from the page.')}
      actions={<>
        <button aria-expanded={open} onClick={() => setOpen(!open)} className={open || list.length ? quiet : primary}>{open ? 'Cancel' : 'Paste grades'}</button>
        {list.length > 0 && <button onClick={() => update({ grades: undefined })} className={quiet}>Remove</button>}
      </>}>
      {open ? <>
        <ol className="list-decimal space-y-1 pl-4 text-sm">
          <li>Sign in to PowerSchool and open Grades and Attendance.</li>
          <li>Press Command-A, then Command-C.</li>
          <li>Click the box below and press Command-V.</li>
        </ol>
        <textarea autoFocus readOnly rows={2} aria-label="Paste the PowerSchool page" placeholder="Paste here" className={`${field} mt-4 resize-none`}
          onPaste={(e) => { e.preventDefault(); read(e.clipboardData.getData('text/html')) }} />
        <p className="mt-2 text-sm text-muted">Only courses and grades are kept. Semita never sees your password.</p>
      </> : list.length > 0 && (
        <ul className="divide-y divide-line text-sm">{list.map((id) => <li key={id} className="flex items-center gap-3 py-2"><span className={`size-2 rounded-full ${dot[id]}`} /><span className="flex-1">{courseName[id]}</span><span className="tnum">{grades![id]}</span></li>)}</ul>
      )}
    </Row>
  )
}

export function Connections() {
  return (
    <div className="max-w-[820px] px-8 pt-6 pb-10">
      <h1 className="font-display text-[30px] font-medium">Connections</h1>
      <div className="mt-4 divide-y divide-line">
        <Link kind="schoology" icon={NotebookPen} name="Schoology" what="Due dates for your classes." steps={[
          'In Schoology, open Settings from the menu under your name.', 'Find Share Your Schoology Calendar and turn it on.', 'Copy the iCal link and paste it here.']}><Work /></Link>
        <Link kind="google" icon={CalendarDays} name="Google Calendar" what="Semita plans around your events. It cannot change them." steps={[
          'On a computer, open Google Calendar, then Settings.', 'Under Settings for my calendars, choose your calendar.', 'Under Integrate calendar, copy Secret address in iCal format.', 'If it is missing, your school has turned it off. Try your personal account.']} />
        <PowerSchool />
      </div>
    </div>
  )
}
