import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Mail, Plus } from 'lucide-react'
import { aiReady, readEmail, replayed } from './ai/client'
import type { EmailChange } from './ai/types'
import { applyEmail, findDeadline, isUnit4Test, problems } from './applyEmail'
import { courseId, courseIds, courseName, dateOf, dayOf, DAYS, dot, GOAL, isoOf, LAST_DATE_DAY, ME, TODAY, type Course } from './data'
import { emails as samples, type Email } from './emails'
import { bringUp, usePhone } from './phone'
import { PlanTime } from './PlanTime'
import { update, useStudy } from './state'
import type { Snapshot } from './store'
import { card, field, primary, quiet, title as heading, pageGrid } from './ui'

const emails = ME ? [] : samples
const input = `${field} mt-1 w-full px-3 py-2`
const dateName = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const blank: EmailChange = { kind: 'new', title: '', course: null, date: null, quote: '' }
type Undo = { key: string; patch: Partial<Snapshot> } | null
type Shared = { undo: Undo; setUndo: (u: Undo) => void }

function Marked({ text, quotes }: { text: string; quotes: string[] }) {
  const patterns = quotes.filter((q) => q.trim()).map((q) => q.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/["'“”‘’]/g, '["\'“”‘’]')).join('\\s+'))
  // Split on a captured group: every odd part is a quote.
  const parts = patterns.length ? text.split(new RegExp(`(${patterns.join('|')})`)) : [text]
  return <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{parts.map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-accent-wash box-decoration-clone px-0.5 py-0.5 text-ink underline decoration-accent decoration-2 underline-offset-4">{part}</mark> : part))}</p>
}

function Change({ change, set, id, undo, setUndo }: { change: EmailChange; set: (c: EmailChange) => void; id: string } & Shared) {
  const study = useStudy()
  const [applied, setApplied] = useState('')
  const [undone, setUndone] = useState(false) // the Undo button leaves the page, so the keyboard goes to the button that is back
  const { kind, course, date } = change
  const test = isUnit4Test(change)
  const old = findDeadline(study, change)
  const title = test ? GOAL.test : (kind !== 'new' && old?.title) || change.title
  const day = date ? dayOf(date) : NaN
  const past = day < TODAY || day > LAST_DATE_DAY
  const patch = past ? {} : applyEmail(study, change)
  const next = { ...study, ...patch }
  const moves = next.plan.flatMap((s) => {
    const was = study.plan.find((x) => x.id === s.id)!
    return s.day !== was.day || s.start !== was.start || s.dur !== was.dur ? [{ ...s, was }] : []
  })
  const issues = patch.plan ? problems(next) : []
  const from = test ? study.testDay : old?.day
  const missing = !course || !change.title.trim() || (kind !== 'cancelled' && Number.isNaN(day))
  const nothing = !missing && !past && !Object.keys(patch).length
  const sentence = kind === 'cancelled' ? `${title} is cancelled` : Number.isNaN(day) ? title : `${title} ${kind === 'moved' || test ? 'moves to' : 'is due'} ${dateName(day)}`

  if (applied) return (
    <div className={`${card} p-5`} role="status">
      <p className="flex items-center gap-2 font-medium text-ok"><Check size={17} strokeWidth={1.75} /> {applied}</p>
      {kind !== 'cancelled' && !test && old && <p className="mt-4"><PlanTime deadline={old} /></p>}
      <div className="mt-4 flex gap-2">
        <button autoFocus className={primary} onClick={() => { location.hash = '#plan' }}>See your week</button>
        {undo?.key === id && <button className={quiet} onClick={() => { update(undo.patch); setUndo(null); setApplied(''); setUndone(true) }}>Undo</button>}
      </div>
    </div>
  )

  const confirm = () => {
    const { plan, deadlines, testDay, picks } = study
    setUndo({ key: id, patch: { plan, deadlines, testDay, picks } })
    setApplied(sentence + (patch.deadlines ? '. Homework lists it.' : ''))
    update(patch)
  }
  return (
    <div className={`${card} p-5`}>
      {change.quote ? <h3 className="text-xl leading-snug font-semibold tracking-tight">{sentence}</h3> : (
        <label className="block text-sm text-muted">What is due?<input autoFocus value={change.title} onChange={(e) => set({ ...change, title: e.target.value })} className={`${input} text-ink`} /></label>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 phone:grid-cols-[minmax(0,1fr)]">
        <label className="text-sm text-muted">Course
          <select value={course ?? ''} onChange={(e) => set({ ...change, course: (e.target.value || null) as Course | null })} className={`${input} ${course ? 'text-ink' : 'border-accent!'}`}>
            <option value="">Choose</option>
            {courseIds.map((k) => <option key={k} value={k}>{courseName[k]}</option>)}
          </select>
        </label>
        {kind !== 'cancelled' && (
          <label className="text-sm text-muted">Date
            <input type="date" min={isoOf(TODAY)} value={date ?? ''} onChange={(e) => set({ ...change, date: e.target.value || null })} className={`${input} ${date ? 'text-ink' : 'border-accent!'}`} />
          </label>
        )}
      </div>

      {past && <p role="alert" className="mt-4 text-sm text-miss">{day < TODAY ? 'That date has already passed.' : 'Pick a date within a year.'}</p>}
      {nothing && <p role="status" className="mt-4 text-sm text-muted">{kind !== 'cancelled' ? 'Your week already has this.' : test ? 'Semita plans around this test, so it cannot be removed. Give it a new date when you know it.' : 'Nothing in your week matches this.'}</p>}
      {!missing && !past && !nothing && from !== undefined && kind !== 'cancelled' && (
        <p className="tnum mt-4 flex items-center gap-2 text-sm"><span className="sr-only">from </span><span className="text-muted line-through">{dateName(from)}</span><ArrowRight size={16} strokeWidth={1.75} className="text-muted" /><span className="sr-only"> to </span>{dateName(day)}</p>
      )}
      {kind === 'cancelled' && !missing && !past && !nothing && old && <p className="tnum mt-4 text-sm">{old.title}, <span className="line-through">{dateName(old.day)}</span></p>}
      {!missing && kind === 'moved' && !nothing && from === undefined && <p className="mt-4 text-sm text-muted">This was not in your week yet, so it is added.</p>}

      {patch.plan && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="tnum text-sm font-medium">{moves.length === 1 ? '1 session changes' : `${moves.length} sessions change`}</p>
          <ul className="mt-2 space-y-1.5">
            {moves.map((s) => (
              <li key={s.id} className="tnum flex items-center gap-1.5 text-sm phone:gap-2">
                <span className={`mark size-2 shrink-0 rounded-full ${dot[s.course]}`} />
                <span className="min-w-0 flex-1"><span className="sr-only">{courseName[s.course]}: </span>{s.title}{s.dur !== s.was.dur && <span className="text-muted"> · {s.was.dur} to {s.dur} min</span>}</span>
                <span className="flex items-center gap-1 text-muted"><span className="sr-only">from </span>{DAYS[s.was.day] ?? 'No slot'}<ArrowRight size={14} strokeWidth={1.75} /><span className="sr-only"> to </span><span className="text-ink">{DAYS[s.day] ?? 'No slot'}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {issues.length > 0 && <ul role="alert" className="mt-4 space-y-1 rounded-lg bg-miss-wash px-3 py-2.5 text-sm text-miss">{issues.map((x) => <li key={x}>{x}</li>)}</ul>}
      <button autoFocus={undone} disabled={missing || past || nothing} onClick={confirm} className={`${primary} mt-5 w-full`}>
        {kind === 'cancelled' ? 'Remove it' : test ? 'Move the test' : kind === 'moved' && old ? 'Move it' : 'Add to my week'}{issues.length > 0 && ' anyway'}
      </button>
    </div>
  )
}

function Reader({ email, onRead, ...shared }: { email: Email; onRead: () => void } & Shared) {
  const own = !email.body
  const [body, setBody] = useState(email.body)
  const [changes, setChanges] = useState<EmailChange[] | null>(null)
  const [read, setRead] = useState(0) // a new reading starts fresh cards
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const result = useRef<HTMLElement>(null)
  const phone = usePhone()
  const show = (c: EmailChange[] | null) => { setChanges(c); setRead((n) => n + 1) }
  useEffect(() => { // the button that was pressed is disabled while reading, so focus would be lost
    if (!read || !result.current) return
    if (!result.current.contains(document.activeElement)) result.current.focus({ preventScroll: true })
    if (phone) bringUp(result.current)
    else if (matchMedia('(width < 1280px)').matches) result.current.scrollIntoView({ block: 'nearest' }) // the result is under the email here
  }, [read]) // eslint-disable-line react-hooks/exhaustive-deps
  const run = async () => {
    setBusy(true); setError(''); show(null)
    try { show((await readEmail(body)).map((c) => ({ ...c, course: c.course ?? courseId(email.from) }))) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    setBusy(false); onRead()
  }
  return (
    <div className="grid h-full grid-cols-9 items-stretch gap-5 max-[1280px]:flex max-[1280px]:h-auto max-[1280px]:flex-col max-[1280px]:gap-4">
      <section className={`${card} min-w-0 flex-1 p-8 phone:p-4 ${changes ? 'col-span-5' : 'col-span-9'}`}>
        <h2 className="text-2xl font-semibold tracking-tight">{email.subject}</h2>
        {!own && <p className="mt-1 text-sm text-muted">{email.from}</p>}
        <div className="mt-6 max-w-[680px]">
          {own && !changes?.length
            ? <textarea aria-label="Email text" rows={12} disabled={busy} value={body} onChange={(e) => { setBody(e.target.value); setChanges(null) }} className={`${field} w-full resize-y px-3 py-2 text-[15px] leading-relaxed`} />
            : <Marked text={body} quotes={changes?.map((c) => c.quote) ?? []} />}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button disabled={busy || !body.trim()} onClick={run} className={changes ? quiet : primary}>{busy ? 'Reading…' : changes ? 'Read again' : 'Read this email'}</button>
          {own && !!changes?.length && <button onClick={() => show(null)} className={quiet}>Edit text</button>}
          <button disabled={busy} onClick={() => show([blank])} className={quiet}>Add it myself</button>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-miss">{error} You can still add it yourself.</p>}
      </section>
      {changes && (
        <section ref={result} tabIndex={-1} aria-label="What this email changes" className="scroll-mt-4 col-span-4 space-y-4">
          {replayed.has(body) && <p className="text-sm text-muted">Recorded answer from Ministral 3 14B.</p>}
          {!changes.length && <p className={`${card} p-5 text-xl font-semibold tracking-tight`}>No schoolwork found</p>}
          {changes.map((c, i) => <Change key={`${read}-${i}`} id={`${email.id}-${read}-${i}`} change={c} set={(n) => setChanges(changes.map((x, j) => (j === i ? n : x)))} {...shared} />)}
        </section>
      )}
    </div>
  )
}

const pasted: Email = { id: 'own', from: 'Paste an email', subject: 'Your own email', body: '' }

export function Inbox() {
  const [open, setOpen] = useState((emails[0] ?? pasted).id)
  const [undo, setUndo] = useState<Undo>(null)
  const phone = usePhone()
  const show = (id: string) => { setOpen(id); if (phone) requestAnimationFrame(() => bringUp(document.getElementById(`mail-${id}`))) }
  const [ai, setAi] = useState<boolean | null>(null)
  const check = () => { aiReady().then(setAi, () => setAi(false)) }
  useEffect(check, [])
  return (
    <div className="flex min-h-full flex-col px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <h1 className={heading}>Inbox</h1>
      <p className="mt-1 text-sm text-muted">{ME ? 'Paste a school email.' : 'Sample emails.'} Gmail is not connected.</p>
      {ai === false && <p role="status" className="mt-4 rounded-lg bg-surface-2 px-4 py-2.5 text-sm">{ME ? 'The AI on this Mac is off, so it cannot read emails now. You can still add a change yourself.' : 'Recorded answers from Ministral 3 14B, an open AI model that runs on your own Mac. For your own email, add the change yourself.'}</p>}
      <div className={`${pageGrid} mt-6 flex-1 phone:gap-4`}>
        <ul className="col-span-4 space-y-1 min-[1280px]:col-span-3">
          {[...emails, pasted].map((e) => (
            <li key={e.id}>
              <button onClick={() => show(e.id)} aria-current={open === e.id || undefined} className={`flex w-full gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm ${open === e.id ? 'bg-surface-2 font-semibold text-ink' : 'hover:bg-surface-2'}`}>
                {e.body ? <Mail size={17} strokeWidth={1.75} className="mt-px shrink-0" /> : <Plus size={17} strokeWidth={1.75} className="mt-px shrink-0" />}
                <span className="min-w-0"><span className={`block ${open === e.id ? 'font-semibold' : 'font-medium'}`}>{e.from}</span>{e.body && <span className={`block truncate ${open === e.id ? '' : 'text-muted'}`}>{e.subject}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
        {/* Every email stays mounted, so a slow reading survives opening another one. */}
        {[...emails, pasted].map((e) => <div key={e.id} id={`mail-${e.id}`} hidden={open !== e.id} className="col-span-8 min-w-0 flex-1 min-[1280px]:col-span-9"><Reader email={e} onRead={check} undo={undo} setUndo={setUndo} /></div>)}
      </div>
    </div>
  )
}
