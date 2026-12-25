import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { askPlan, CAN_READ } from './ai/plan'
import { signIn } from './auth'
import { testKind } from './due'
import { courseIds, courseName, dateOf, dayOf, dot, isoOf, planFor, TODAY, type Course } from './data'
import { fileOf, permit, readFile, readSaved, warm } from './gdoc'
import { Notice } from './Notice'
import { replayed } from './ai/client'
import { ACCOUNT, SIGN_IN } from './mode'
import { ME } from './me'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels, upTo, type Brief, type Plan, type PlanItem } from './plans'
import { PlanReminder } from './PlanReminder'
import { addPlan, bestPiece, checkPlan, columnOf, keepPlan, lastClass, markPlan, newWork, nextClass, noneAhead, sumOf, type Found } from './planWork'
import { samplePlan } from './samplePlan'
import { blockOf } from './school'
import { getState, update, useStudy } from './state'
import { card, field, primary, quiet, small, title, pageGrid, pageRows } from './ui'

const input = `${field} w-full px-3 py-2`
const outside = { target: '_blank', rel: 'noreferrer' } as const
const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthDay = (day: number) => dateOf(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const span = (from: number, to: number) => (from === to ? monthDay(from) : `${monthDay(from)} to ${monthDay(to)}`)
const readOn = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
// The first line that was read shows a wrong tab or a half copy.
const noDates = (text: string) => {
  const line = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).find(Boolean)
  return `Semita found no class dates here, so nothing was added. Copy the whole plan with its dates, or check the link opens the right tab.${line ? ` Semita read this first: ${line.length > 80 ? line.slice(0, 80) + '…' : line}` : ''}`
}

type Problem = { happened: string; means: string; now: string; why: string; bad?: boolean }
const KEPT = 'Nothing was added. Your plans and Homework are as before.'
// Keyed on how the sentence from Google, the AI call or the server starts: [start, happened, what to do, why and how to stop it, red]
const PROBLEMS: [string, string, string, string, boolean?][] = [
  ['The link must start', 'The link must start with https://', 'Copy the whole link from the address bar, or clear the box.', 'Semita saves only secure web links. Copy the address while the plan is open.', true],
  ['Google could not be reached', 'Google could not be reached.', 'Paste the plan instead.', 'The connection, or a blocker in the browser, stopped Google. Turn off blockers for Semita and reload before the next try.'],
  ['Google did not give access', 'Google did not give Semita access.', 'Paste the plan instead.', 'Your school’s Google settings, or a no in Google’s window, stops this. If you said no, allow it next time.', true],
  ['Your browser stopped', 'Your browser stopped Google’s window.', 'Allow pop-ups for Semita and try again.', 'Some browsers block new windows. Allow them for Semita once and it stays allowed.', true],
  ['Google’s window was closed', 'Google’s window was closed.', 'Press Read from Google again, or paste the plan if your school blocks it.', 'The window closed before Google finished. Next time, leave it until it closes by itself.'],
  ['No file was chosen', 'No file was chosen.', 'Choose the plan in Google’s window, or paste it instead.', 'Google lets Semita open only a file you choose. Next time, select your plan in that window.'],
  ['Google did not answer', 'Google did not answer.', 'Check your connection and try again.', 'The connection was slow or dropped. Try again on a steady one.'],
  ['Google’s permission ran out', 'Google’s permission ran out.', 'Press Read from Google again.', 'Google’s permission lasts about an hour. Pressing the button again asks for a new one.'],
  ['Google could not open', 'Google could not open the file.', 'Paste the plan instead.', 'Google had a problem with this file. It may work later.'],
  ['Google would not open', 'Google would not open this file for Semita.', 'Check you chose the account that can see it, or paste the plan.', 'The account you chose may not be allowed to see the file. Next time, choose your school account.', true],
  ['The file is empty', 'The file is empty.', 'Check the link, or paste the plan.', 'The link may open a blank file or tab. Copy the link while the plan is on screen.', true],
  ['Sign in again', 'Your sign-in ran out.', 'Sign in again to read a plan.', 'Sign-ins end after a while. Sign in again when Semita asks.', true],
  ['No answer', 'No answer came back.', 'Check your connection and try again.', 'The connection dropped while the plan was being read. Try again on a steady one.'],
  ['This plan is too long', 'This plan is too long.', 'Copy only the weeks from your last class on, and paste them.', 'Semita reads a limited amount of text at once. Leave out old weeks.', true],
  ['This is not a class plan', 'This is not a class plan.', 'Paste the plan with its dates.', 'Semita sends only the dated lines of a plan. Copy the plan with its dates.', true],
  ['Plans cannot be read', 'Plans cannot be read right now.', 'Try again later.', 'Semita’s reading service has a problem. It is nothing you did.'],
  ['You have read 20 plans', 'You have read 20 plans today.', 'Try again tomorrow.', 'Each account can read 20 plans a day. Read a plan again only when it changes.'],
  ['The AI gave an unfinished', 'The AI gave an unfinished answer.', 'Try again.', 'The answer stopped early. Trying again usually works.'],
  ['The AI could not answer', 'The AI could not answer.', 'Try again in a minute.', 'The AI service was busy or had a problem. Waiting a minute helps.'],
  ['Semita’s free AI is used up', 'Semita’s free AI is used up for today.', 'Try again tomorrow.', 'Semita’s free AI has a daily limit. Reading plans only when they change saves it.'],
  ['The plan could not be read', 'The plan could not be read.', 'Try again in a minute.', 'The reading service did not give a usable answer. Waiting a minute helps.'],
]
/** A reading error as the four parts of a warning. */
export function problem(message: string): Problem {
  const none = /^(Semita found no class dates here, so nothing was added\.) (.*)$/s.exec(message)
  if (none) return { happened: none[1], means: 'Your plans and Homework are as before.', now: none[2], why: 'Semita looks for a date beside each class, so a wrong tab or half a copy has none. Next time, select the whole plan before you copy it.', bad: true }
  const [, happened, now, why, bad] = PROBLEMS.find(([start]) => message.startsWith(start)) ?? ['', message, 'Try again, or paste the plan instead.', 'Semita does not know more about this one.']
  return { happened, means: message.startsWith('Google did not give access') ? 'Some schools block this. Nothing changed.' : KEPT, now, why, bad }
}
/** The days from today on that the reader left out, as dates. A past one needs no check. */
export const unreadDates = (unread: number[]) => unread.filter((d) => d >= TODAY).slice(0, 5).map(monthDay)
// Ends before "the plan", which Review links.
const unreadLine = (odd: string[]) => `Semita could not read ${odd.length > 1 ? 'these dates' : 'this date'}: ${odd.join(', ')}. Check ${odd.length > 1 ? 'them' : 'it'} in `
export const endedSaid = (last: number, linked: boolean) =>
  `This plan ends on ${monthDay(last)}.${linked ? ' The link is saved.' : ''} If homework was set that day, add it in Homework. Check again when your teacher adds classes.`
/** No class ahead, but dates from today on went unread: the plan has not ended, and nothing is saved. */
export const notRead = (unread: number[]) => {
  const [from] = unreadDates(unread)
  return from ? {
    happened: `Semita could not read the dates from ${from} on.`,
    means: 'Nothing was saved, so this plan is not marked as ended.',
    now: 'Paste that part, or check the dates in the plan.',
    why: 'Semita reads a table row only when it can tell its date. Next time, write each date like Jan 4.',
  } : null
}
const WAIT = 'A plan for the whole year can take half a minute.'
const SOON = 21 // work this many days out is in plain view
const label = { test: 'Test', project: 'Project', homework: 'Homework' } as const
const https = (text: string) => { try { const u = new URL(text.trim()); return u.protocol === 'https:' ? u.href : '' } catch { return '' } }

type Result = { sum: string; plan: Plan; brief: Brief; sent: Brief['days']; items: PlanItem[]; list: Found[]; tab?: string; column?: string; school?: boolean }

/** Every class with its teacher's daily plan. */
export function DailyPlans() {
  const study = useStudy()
  const [open, setOpen] = useState<Course | null>(null)
  const [said, setSaid] = useState<Partial<Record<Course, string>>>({})
  // What "Check all plans" found. `ok`: looked at, with nothing to review. `review`: the link's text waits for a look.
  const [checked, setChecked] = useState<Partial<Record<Course, { says: string; ok?: boolean; review?: boolean }>>>({})
  const [ran, setRan] = useState(false) // a check in this visit: the reminder has been answered
  const [checking, setChecking] = useState(false), [failed, setFailed] = useState('')
  const linked = ACCOUNT && courseIds.some((id) => fileOf(planFor(study, id)?.link ?? ''))
  // Loaded before the press, so Google's window can open on the click.
  useEffect(() => { if (linked) warm().catch(() => {}) }, [linked])
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  /** Reads every linked plan and says what changed. No AI: that runs when the student opens a plan. */
  const checkAll = async () => {
    if (checking) return
    setChecking(true); setFailed(''); setChecked({})
    try {
      const token = await permit() // once, so Google's window opens once at most
      setRan(true)
      for (const id of courseIds) {
        const put = (says: string, ok?: boolean, review?: boolean) => setChecked((c) => ({ ...c, [id]: { says, ok, review } }))
        const saved = planFor(getState(), id), link = saved?.link, file = link ? fileOf(link) : null
        if (!saved || !link) { put('No link saved.'); continue }
        if (!file) { put('Semita cannot check this link. Press Update and paste the plan.'); continue }
        try {
          const pieces = await readSaved(file, token)
          if (!here.current) return
          if (!pieces) { put('Semita cannot open this one yet. Press Update, then Read from Google once.'); continue }
          if (!pieces.some((p) => p.text.trim())) { put('The file is empty.'); continue }
          const block = blockOf(getState(), id), { text } = bestPiece(pieces, saved.block ?? '', block), found = checkPlan(text, saved, block)
          // A changed plan keeps its old time and fingerprint until the student has reviewed it.
          // A plan saved without a fingerprint has nothing to compare with.
          if (found.is === 'changed') put(saved.sum ? 'Changed.' : 'Not compared before.', false, true)
          else if (found.is === 'unread') put(`${notRead(found.unread)!.happened} Press Update, or check the dates in the plan.`)
          else {
            update(markPlan(getState(), id, link, { read: Date.now(), ...(found.is === 'ended' && { last: isoOf(found.last) }) }))
            put(found.is === 'ended' ? `Ended ${monthDay(found.last)}. New unit? Press Update and paste the new link.` : 'No change', true)
          }
        } catch (e) {
          const { happened } = problem(e instanceof Error ? e.message : String(e))
          if (happened.startsWith('Google’s permission ran out')) throw e
          put(happened)
        }
      }
    } catch (e) { setFailed(e instanceof Error ? e.message : String(e)) }
    finally { setChecking(false) }
  }
  return (
    <div className={`${pageGrid} px-8 pt-6 pb-12 phone:px-4 phone:pt-4`}>
      <div className={pageRows}>
      <h1 className={title}>Daily plans</h1>
      <p className="mt-1 text-sm text-muted">Add each teacher’s plan. Semita finds the homework and tests in it, and you choose what to keep.</p>
      {linked && <button type="button" aria-disabled={checking} onClick={() => void checkAll()} className={`${quiet} mt-4 phone:min-h-11`}>{checking ? 'Checking…' : 'Check all plans'}</button>}
      {failed && <div className="mt-3"><Notice {...problem(failed)} now="Press Check all plans again, or press Update on one plan." /></div>}
      {!ran && <PlanReminder here />}
      {!courseIds.length && <p className="mt-6 text-sm">Add a course first. <a href="#connections" className="font-medium text-accent underline phone:inline-flex phone:min-h-11 phone:items-center">Courses & accounts</a></p>}
      <ul className={`${card} mt-6 divide-y divide-line px-6 empty:hidden phone:px-4`}>
        {courseIds.map((id) => {
          const saved = planFor(study, id), block = blockOf(study, id)
          const last = saved?.last
          const ended = last && dayOf(last) < TODAY ? `Ended ${monthDay(dayOf(last))}.${saved?.link ? ' Link saved.' : ''}` : undefined
          const check = checked[id], words = check?.says ?? ended ?? said[id]
          const verb = open === id ? 'Close' : check?.review ? 'Review' : saved ? 'Update' : 'Add'
          // A plan that waits for a look was not checked off: its time is the last one that was.
          const when = saved?.link ? `${check && !check.ok ? 'Last read' : 'Last checked'} ${readOn(saved.read)}` : !words && (saved ? `Read ${readOn(saved.read)}` : 'No plan yet')
          return (
            <li key={id} className="py-4">
              <div className="flex items-center gap-3 phone:flex-wrap">
                <span className={`mark size-2.5 shrink-0 rounded-full ${dot[id]}`} />
                {/* A check's words are long, so on a phone the buttons go under them. */}
                <div className={`min-w-0 flex-1 ${check ? 'phone:min-w-3/4' : ''}`}><h2 className="font-medium break-words">{courseName[id]}</h2><p role="status" className="tnum text-sm text-muted">{block && `${/^\d/.test(block) ? 'Period' : 'Block'} ${block} · `}{[words, when].filter(Boolean).join(' · ')}</p></div>
                {saved?.link && <a href={saved.link} {...outside} className={`${small} flex items-center gap-1.5 phone:min-h-11`}>Open <ExternalLink size={14} aria-label="in a new tab" /></a>}
                <button id={`plan-${id}`} aria-expanded={open === id} aria-label={`${verb} the plan for ${courseName[id]}`} onClick={() => setOpen(open === id ? null : id)} className={`${small} phone:min-h-11`}>{verb === 'Add' ? 'Add plan' : verb}</button>
              </div>
              {open === id && <Reader course={id} start={check?.review} done={(text) => { setSaid({ ...said, [id]: text }); setChecked((c) => ({ ...c, [id]: undefined })); setOpen(null); document.getElementById(`plan-${id}`)?.focus() }} />}
            </li>
          )
        })}
      </ul>
      </div>
    </div>
  )
}

/** `start`: read the saved link as soon as the form opens. */
function Reader({ course, start, done }: { course: Course; start?: boolean; done: (said: string) => void }) {
  const saved = planFor(getState(), course)
  const [link, setLink] = useState(saved?.link ?? '')
  const [text, setText] = useState('')
  const [block, setBlock] = useState(saved?.block ?? '')
  const [choices, setChoices] = useState<{ value: string; name: string }[]>([])
  const [school, setSchool] = useState('') // the column PowerSchool's block names, among these choices
  const on = choices.some((c) => c.value === block) ? block : school
  const [state, setState] = useState<{ busy?: boolean; error?: string; result?: Result; ask?: boolean; back?: boolean; slow?: boolean; ended?: string; unread?: { notice: NonNullable<ReturnType<typeof notRead>>; link: string } }>({})
  // An edit drops a read that is still on its way: its answer belongs to what the form said before.
  const run = useRef(0), edited = () => { run.current++; setState({}) }
  useEffect(() => () => { run.current++ }, []) // a closed form drops its read too
  // The button that was pressed is disabled or gone, so the keyboard is put where the student goes on from.
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    // The first enabled button is the form's main one, or in the demo the sample's.
    if (state.ask || state.error || state.back || state.ended || state.unread) form.current?.querySelector<HTMLElement>(state.ask ? '[name=block]' : 'button:enabled')?.focus()
  }, [state])

  const theirs = (plan: Plan) => columnOf(plan.blocks, blockOf(getState(), course))
  const cut = (own: string, column: string) => readPlan(own, column, blockOf(getState(), course))
  const read = async (own: string, mine: string, mark = ++run.current, tab?: string) => {
    const fail = (error: string) => setState({ error })
    if (link.trim() && !https(link)) return fail('The link must start with https://')
    const first = cut(own, mine)
    if (!first) return fail(noDates(own))
    // Each choice shows its next class, or its last, to hold against a timetable.
    const when = (value: string) => { const p = cut(own, value)!; const day = nextClass(p) ?? p.days.at(-1)?.day; return day === undefined ? '' : ` · ${monthDay(day)}` }
    const ask = (first.blocks.length ? first.blocks.map((name) => [name, name]) : first.two ? [['1', 'The first date'], ['2', 'The second date']] : []).map(([value, name]) => ({ value, name: name + when(value) }))
    const powerSchool = theirs(first), column = ask.some((c) => c.value === mine) ? mine : powerSchool ?? ''
    setChoices(ask)
    setSchool(powerSchool ?? '')
    if (ask.length && !column) return setState({ ask: true })
    // With something to choose, the first reading used the first date when `mine` is not one of them.
    const plan = ask.length ? cut(own, column)! : first
    const part = brief(plan, TODAY, PLAN_INPUT)
    if (noneAhead(plan, part)) {
      const notice = notRead(plan.unread)
      if (notice) return setState({ unread: { notice, link: https(link) } })
      const last = plan.days.at(-1)?.day
      if (last === undefined) return fail(noDates(own))
      const how = { link: https(link) || undefined, block: ask.some((c) => c.value === mine) ? mine : undefined }
      update(keepPlan(getState(), course, how, last, Date.now()))
      return setState({ ended: endedSaid(last, !!how.link) })
    }
    setState({ busy: true })
    const late = setTimeout(() => mark === run.current && setState({ busy: true, slow: true }), 5000)
    try {
      const { answer, cut: stopped } = await askPlan(part.text)
      if (mark !== run.current) return
      const done = stopped ? upTo(part, answer) : part, items = takeLabels(answer, done)
      setState({ result: { sum: sumOf(own), plan, brief: done, sent: part.days, items, list: newWork(getState(), course, items), tab, column: plan.blocks.length ? column : undefined, school: plan.blocks.length > 0 && column !== mine } })
    } catch (e) { if (mark === run.current) fail(e instanceof Error ? e.message : String(e)) }
    finally { clearTimeout(late) }
  }
  // A signed-in student's Google link can be read where it is. Everyone else pastes.
  const file = ACCOUNT ? fileOf(link) : null, google = !!file && !text.trim()
  useEffect(() => { if (file) warm().catch(() => {}) }, [!!file])
  const fromGoogle = async () => {
    const mark = ++run.current
    setState({ busy: true })
    try {
      const parts = await readFile(file!, () => mark !== run.current)
      if (mark !== run.current) return
      // The text is not kept in the box, so the next press reads the link again.
      const best = bestPiece(parts, block, blockOf(getState(), course))
      await read(best.text, block, mark, best.tab)
    } catch (e) { if (mark === run.current) setState({ error: e instanceof Error ? e.message : String(e) }) }
  }
  // The check just read this link with the permission it got, so no second press.
  useEffect(() => { if (start) void fromGoogle() }, [])
  const submit = (e: FormEvent) => { e.preventDefault(); void (google ? fromGoogle() : read(text, block)) }

  if (state.result) return <Review {...state.result} course={course} how={{ link: https(link) || undefined, block: choices.some((c) => c.value === block) ? block : undefined }} back={() => setState({ back: true })} done={done} />
  return (
    <form ref={form} onSubmit={submit} aria-label={`Plan for ${courseName[course]}`} className="mt-4 grid gap-4 phone:gap-3">
      <label className="grid gap-1 text-sm">Link (optional)<input type="url" value={link} onChange={(e) => { setLink(e.target.value); setChoices([]); edited() }} placeholder="https://docs.google.com/…" maxLength={500} className={input} />{ACCOUNT && !file && <span className="text-xs text-muted">Semita can read a Google Docs or Sheets link for you, with no pasting.</span>}</label>
      {CAN_READ && <label className="grid gap-1 text-sm">{file ? 'Or open the plan, select all, copy, and paste it here.' : 'Open the plan, select all, copy, and paste it here.'}
        <textarea required={!file} rows={file ? 3 : 6} value={text} onChange={(e) => { setText(e.target.value); setChoices([]); edited() }} className={input} /></label>}
      {choices.length > 0 && (
        <fieldset className="text-sm"><legend className="mb-2">This plan has {choices.length > 2 ? 'several' : 'two'} dates for each lesson. Which are yours?</legend>
          <div className="flex flex-wrap gap-2">{choices.map((c) => <label key={c.value} className={`flex cursor-pointer items-center gap-2 rounded-[10px] border bg-surface px-3 py-2 font-medium phone:min-h-11 ${on === c.value ? 'border-accent ring-1 ring-accent' : 'border-line'}`}><input type="radio" name="block" className="size-4 min-h-0! min-w-0! accent-accent" checked={on === c.value} onChange={() => { setBlock(c.value); edited() }} />{c.name}</label>)}</div>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {CAN_READ ? <button disabled={state.busy || (!text.trim() && !file) || (choices.length > 0 && !on)} className={`${primary} phone:min-h-11`}>{state.busy ? 'Reading…' : google ? 'Read from Google' : 'Find work'}</button>
          : SIGN_IN && <button type="button" onClick={() => void signIn()} className={`${quiet} phone:min-h-11`}>Sign in to read your own</button>}
        {!ME && !ACCOUNT && course === 'chem' && <button type="button" disabled={state.busy} onClick={() => void read(samplePlan, '')} className={`${CAN_READ ? quiet : primary} phone:min-h-11`}>Try a sample plan</button>}
        {/* Holds its own line while reading, so nothing moves when the words show. */}
        <p role="status" className={state.busy ? `basis-full text-xs ${state.slow ? 'text-muted' : 'text-transparent'}` : state.ended ? 'basis-full text-sm' : 'sr-only'}>{state.busy ? (state.slow ? WAIT : 'Reading the plan') : state.ask ? 'Choose your dates.' : state.ended ?? ''}</p>
      </div>
      {state.unread && <Notice {...state.unread.notice}>{state.unread.link && <a href={state.unread.link} {...outside} className={`${quiet} phone:min-h-11`}>Open the plan</a>}</Notice>}
      {state.error && <Notice {...problem(state.error)}>{state.error.startsWith('Sign in again') && <button type="button" onClick={() => void signIn()} className={`${quiet} phone:min-h-11`}>Sign in again</button>}</Notice>}
      {ACCOUNT && <p className="text-xs text-muted">{file && 'Google lets Semita open only the file you choose, and it is read in this browser. '}Lines from your plan, starting at your last class, go to an AI at Cloudflare. <a href="#privacy" className="underline">Privacy</a></p>}
    </form>
  )
}

/** Nothing is added until the student presses the button. */
function Review({ sum, plan, brief: part, sent, items, list, tab, column, school, course, how, back, done }: Result & { course: Course; how: { link?: string; block?: string }; back: () => void; done: (said: string) => void }) {
  // A line only the word check found starts unticked, and leaving it so is not a refusal.
  const [ticked, setTicked] = useState(() => new Set(list.filter((x) => !x.check)))
  const tick = (x: Found) => { const next = new Set(ticked); if (!next.delete(x)) next.add(x); setTicked(next) }
  const from = [tab && `tab “${tab}”`, column && `column “${column}”`].filter(Boolean).join(', ')
  // `part` is what the answer covers, `sent` what the AI got: they differ when it stopped half way.
  const odd = unreadDates(plan.unread)
  const last = part.days.at(-1), partly = part.cut && `The plan is long, so only ${last ? `the days up to ${date(last.day)} were` : 'part of it was'} read.`
  const known = items.filter((x) => x.day >= TODAY).length - list.length
  // The form has just turned into this, so the keyboard and screen reader start at its question.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  // A moved date is a change to what is there, not one more thing.
  const moves = [...ticked].some((x) => x.was)
  const save = () => {
    const yes = list.filter((x) => ticked.has(x)), refused = list.filter((x) => !ticked.has(x) && !x.check)
    update(addPlan(getState(), course, plan, part, items, yes, refused, { ...how, sum, last: lastClass(plan) }, Date.now()))
    done(moves ? 'Saved' : yes.length ? `${yes.length} added to Homework` : 'Plan saved')
  }
  const until = (nextClass(plan) ?? TODAY) + SOON, soon = list.filter((x) => x.day <= until), later = list.slice(soon.length), unsure = later.filter((x) => x.check).length
  const row = (x: Found, i: number) => {
    const kind = testKind({ title: x.title, test: x.kind === 'test' || undefined }) // the tag Homework will give it
    return (
      <li key={i}><label className="flex cursor-pointer items-start gap-3 py-3 text-sm">
        <input type="checkbox" checked={ticked.has(x)} onChange={() => tick(x)} className="mt-0.5 scroll-mb-28 size-5 min-h-0! min-w-0! shrink-0 accent-accent" />
        <span className="min-w-0 flex-1">
          <span className="block break-words"><span className={`mr-0.5 rounded-md px-1.5 py-0.5 text-xs font-medium ${kind ? 'bg-miss-wash text-miss' : 'bg-surface-2 text-muted'}`}>{kind ?? label[x.kind]}</span>{' '}<span className="font-medium">{x.title}</span>{x.check && <>{' '}<span className="ml-0.5 text-miss">{x.check === 'date' ? 'Check the date' : 'Check this one'}</span></>}</span>
          {x.quote !== x.title && <span className="mt-1 block break-words text-muted">“{x.quote.length > 160 ? x.quote.slice(0, 160) + '…' : x.quote}”</span>}
        </span>
        <span className="tnum shrink-0 text-right">{x.was && <><del className="block text-muted line-through"><span className="sr-only">was </span>{date(x.was.day)}</del><span className="sr-only">now </span></>}{date(x.day)}</span>
      </label></li>
    )
  }
  return (
    <section aria-label={`Found in ${courseName[course]}`} className="mt-4">
      <h3 ref={heading} tabIndex={-1} className="font-medium">{list.length ? 'Is this right?' : partly || 'Nothing new to add.'}</h3>
      <p className="tnum text-sm break-words text-muted">{[from && `From the ${from}${school ? ', your block in PowerSchool' : ''}.`, known > 0 && `${known} already in Homework or left out before.`, replayed.has(part.text) && 'Recorded answer from Gemma 4 26B to a made-up plan.', list.length > 0 && partly].filter(Boolean).join(' ')}</p>
      {odd.length > 0 && <p className="tnum text-sm text-muted">{unreadLine(odd)}{how.link ? <a href={how.link} {...outside} className="underline phone:py-3">the plan</a> : 'the plan'}.</p>}
      <ul className="mt-2 divide-y divide-line empty:hidden">
        {soon.map(row)}
      </ul>
      {later.length > 0 && (
        <details open={!soon.length} className="border-t border-line">
          <summary className="tnum cursor-pointer scroll-mb-28 py-3 text-sm font-medium">{later.length} {soon.length ? 'more' : 'later'}, {span(later[0].day, later.at(-1)!.day)}{unsure > 0 && `, ${unsure} to check`}</summary>
          <ul className="divide-y divide-line border-t border-line">{later.map(row)}</ul>
        </details>
      )}
      {/* With nothing new to show, this is all there is to see. */}
      <details open={!list.length} className="pb-1 text-sm">
        <summary className="tnum cursor-pointer scroll-mb-28 text-muted phone:py-3">What the AI {sent.length > part.days.length ? 'got' : 'read'}{sent.length > 0 && `: ${sent.length} ${sent.length > 1 ? 'classes' : 'class'}, ${span(sent[0].day, sent.at(-1)!.day)}`}</summary>
        <div className="mt-1 break-words text-muted">{part.text.split('\n').map((line, i) => (line.startsWith('# ') ? <h4 key={i} className="mt-3 font-medium text-ink first:mt-0">{line.slice(2)}</h4> : <p key={i}>{line}</p>))}</div>
      </details>
      {/* Stays in view, so a long list does not have to be scrolled through to add it. */}
      <div className="sticky bottom-0 flex gap-2 border-t border-line bg-surface py-3"><button onClick={save} className={`${primary} phone:min-h-11`}>{moves ? `Save ${ticked.size} change${ticked.size > 1 ? 's' : ''}` : ticked.size ? `Add ${ticked.size} to Homework` : 'Save plan'}</button><button onClick={back} className={`${quiet} phone:min-h-11`}>Back</button></div>
    </section>
  )
}
