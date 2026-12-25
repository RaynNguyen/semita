import { useId, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, ListVideo, X } from 'lucide-react'
import { channels } from './channels'
import { courseIds, courseName, dateOf, DAYS, dayOf, dot, fmtTime, insideOf, isoOf, LAST_DATE_DAY, ownName, sharedEcon, takenCourses, TODAY } from './data'
import { TopicPage } from './TopicPage'
import { apClass, apsFor, classes, courseFor, keyOf, knownIn, linkTo, makeTest, maps, markKnown, markUnknown, pace, planKeys, plannedFor, sessionTitle, statusAt, testsFor, topicOf, topicsOf, type Status, type Unit, type Video } from './topics'
import { DailyPlans } from './DailyPlans'
import { ACCOUNT } from './mode'
import { CourseDetails, courseLink } from './SchoolPage'
import { about } from './school'
import { getState, update, useStudy } from './state'
import { playlistLink, Previews, VideoPopup } from './Videos'
import { card, field, primary, quiet, small, title } from './ui'

const outside = { target: '_blank', rel: 'noreferrer' } as const
const keys = (ap: string, unit?: Unit) => (unit?.topics ?? topicsOf(ap)).map((t) => keyOf(ap, t.n))
const label: Record<Status, string> = { new: 'Not started', started: 'Started', known: 'Known' }
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
/** When Micro and Macro are one class, one page shows both. The two AP exams stay two. */
const econ = ['Microeconomics', 'Macroeconomics']
const short = (ap: string) => ap.replace('economics', '')

export function StatusDot({ status }: { status: Status }) {
  return <span role="img" aria-label={label[status]} title={label[status]} className={`grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] ${status === 'known' ? 'mark border-accent bg-accent text-on-accent' : status === 'started' ? 'mark border-accent' : 'border-edge'}`}>
    {status === 'known' ? <Check size={12} strokeWidth={3} /> : status === 'started' && <span className="size-2 rounded-full bg-accent" />}
  </span>
}

/** One small block for each topic. Height tells the state apart without colour: full known, half started, a baseline not started.
 *  A whole class is too many blocks to count on a narrow screen, so there they join into one shape. */
function Blocks({ all, unit }: { all: string[]; unit?: Unit }) {
  const study = useStudy()
  return (
    <div role="img" aria-label={`${knownIn(study, all)} of ${all.length} topics known, ${all.filter((k) => statusAt(study, k) === 'started').length} started`} className={`flex h-2 items-end ${unit ? 'gap-0.5' : 'gap-px max-[1180px]:gap-0 max-[1180px]:*:rounded-none'}`}>
      {all.map((k) => { const status = statusAt(study, k); return <span key={k} className={`mark flex-1 ${status === 'known' ? 'h-full rounded-[2px] bg-accent' : status === 'started' ? 'h-1/2 rounded-[1px] bg-accent' : 'h-0.5 bg-edge'}`} /> })}
    </div>
  )
}

export function Crumbs({ items }: { items: [string, string][] }) {
  return <nav aria-label="Where you are" className="flex items-center gap-1 text-sm text-muted phone:flex-wrap">{items.map(([name, href], i) => <span key={href} className="flex items-center gap-1">{i > 0 && <ChevronRight size={14} />}<a href={href} className="hover:text-ink hover:underline phone:flex phone:min-h-11 phone:min-w-11 phone:items-center">{name}</a></span>)}</nav>
}
export const classLink = (ap: string, more = '') => `#classes/${encodeURIComponent(ap)}${more}`

function ClassList() {
  const study = useStudy()
  const aps = classes(study)
  const [gone, setGone] = useState<{ ap: string; before: string[] } | null>(null)
  const top = sharedEcon(takenCourses(study.courses))
  const cards = top ? [...new Set([...aps.map((ap) => (econ.includes(ap) ? 'Economics' : ap)), 'Economics'])] : aps
  const others = courseIds.filter((id) => id !== top?.id && !apsFor(id).some((ap) => aps.includes(ap)))
  const taken = ACCOUNT ? courseIds.flatMap(apClass) : [] // removed in Courses & accounts, not here
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <div className="flex items-center justify-between gap-6 phone:flex-wrap phone:gap-3">
        <h1 className={title}>Classes</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-3"><a href="#plans" className={`${quiet} phone:flex phone:min-h-11 phone:items-center`}>Daily plans</a>
        <select aria-label="Add an AP class" value="" onChange={(e) => { update({ aps: [...aps, e.target.value] }); setGone(null) }} className={`${field} max-w-full px-3 py-2 font-medium`}>
          <option value="" disabled>Add an AP class</option>
          {Object.keys(channels).filter((ap) => !aps.includes(ap) && !(top && econ.includes(ap))).map((ap) => <option key={ap}>{ap}</option>)}
        </select></div>
      </div>
      {gone && <p role="status" className="mt-4 flex items-center gap-3 text-sm text-muted">AP {gone.ap} removed. <button key={gone.ap} autoFocus onClick={() => { update({ aps: gone.before }); setGone(null) }} className={small}>Undo</button></p>}
      {!cards.length && <p className="mt-6 text-muted">Add your AP classes to see their units and videos.</p>}
      <ul className="mt-6 grid grid-cols-2 gap-5 phone:grid-cols-[minmax(0,1fr)] phone:gap-3">
        {cards.map((ap) => {
          const both = top && ap === 'Economics' ? top : undefined, group = both ? econ : [ap]
          const course = both ? both.id : courseFor(ap), halves = course ? insideOf(course) : [], all = group.flatMap((x) => keys(x)), units = group.flatMap((x) => maps[x] ?? []).length
          return (
            <li key={ap} className="relative">
              <a href={classLink(ap)} className={`${card} block h-full min-h-[150px] p-6 hover:border-muted phone:min-h-0 phone:p-4`}>
                <span className="flex items-center gap-2.5 pr-8 text-2xl font-semibold tracking-tight"><span className={`mark size-2.5 rounded-full ${course ? dot[course] : 'bg-muted'}`} />{both ? courseName[both.id] : `AP ${ap}`}</span>
                {all.length ? <>
                  <span className="tnum mt-1 mb-6 block text-sm text-muted">{s(units, 'unit')} · {knownIn(study, all)} of {all.length} topics known{study.school && course && [course, ...halves].flatMap((id) => (study.grades?.[id] ? ` · ${halves.includes(id) ? (/micro/i.test(ownName[id]) ? 'Micro ' : 'Macro ') : ''}${study.grades[id]}` : [])).join('')}</span>
                  <Blocks all={all} />
                </> : <span className="mt-1 block text-sm text-muted">{channels[ap].length ? s(channels[ap].length, 'YouTube channel') : 'No channel worth recommending yet.'}</span>}
              </a>
              {!both && !taken.includes(ap) && <button aria-label={`Remove AP ${ap}`} onClick={() => { update({ aps: aps.filter((x) => x !== ap) }); setGone({ ap, before: aps }) }} className="absolute top-4 right-4 grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={16} /></button>}
            </li>
          )
        })}
        {others.map((id) => {
          const due = study.deadlines.filter((d) => d.course === id && !d.done).length
          return (
            <li key={id}>
              <a href={about(study, id) ? courseLink(id) : '#homework'} className={`${card} block h-full p-6 hover:border-muted phone:p-4`}>
                <span className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight"><span className={`mark size-2.5 shrink-0 rounded-full ${dot[id]}`} /><span className="min-w-0 break-words">{courseName[id]}</span></span>
                <span className="tnum mt-1 block text-sm text-muted">{[study.school && study.grades?.[id], due ? `${due} due in Homework` : 'Nothing due'].filter(Boolean).join(' · ')}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const dateName = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const TopicOptions = ({ ap }: { ap: string }) => maps[ap]!.map((u) => <optgroup key={u.n} label={`Unit ${u.n}`}>{u.topics.map((t) => <option key={t.n} value={t.n}>{t.n} {t.name}</option>)}</optgroup>)

function Tests({ ap, heading = 'Tests' }: { ap: string; heading?: string }) {
  const study = useStudy()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const tests = testsFor(study, ap)
  const add = (form: FormData) => {
    try {
      const day = dayOf(String(form.get('date')))
      update({ deadlines: [...getState().deadlines, makeTest(ap, String(form.get('from')), String(form.get('to')), day)] })
      setOpen(false); setError('')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <section aria-label={heading} className={`${card} p-6 phone:p-4`}>
      <div className="flex items-center justify-between"><h2 className="text-xl font-semibold tracking-tight">{heading}</h2><button aria-expanded={open} onClick={() => { setOpen(!open); setError('') }} className={small}>{open ? 'Cancel' : 'Add a test'}</button></div>
      {open && (
        <form onSubmit={(e) => { e.preventDefault(); add(new FormData(e.currentTarget)) }} onChange={() => setError('')} className="mt-4 grid grid-cols-[auto_1fr] items-center gap-2 text-sm">
          <label htmlFor={`${id}from`}>From</label><select id={`${id}from`} name="from" className={`${field} px-2 py-1.5`}><TopicOptions ap={ap} /></select>
          <label htmlFor={`${id}to`}>To</label><select id={`${id}to`} name="to" className={`${field} px-2 py-1.5`}><TopicOptions ap={ap} /></select>
          <label htmlFor={`${id}date`}>Date</label><input id={`${id}date`} name="date" type="date" required min={isoOf(TODAY + 1)} max={isoOf(LAST_DATE_DAY)} className={`${field} px-2 py-1.5`} />
          <button className={`${primary} col-start-2 w-fit`}>Add test</button>
          {error && <p role="alert" className="col-span-2 text-miss">{error}</p>}
        </form>
      )}
      {tests.map((t, i) => {
        const left = t.topics.filter((k) => statusAt(study, k) !== 'known')
        return (
          <div key={i} className="mt-4 border-t border-line pt-4 text-sm">
            <p className="flex justify-between gap-3"><span className="font-medium">{t.title}</span><span className="tnum shrink-0 text-muted">{dateName(t.day)}</span></p>
            <p className="tnum text-muted">{t.topics.length - left.length} of {t.topics.length} topics known</p>
            {left.length > 0 && <p className="mt-3">Still to learn</p>}
            <ul className="mt-1">{left.slice(0, 4).map((k) => <li key={k}><a href={linkTo(k)} className="block truncate py-1 text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11 phone:py-3">{sessionTitle(k)}</a></li>)}</ul>
            {left.length > 4 && <p className="tnum py-1 text-muted">and {left.length - 4} more</p>}
          </div>
        )
      })}
      {!tests.length && !open && <p className="mt-2 text-sm text-muted">No test yet.</p>}
    </section>
  )
}

function Channels({ ap, heading = 'YouTube channels' }: { ap: string; heading?: string }) {
  return (
    <section aria-label={heading} className={`${card} px-6 pt-6 pb-3 phone:px-4 phone:pt-4`}>
      <h2 className="text-xl font-semibold tracking-tight">{heading}</h2>
      {channels[ap].length ? (
        <ul className="mt-2 divide-y divide-line">
          {channels[ap].map(([name, handle, good]) => (
            <li key={handle}>
              <a href={`https://www.youtube.com/@${handle}`} {...outside} className="group flex items-center gap-4 py-3 text-sm">
                <span className="flex-1"><span className="block font-medium group-hover:underline">{name}</span><span className="block text-muted">{good}</span></span>
                <ArrowUpRight size={16} className="shrink-0 text-muted" aria-label="Opens YouTube" />
              </a>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 pb-3 text-sm text-muted">No channel worth recommending yet.</p>}
    </section>
  )
}

/** Units and topics to tick. Nothing changes until Save, because a finished topic gives its planned time back. */
function Finished({ ap, close }: { ap: string; close: (note?: string) => void }) {
  const [ticked, setTicked] = useState(() => new Set(keys(ap).filter((k) => statusAt(getState(), k) === 'known')))
  const [open, setOpen] = useState<number | null>(null)
  const tick = (own: string[], on: boolean) => { const next = new Set(ticked); for (const k of own) { if (on) next.add(k); else next.delete(k) } setTicked(next) }
  const save = () => {
    const before = getState(), was = (k: string) => statusAt(before, k) === 'known'
    const added = keys(ap).filter((k) => ticked.has(k) && !was(k)), removed = keys(ap).filter((k) => !ticked.has(k) && was(k))
    const known = { ...before, ...markKnown(before, added) }, freed = before.plan.length - known.plan.length
    update({ plan: known.plan, ...markUnknown(known, removed) })
    close(`Saved${freed ? `. ${s(freed, 'session')} removed from your week` : ''}`)
  }
  const box = 'size-5 shrink-0 accent-accent'
  return (
    <form aria-label="What have you finished?" onSubmit={(e) => { e.preventDefault(); save() }} className={card}>
      <h2 className="px-6 pt-5 pb-3 text-xl font-semibold tracking-tight phone:px-4">What have you finished?</h2>
      <ol className="divide-y divide-line border-y border-line">
        {maps[ap]!.map((u) => {
          const own = keys(ap, u), n = own.filter((k) => ticked.has(k)).length
          return (
            <li key={u.n}>
              <div className="flex items-center gap-3 px-6 phone:px-4">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3.5">
                  <input type="checkbox" autoFocus={u.n === 1} className={box} checked={n === own.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < own.length }} onChange={(e) => tick(own, e.target.checked)} />
                  <span className="font-medium"><span className="tnum text-muted">Unit {u.n}</span> {u.name}</span>
                </label>
                <button type="button" aria-expanded={open === u.n} aria-label={`Topics in unit ${u.n}`} onClick={() => setOpen(open === u.n ? null : u.n)} className="tnum flex min-h-11 shrink-0 items-center gap-1.5 text-sm text-muted hover:text-ink">{n} of {own.length}<ChevronDown size={16} className={open === u.n ? 'rotate-180' : ''} /></button>
              </div>
              {open === u.n && <ul className="pb-3 pl-14 phone:pl-12">{u.topics.map((t) => { const k = keyOf(ap, t.n); return (
                <li key={k}><label className="flex cursor-pointer items-center gap-3 py-2 pr-6 text-sm phone:min-h-11"><input type="checkbox" className={box} checked={ticked.has(k)} onChange={(e) => tick([k], e.target.checked)} /><span className="tnum w-8 shrink-0 text-muted">{t.n}</span>{t.name}</label></li>) })}</ul>}
            </li>
          )
        })}
      </ol>
      <div className="sticky bottom-0 flex justify-end gap-2 rounded-b-2xl bg-surface px-6 py-4 phone:px-4"><button type="button" onClick={() => close()} className={`${quiet} phone:min-h-11`}>Cancel</button><button className={`${primary} phone:min-h-11`}>Save</button></div>
    </form>
  )
}

/** One class, or Micro and Macro together when the student says they are one. */
function ClassPage({ aps }: { aps: string[] }) {
  const study = useStudy()
  const [ticking, setTicking] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const opener = useRef<HTMLButtonElement>(null)
  const [ap] = aps, two = aps.length > 1 ? sharedEcon(takenCourses(study.courses)) : undefined
  const name = two ? courseName[two.id] : `AP ${ap}`, course = two ? two.id : courseFor(ap)
  const of = (x: string) => (two ? `${short(x)} ` : '')
  if (!maps[ap]) return (
    <div className="mx-auto max-w-[820px] px-8 pt-6 pb-8 phone:px-4 phone:pt-4"><Crumbs items={[['Classes', '#classes']]} /><h1 className={`mt-1 mb-6 ${title}`}>AP {ap}</h1><Channels ap={ap} /></div>
  )
  const status = aps.map((x) => {
    const where = pace(study, x)
    return where ? of(x) + ([where.behind && `${s(where.behind, 'topic')} to catch up`, where.ahead && `${s(where.ahead, 'topic')} ahead of class`].filter(Boolean).join(' · ') || (two ? 'level with your class' : 'Level with your class')) : null
  }).filter(Boolean).join(' · ') || 'Choose where your class is to see if you are ahead.'
  const rows = aps.flatMap((x) => maps[x]!.map((u) => ({ ap: x, u, key: keyOf(x, String(u.n)) })))
  // Semester 1 ends after Macro 2 until the student picks another place.
  const picked = rows.findIndex((r) => r.key === two?.second)
  const second = picked > 0 ? picked : rows.findIndex((r) => r.key === 'Macroeconomics 3')
  const unitList = (list: typeof rows) => (
    <ol className={`${card} divide-y divide-line`}>
      {list.map(({ ap: x, u, key }) => {
        const here = study.markers?.[x]
        return (
          <li key={key}>
            <a href={classLink(x, `/${u.n}`)} className="group grid grid-cols-[36px_1fr_190px_16px] min-[1000px]:max-[1180px]:grid-cols-[36px_minmax(0,1fr)_110px_16px] items-center gap-4 px-6 py-4 phone:grid-cols-[28px_minmax(0,1fr)_16px] phone:gap-x-3 phone:gap-y-2 phone:px-4">
              <span className="tnum text-2xl font-semibold tracking-tight text-muted">{u.n}</span>
              <span><span className="block font-medium group-hover:underline">{u.name}</span>{two && <span className="block text-sm text-muted">{short(x)}</span>}{here?.startsWith(`${u.n}.`) && <span className="block text-sm text-accent">Your class is here</span>}</span>
              <span className="phone:col-start-2 phone:row-start-2"><Blocks all={keys(x, u)} unit={u} /><span className="tnum mt-1.5 block text-xs text-muted">{knownIn(study, keys(x, u))} of {u.topics.length} known</span></span>
              <ChevronRight size={16} className="text-muted phone:col-start-3 phone:row-start-1" />
            </a>
          </li>
        )
      })}
    </ol>
  )
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-2">
      <Crumbs items={[['Classes', '#classes']]} />
      <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 phone:flex-nowrap phone:flex-col phone:items-stretch phone:gap-3">
        <div>
          <h1 className={title}>{name}</h1>
          <p role="status" className="tnum text-sm text-muted">{status}{note && ` · ${note}`}</p>
        </div>
        <div className={`flex items-center gap-4 phone:flex-col phone:items-stretch phone:gap-3 ${two ? 'flex-wrap' : 'shrink-0'}`}>
          {course && about(study, course) && <a href={courseLink(course)} className={`${quiet} text-center`}>Grades and work</a>}
          {aps.map((x) => (
            <div key={x} className={two ? 'flex items-center gap-4 phone:flex-col phone:items-stretch phone:gap-3' : 'contents'}>
              <button aria-expanded={ticking === x} onClick={(e) => { opener.current = e.currentTarget; setTicking(ticking === x ? null : x); setNote('') }} className={`${quiet} phone:min-h-11`}>Add what I’ve finished{two && ` in ${short(x)}`}</button>
              <label className="flex items-center gap-2 text-sm phone:flex-col phone:items-stretch phone:gap-1">My {of(x)}class is on
                <select value={study.markers?.[x] ?? ''} onChange={(e) => update({ markers: { ...study.markers, [x]: e.target.value } })} className={`${field} w-[280px] px-3 py-2 font-medium phone:w-full`}>
                  <option value="" disabled>Choose a topic</option><TopicOptions ap={x} />
                </select>
              </label>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start gap-5 phone:grid-cols-[minmax(0,1fr)]">
        {ticking ? <Finished key={ticking} ap={ticking} close={(said = '') => { setTicking(null); setNote(said); opener.current?.focus() }} /> : !two ? unitList(rows) : (
          <div className="space-y-5">
            <section>
              <h2 className="mb-3 text-xl font-semibold tracking-tight">Semester 1</h2>
              {unitList(rows.slice(0, second))}
            </section>
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold tracking-tight">Semester 2</h2>
                <label className="flex items-center gap-2 text-sm">Starts at
                  <select value={rows[second].key} onChange={(e) => update({ courses: takenCourses(getState().courses).map((c) => (c.id === two.id ? { ...c, second: e.target.value } : c)) })} className={`${field} px-3 py-2 font-medium phone:min-h-11`}>
                    {rows.slice(1).map((r) => <option key={r.key} value={r.key}>{short(r.ap)} unit {r.u.n}</option>)}
                  </select>
                </label>
              </div>
              {unitList(rows.slice(second))}
            </section>
          </div>
        )}
        <div className="space-y-5">
          {aps.map((x) => <Tests key={x} ap={x} heading={two ? `${short(x)} tests` : undefined} />)}
          {aps.map((x) => <Channels key={x} ap={x} heading={two ? `${short(x)} YouTube channels` : undefined} />)}
          {aps.map((x) => <a key={x} href={`https://apcentral.collegeboard.org/courses/ap-${x.toLowerCase()}/exam/past-exam-questions`} {...outside} className={`${card} flex items-center justify-between px-6 py-4 text-sm font-medium hover:underline phone:gap-3 phone:px-4`}>{of(x)}{two ? 'past' : 'Past'} exam questions from College Board<ArrowUpRight size={16} className="text-muted" aria-label="Opens College Board" /></a>)}
        </div>
      </div>
    </div>
  )
}

/** One button for each teacher; a topic split into parts opens at the first. */
function Watch({ topicKey, videos, play }: { topicKey: string; videos: Video[]; play: (v: Video) => void }) {
  const chip = 'tnum rounded-full border border-line px-3 py-1 text-sm whitespace-nowrap hover:border-accent hover:text-accent phone:flex phone:min-h-11 phone:items-center phone:gap-1 phone:px-2.5 phone:text-xs'
  return <div className="flex w-[400px] shrink-0 flex-wrap gap-2 min-[1000px]:max-[1180px]:w-52 phone:order-1 phone:w-full">{[...new Set(videos.map((v) => v.by))].map((by) => {
    const own = videos.filter((v) => v.by === by), [first] = own, min = own.reduce((sum, v) => sum + v.min, 0)
    const props = { title: first.title, className: chip, 'aria-label': `${by} ${min} min: watch ${topicOf(topicKey)!.name}${first.away ? ', opens YouTube' : ''}` }
    const text = <>{by} <span className="text-muted">{min} min{first.away && ' ↗'}</span></>
    return first.away ? <a key={by} href={`https://www.youtube.com/watch?v=${first.id}`} {...outside} {...props}>{text}</a> : <button key={by} onClick={() => play(first)} {...props}>{text}</button>
  })}</div>
}

function UnitPage({ ap, unit }: { ap: string; unit: Unit }) {
  const study = useStudy()
  const top = sharedEcon(takenCourses(study.courses))
  const [note, setNote] = useState('')
  const [shown, setOpen] = useState<string | null>(null) // the topic whose previews are shown
  const [playing, setPlaying] = useState<{ t: Unit['topics'][number]; video: Video } | null>(null)
  const teachers = [...new Set(unit.topics.flatMap((t) => t.videos.map((v) => v.by)))].map((by) => ({ by, own: [...new Map(unit.topics.flatMap((t) => t.videos.filter((v) => v.by === by).map((v) => [v.id, v] as const))).values()] })).filter(({ own }) => own.length > 1)
  const all = keys(ap, unit)
  const todo = all.filter((k) => statusAt(study, k) !== 'known')
  const open = todo.filter((k) => !plannedFor(study, k))
  const plan = () => {
    const state = getState()
    const { plan, later, added } = planKeys(state, ap, open)
    update({ later, ...(added && { plan }) })
    setNote(added === open.length ? `${s(added, 'session')} planned.` : added ? `${added} of ${open.length} fit this week. The rest wait for next week.` : 'This week is full. These wait for next week, and nothing was moved.')
  }
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-2">
      <Crumbs items={[['Classes', '#classes'], top && econ.includes(ap) ? [courseName[top.id], classLink('Economics')] : [`AP ${ap}`, classLink(ap)]]} />
      <div className="mt-1 flex items-end justify-between gap-6 phone:flex-col phone:items-stretch phone:gap-3">
        <div>
          <h1 className={`${title} leading-tight`}>Unit {unit.n}: {unit.name}</h1>
          <p role="status" className="tnum text-sm text-muted">{knownIn(study, all)} of {all.length} known{note && ` · ${note}`}</p>
        </div>
        <div className="flex shrink-0 gap-2 phone:flex-wrap">
          {todo.length > 0 && <button onClick={() => { const next = markKnown(getState(), todo), freed = study.plan.length - next.plan.length; update(next); setNote(freed ? `${s(freed, 'session')} removed from your week.` : '') }} className={quiet}>I know this unit</button>}
          <button disabled={!open.length} onClick={plan} className={primary}>{todo.length && !open.length ? 'Unit planned' : open.length < todo.length ? 'Plan the rest' : 'Plan this unit'}</button>
        </div>
      </div>
      <ol className={`${card} mt-6 divide-y divide-line`}>
        {unit.topics.map((t) => {
          const key = keyOf(ap, t.n), session = plannedFor(study, key)
          return (
            <li key={t.n} className="flex flex-wrap items-center gap-4 px-6 py-3.5 phone:gap-x-3 phone:gap-y-2 phone:px-4">
              <StatusDot status={statusAt(study, key)} />
              <a href={linkTo(key)} className="group flex min-w-0 flex-1 gap-3 phone:min-h-11 phone:items-center phone:gap-2"><span className="tnum w-9 shrink-0 text-muted phone:w-7">{t.n}</span><span className="font-medium group-hover:underline">{t.name}{study.markers?.[ap] === t.n && <span className="block text-sm font-normal text-accent">Your class is here</span>}</span></a>
              <span className="tnum w-20 shrink-0 text-sm phone:order-1 phone:-mt-3 phone:w-full phone:pl-17 phone:empty:hidden">{session && <a href="#plan" className="text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:inline-flex phone:min-h-11 phone:items-center">{DAYS[session.day]} {fmtTime(session.start)}</a>}{!session && statusAt(study, key) !== 'known' && study.later?.includes(key) && <span className="text-muted">Next week</span>}</span>
              <div className="flex shrink-0 items-center gap-2 phone:contents"><Watch topicKey={key} videos={t.videos} play={(video) => setPlaying({ t, video })} />
              <button aria-expanded={shown === key} aria-label={`Preview videos for ${t.n}`} title="Preview the videos" onClick={() => setOpen(shown === key ? null : key)} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink phone:size-11"><ChevronDown size={18} className={shown === key ? 'rotate-180' : ''} /></button></div>
              {shown === key && <Previews videos={t.videos} play={(video) => setPlaying({ t, video })} />}
            </li>
          )
        })}
      </ol>
      {playing && <VideoPopup title={sessionTitle(keyOf(ap, playing.t.n))} videos={playing.t.videos} first={playing.video} link={linkTo(keyOf(ap, playing.t.n))} close={() => setPlaying(null)} />}
      <div className="mt-5 flex flex-wrap gap-3 phone:flex-col">
        {teachers.map(({ by, own }) => <a key={by} href={playlistLink(own)} {...outside} className={`${small} tnum flex items-center gap-2 phone:min-h-11`}><ListVideo size={16} className="text-accent" />Unit playlist · {by} · {s(own.length, 'video')}<ArrowUpRight size={16} className="ml-auto text-muted" aria-label="Opens YouTube" /></a>)}
        <a href={`https://www.youtube.com/watch?v=${unit.review.id}`} {...outside} title={unit.review.title} className={`${small} tnum flex items-center gap-2 phone:min-h-11 phone:justify-between`}>Whole unit in {unit.review.min} min · {unit.review.by}<ArrowUpRight size={16} className="text-muted" aria-label="Opens YouTube" /></a>
        <a href={unit.khan} {...outside} className={`${small} flex items-center gap-2 phone:min-h-11 phone:justify-between`}>Practice on Khan Academy<ArrowUpRight size={16} className="text-muted" aria-label="Opens Khan Academy" /></a>
      </div>
    </div>
  )
}

/** #classes, #classes/Chemistry, /6, /6.4 and /6.4/video. A path that names nothing goes to the closest page above it. */
export function Classes({ path }: { path: string[] }) {
  const top = sharedEcon(takenCourses(useStudy().courses))
  if (path[0] === 'plans') return <DailyPlans />
  const own = path[0] === 'course' && courseIds.find((id) => id === path[1])
  if (own) return <CourseDetails id={own} />
  const ap = Object.keys(channels).find((x) => encodeURIComponent(x) === path[0] || x === path[0]), at = path[1] ?? ''
  if (!ap) return top && path[0] === 'Economics' ? <ClassPage aps={econ} /> : <ClassList />
  const unit = maps[ap]?.find((u) => String(u.n) === at.split('.')[0])
  if (!unit) return top && econ.includes(ap) ? <ClassPage aps={econ} /> : <ClassPage key={ap} aps={[ap]} />
  const topic = unit.topics.find((t) => t.n === at)
  return topic ? <TopicPage key={at} ap={ap} unit={unit} topic={topic} video={path[2]} /> : <UnitPage ap={ap} unit={unit} />
}
