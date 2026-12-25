import { useState } from 'react'
import { Download, ExternalLink, GraduationCap, NotebookPen, Puzzle } from 'lucide-react'
import { Crumbs } from './Classes'
import { Row } from './Connections'
import { courseIds, courseName, dot, type Course } from './data'
import { GradeHistory } from './GradeHistory'
import { Notice } from './Notice'
import { about, accept, adopt, disconnectSchool, otherSignIn, plainName, sites, siteName, stranger, toAdd, unasked, unplaced, useSchool, type Choice, type Read, type Site, type Unplaced, type Work } from './school'
import { useStudy } from './state'
import type { Snapshot } from './store'
import { card, field, primary, quiet, title, pageGrid, pageRows } from './ui'

const outside = { target: '_blank', rel: 'noreferrer' } as const
const icons = { schoology: NotebookPen, powerschool: GraduationCap }
export const courseLink = (id: Course) => `#classes/course/${id}`
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const dateTime = (at: number) => { const d = new Date(at); return d.toLocaleString('en-US', { ...(d.toDateString() !== new Date().toDateString() && { month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit' }) }
const date = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** For a student without the extension. */
export function GetExtension() {
  const [open, setOpen] = useState(false)
  return (
    <Row icon={Puzzle} name="Semita extension" status="Brings in courses, grades and due dates from Schoology and PowerSchool. For Chrome on a computer."
      actions={<button aria-expanded={open} onClick={() => setOpen(!open)} className={open ? quiet : primary}>{open ? 'Close' : 'Set up'}</button>}>
      {open && <>
        <ol className="list-decimal space-y-2 pl-4 text-sm">
          <li><a href="/semita-extension.zip" download className="inline-flex items-center gap-1.5 font-medium text-accent underline underline-offset-4"><Download size={14} />Download the extension</a>, then open the file to unzip it. Keep the folder.</li>
          <li>In Chrome, go to <code>chrome://extensions</code> and turn on Developer mode.</li>
          <li>Press Load unpacked and choose the semita-extension folder.</li>
          <li>Open PowerSchool and sign in. Press the Semita button in the toolbar, under the puzzle piece, then Connect this site.</li>
          <li>Do the same in Schoology.</li>
        </ol>
        <button onClick={() => location.reload()} className={`${primary} mt-4`}>I did this</button>
        <p className="mt-3 text-sm text-muted">Ask your school first. PowerSchool’s terms limit tools that read its pages. Your phone shows the same week once your computer has read it.</p>
      </>}
    </Row>
  )
}

/** The "This is me" line holds only while that sign-in is the saved one and still signed in. */
export const stillMine = (study: Snapshot, read: Read, site: Site, who: string) => study.school?.who[site] === who && read.state[site] === 'ok' && read.who[site] === who
/** What the extension read, and the one time the student agrees to use it. */
export function SchoolSync() {
  const study = useStudy(), { read, busy, error } = useSchool()
  const [sure, setSure] = useState(false)
  const [notMe, setNotMe] = useState('')
  const [adopted, setAdopted] = useState<{ site: Site; who: string } | null>(null)
  const warn = read && otherSignIn(study, read)
  const other = read && stranger(study, read), old = study.school
  const waiting = read && !other ? unplaced(study, read) : []
  const asking = read ? unasked(study, read) : []
  const status = (site: Site) => {
    const at = old?.at[site], state = read?.state[site] // the saved time: a read that was not saved does not count
    if (!read) return at ? `Last read ${dateTime(at)}. It updates on your computer.` : 'Not connected.'
    if (state === 'signedOut' || state === 'error') return at ? `Last read ${dateTime(at)}.` : 'Not added yet.' // the warning under it says why
    return at ? `Last read ${dateTime(at)}.` : read.at[site] ? 'Not added yet.' : `Open ${siteName[site]}, then press Connect in the Semita extension.`
  }
  const trouble = (site: Site) => {
    const state = read?.state[site], name = siteName[site]
    const means = old?.at[site] ? 'What you saved stays.' : 'Nothing from it is in your week yet.'
    if (state === 'signedOut') return <Notice happened={`You are signed out of ${name}.`} means={means} now="Sign in there to update." why="The site signs you out after a while. Sign in again before you want Semita to read it." />
    if (state === 'error') return <Notice happened={`${name} could not be read this time.`} means={means} now={`Open ${name} and let the page load. If it still fails, press Read again in the extension.`} why="The page did not load fully, or it looks different from what Semita knows. Next time, let it load before you leave it." />
  }
  return (
    <>
      {sites.map((site) => {
        const from = read?.from[site] || old?.from[site]
        return <Row key={site} icon={icons[site]} name={siteName[site]} status={status(site)}
          actions={from && read && <a href={from} {...outside} className={`${quiet} flex items-center gap-1.5 text-accent phone:min-h-11`}>Open <ExternalLink size={14} /></a>}>{trouble(site)}</Row>
      })}
      <div className="py-5 empty:py-0">
        {warn && (notMe === read.who[warn]
          ? <p role="status" className="text-sm">Nothing was added. Sign in there as yourself, then come back.</p>
          : <Notice bad happened={`${siteName[warn]} on this computer is signed in as ${read.name[warn] || 'someone else'}. Your week came from a different sign-in.`}
            means="Semita adds nothing from this sign-in. Your week is safe, but grades and due dates stop updating."
            now={`If this is you, press This is me. If not, sign in to ${siteName[warn]} as yourself, then press Read again in the extension.`}
            why={`Semita remembers which ${siteName[warn]} sign-in your week came from. This one shows another name, such as a parent’s, or yours written another way. Next time, sign in as yourself before Semita reads it.`}>
            <button onClick={() => { adopt(warn); setAdopted({ site: warn, who: read.who[warn]! }) }} className={`${primary} phone:min-h-11`}>This is me</button><button onClick={() => setNotMe(read.who[warn]!)} className={`${quiet} phone:min-h-11`}>Not me</button>
          </Notice>)}
        {adopted && !warn && read && stillMine(study, read, adopted.site, adopted.who) && <p role="status" className="text-sm">Your week follows this sign-in now.</p>}
        {read && !other && (asking.length > 0 || waiting.length > 0) && <Agree key={[...asking.map((s) => read.who[s]), ...waiting.map((w) => w.name)].join()} read={read} waiting={waiting} asked={asking} />}
        {read && !other && !!read.missed.length && <div className="mt-3"><Notice happened={`Not read this time: ${read.missed.join(', ')}.`} means="What was saved for these stays." now="Open the site and press Read again in the extension." why="A page did not load in time, or looks different from what Semita knows. Let pages load fully before you leave them." /></div>}
        {error && <div className="mt-3"><Notice bad happened="Nothing was added." means="Your week is as it was." now={error} why="Your course list has a limit, and each course is in it once. Leave out clubs you do not need." /></div>}
        {old && <GradeHistory history={old.history ?? []} picks={study.picks} />}
        {old && (sure
          ? <div className="mt-5 flex flex-wrap items-center gap-3 text-sm"><p>Grades, teachers and links are deleted. Due dates stay in Homework.</p><button disabled={busy} onClick={() => void disconnectSchool().then(() => setSure(false))} className={quiet}>Disconnect</button><button onClick={() => setSure(false)} className={quiet}>Cancel</button></div>
          : <button onClick={() => setSure(true)} className={`${quiet} mt-5`}>Disconnect</button>)}
      </div>
    </>
  )
}

function Agree({ read, waiting, asked }: { read: Read; waiting: Unplaced[]; asked: Site[] }) {
  const first = asked.length > 0
  const [me, setMe] = useState<boolean | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>(() => Object.fromEntries(waiting.map((w) => [w.name, w.suggest])))
  const study = useStudy(), due = toAdd(study, read, choices)
  // Another student may still be signed in there, and nothing on the page can tell Semita so.
  if (first && !me) return (
    <section aria-label="Is this you?">
      <h3 className="font-medium">Is this you?</h3>
      <dl className="mt-2 text-sm">{asked.map((s) => <div key={s} className="flex gap-3 py-1"><dt className="w-24 shrink-0 text-muted">{siteName[s]}</dt><dd className="min-w-0 break-words font-medium">{read.name[s] || 'Open it to see who is signed in'}</dd></div>)}</dl>
      {me === null
        ? <div className="mt-4 flex gap-3"><button onClick={() => setMe(true)} className={`${primary} phone:min-h-11`}>Yes</button><button onClick={() => setMe(false)} className={`${quiet} phone:min-h-11`}>No</button></div>
        : <p role="status" className="mt-3 text-sm">Nothing was added. Sign in there as yourself, then come back.</p>}
    </section>
  )
  return (
    <section aria-label="What was found">
      <h3 className="font-medium">{first ? `Found ${plural(new Set(read.courses.map((c) => plainName(c.name).toLowerCase())).size, 'course')}${due ? ` and ${plural(due, 'due date')}` : '. Nothing is due.'}` : 'New courses'}</h3>
      {waiting.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
          {waiting.map(({ name }) => (
            <li key={name} className="flex items-center gap-3 py-2.5 phone:flex-wrap">
              <span className="min-w-0 flex-1 break-words phone:basis-full">{name}</span>
              <select aria-label={`Where ${name} goes`} value={choices[name]} onChange={(e) => setChoices({ ...choices, [name]: e.target.value as Choice })} className={`${field} px-2 py-1.5 phone:min-h-11 phone:w-full`}>
                <option value="new">Add as a course</option>
                {courseIds.map((id) => <option key={id} value={id}>Same as {courseName[id]}</option>)}
                <option value="skip">Leave out</option>
              </select>
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => accept(choices)} className={`${primary} mt-4 phone:min-h-11 phone:w-full`}>{first ? 'Add to my week' : 'Save'}</button>
    </section>
  )
}

const flagName: Record<string, string> = { missing: 'Missing', late: 'Late', incomplete: 'Incomplete', exempt: 'Exempt', absent: 'Absent', collected: 'Handed in' }
function WorkRow({ w }: { w: Work }) {
  const flags = w.flags?.map((f) => flagName[f]).filter(Boolean).join(', ')
  return (
    <li className="flex items-baseline gap-4 py-2.5 text-sm">
      <span className="tnum w-14 shrink-0 text-muted">{w.on && date(w.on)}</span>
      <span className="min-w-0 flex-1 break-words">{w.link ? <a href={w.link} {...outside} className="text-accent underline decoration-muted underline-offset-4 hover:decoration-accent phone:inline-block phone:py-3">{w.title}</a> : w.title}
        {(w.group || flags) && <span className="block text-muted">{w.group}{w.group && flags && ' · '}{flags && <span className={w.flags?.includes('missing') ? 'text-miss' : ''}>{flags}</span>}</span>}</span>
      <span className="tnum shrink-0 font-medium">{w.score}</span>
    </li>
  )
}

/** One course as the school shows it: grades, teacher, work and links. */
export function CourseDetails({ id }: { id: Course }) {
  const study = useStudy(), found = about(study, id)
  const teacher = found?.power, terms = teacher?.terms ?? []
  return (
    <div className={`${pageGrid} px-8 pt-6 pb-8 phone:px-4 phone:pt-4`}>
      <div className={pageRows}>
      <Crumbs items={[['Classes', '#classes']]} />
      <h1 className={`mt-1 flex items-center gap-3 ${title}`}><span className={`mark size-3 shrink-0 rounded-full ${dot[id]}`} /><span className="min-w-0 break-words">{courseName[id]}</span></h1>
      {!found ? <p className="mt-4 text-muted">Nothing from Schoology or PowerSchool yet.</p> : <>
        {teacher && <p className="mt-1 text-sm text-muted">{[teacher.teacher?.split(', ').reverse().join(' '), teacher.room && `Room ${teacher.room}`, teacher.period].filter(Boolean).join(' · ')}{teacher.email && <> · <a href={`mailto:${teacher.email}`} className="text-accent underline underline-offset-4">Email</a></>}</p>}
        {(terms.length > 0 || found.schoology?.grade) && (
          <dl className="mt-6 flex flex-wrap gap-3">
            {[...terms, ...(terms.length ? [] : [{ term: 'Schoology', grade: found.schoology!.grade! }])].map(({ term, grade }) => <div key={term} className={`${card} min-w-24 px-4 py-3`}><dt className="text-sm text-muted">{term}</dt><dd className="tnum text-2xl font-semibold tracking-tight">{grade}</dd></div>)}
          </dl>
        )}
        {found.graded.length > 0 && <><h2 className="mt-8 text-xl font-semibold tracking-tight">Work</h2><ul className="mt-2 divide-y divide-line">{found.graded.map((w) => <WorkRow key={w.id} w={w} />)}</ul></>}
        {found.materials.length > 0 && <details className="mt-8"><summary className="cursor-pointer text-xl font-semibold tracking-tight phone:py-2">Course materials</summary><ul className="mt-2 divide-y divide-line">{found.materials.map((w) => <WorkRow key={w.id} w={w} />)}</ul></details>}
      </>}
      </div>
    </div>
  )
}
