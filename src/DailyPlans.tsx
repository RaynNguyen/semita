import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { askPlan, CAN_READ } from './ai/plan'
import { signIn } from './auth'
import { Crumbs } from './Classes'
import { testKind } from './due'
import { courseIds, courseName, dateOf, dayOf, dot, TODAY, type Course } from './data'
import { fileOf, readFile, warm, type Piece } from './gdoc'
import { replayed } from './ai/client'
import { ACCOUNT, SIGN_IN } from './mode'
import { ME } from './me'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels, upTo, type Brief, type Plan, type PlanItem } from './plans'
import { addPlan, columnOf, keepPlan, newWork, type Found } from './planWork'
import { samplePlan } from './samplePlan'
import { blockOf } from './school'
import { getState, update, useStudy } from './state'
import { card, field, primary, quiet, small, title } from './ui'

const input = `${field} w-full px-3 py-2`
const outside = { target: '_blank', rel: 'noreferrer' } as const
const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthDay = (day: number) => dateOf(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const span = (from: number, to: number) => (from === to ? monthDay(from) : `${monthDay(from)} to ${monthDay(to)}`)
const readOn = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const nextClass = (plan: Plan) => plan.days.find((d) => d.day >= TODAY)?.day
// The first line that was read shows a wrong tab or a half copy.
const noDates = (text: string) => {
  const line = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).find(Boolean)
  return `Semita found no class dates here, so nothing was added. Copy the whole plan with its dates, or check the link opens the right tab.${line ? ` Semita read this first: ${line.length > 80 ? line.slice(0, 80) + '…' : line}` : ''}`
}
const WAIT = 'A plan for the whole year can take half a minute.'
const SOON = 21 // work this many days out is in plain view; a sheet's tab with a class that close is preferred
const label = { test: 'Test', project: 'Project', homework: 'Homework' } as const
const https = (text: string) => { try { const u = new URL(text.trim()); return u.protocol === 'https:' ? u.href : '' } catch { return '' } }

type Result = { plan: Plan; brief: Brief; sent: Brief['days']; items: PlanItem[]; list: Found[]; tab?: string; column?: string; school?: boolean }

/** Every class with its teacher's daily plan. */
export function DailyPlans() {
  const study = useStudy()
  const [open, setOpen] = useState<Course | null>(null)
  const [said, setSaid] = useState<Partial<Record<Course, string>>>({})
  return (
    <div className="mx-auto max-w-[820px] px-8 pt-6 pb-12 phone:px-4 phone:pt-4">
      <Crumbs items={[['Classes', '#classes']]} />
      <h1 className={`mt-1 ${title}`}>Daily plans</h1>
      <p className="mt-1 text-sm text-muted">Add each teacher’s plan. Semita finds the homework and tests in it, and you choose what to keep.</p>
      {!courseIds.length && <p className="mt-6 text-sm">Add a course first. <a href="#connections" className="font-medium text-accent underline phone:inline-flex phone:min-h-11 phone:items-center">Courses & accounts</a></p>}
      <ul className={`${card} mt-6 divide-y divide-line px-6 empty:hidden phone:px-4`}>
        {courseIds.map((id) => {
          const saved = study.plans?.[id], block = blockOf(study, id)
          const last = saved?.last
          const ended = last && dayOf(last) < TODAY ? `Ended ${monthDay(dayOf(last))}.${saved?.link ? ' Link saved.' : ''}` : undefined
          return (
            <li key={id} className="py-4">
              <div className="flex items-center gap-3 phone:flex-wrap">
                <span className={`mark size-2.5 shrink-0 rounded-full ${dot[id]}`} />
                <div className="min-w-0 flex-1"><h2 className="font-medium break-words">{courseName[id]}</h2><p role="status" className="tnum text-sm text-muted">{block && `${/^\d/.test(block) ? 'Period' : 'Block'} ${block} · `}{ended ?? said[id] ?? (saved ? `Read ${readOn(saved.read)}` : 'No plan yet')}</p></div>
                {saved?.link && <a href={saved.link} {...outside} className={`${small} flex items-center gap-1.5 phone:min-h-11`}>Open <ExternalLink size={14} aria-label="in a new tab" /></a>}
                <button id={`plan-${id}`} aria-expanded={open === id} aria-label={`${open === id ? 'Close' : saved ? 'Update' : 'Add'} the plan for ${courseName[id]}`} onClick={() => setOpen(open === id ? null : id)} className={`${small} phone:min-h-11`}>{open === id ? 'Close' : saved ? 'Update' : 'Add plan'}</button>
              </div>
              {open === id && <Reader course={id} done={(text) => { setSaid({ ...said, [id]: text }); setOpen(null); document.getElementById(`plan-${id}`)?.focus() }} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Reader({ course, done }: { course: Course; done: (said: string) => void }) {
  const saved = getState().plans?.[course]
  const [link, setLink] = useState(saved?.link ?? '')
  const [text, setText] = useState('')
  const [block, setBlock] = useState(saved?.block ?? '')
  const [choices, setChoices] = useState<{ value: string; name: string }[]>([])
  const [school, setSchool] = useState('') // the column PowerSchool's block names, among these choices
  const on = choices.some((c) => c.value === block) ? block : school
  const [state, setState] = useState<{ busy?: boolean; error?: string; result?: Result; ask?: boolean; back?: boolean; slow?: boolean; ended?: string }>({})
  // An edit drops a read that is still on its way: its answer belongs to what the form said before.
  const run = useRef(0), edited = () => { run.current++; setState({}) }
  useEffect(() => () => { run.current++ }, []) // a closed form drops its read too
  // The button that was pressed is disabled or gone, so the keyboard is put where the student goes on from.
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    // The first enabled button is the form's main one, or in the demo the sample's.
    if (state.ask || state.error || state.back || state.ended) form.current?.querySelector<HTMLElement>(state.ask ? '[name=block]' : 'button:enabled')?.focus()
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
    if (!plan.days.some((d) => d.day >= TODAY) && part.lines.every((l) => l.at)) {
      const last = plan.days.at(-1)?.day
      if (last === undefined) return fail(noDates(own))
      const how = { link: https(link) || undefined, block: ask.some((c) => c.value === mine) ? mine : undefined }
      update(keepPlan(getState(), course, how, last, Date.now()))
      return setState({ ended: `This plan ends on ${monthDay(last)}.${how.link ? ' The link is saved.' : ''} If homework was set that day, add it in Homework. Check again when your teacher adds classes.` })
    }
    setState({ busy: true })
    const late = setTimeout(() => mark === run.current && setState({ busy: true, slow: true }), 5000)
    try {
      const { answer, cut: stopped } = await askPlan(part.text)
      if (mark !== run.current) return
      const done = stopped ? upTo(part, answer) : part, items = takeLabels(answer, done)
      setState({ result: { plan, brief: done, sent: part.days, items, list: newWork(getState(), course, items), tab, column: plan.blocks.length ? column : undefined, school: plan.blocks.length > 0 && column !== mine } })
    } catch (e) { if (mark === run.current) fail(e instanceof Error ? e.message : String(e)) }
    finally { clearTimeout(late) }
  }
  // A signed-in student's Google link can be read where it is. Everyone else pastes.
  const file = ACCOUNT ? fileOf(link) : null, google = !!file && !text.trim()
  useEffect(() => { if (file) warm().catch(() => {}) }, [!!file])
  // What a sheet's tab has to say: 4 with a class in the next three weeks, 3 with one later, 2 with only the last class, 1 with other dates, 0 when it is no plan.
  const worth = ({ text }: Piece) => {
    const first = cut(text, block)
    if (!first) return 0
    const plan = cut(text, first.blocks.includes(block) ? block : theirs(first) ?? block)!, next = nextClass(plan)
    return next !== undefined ? (next <= TODAY + SOON ? 4 : 3) : brief(plan, TODAY, PLAN_INPUT).lines.length ? 2 : 1
  }
  const fromGoogle = async () => {
    const mark = ++run.current
    setState({ busy: true })
    try {
      const parts = (await readFile(file!, () => mark !== run.current)).map((p) => ({ ...p, worth: worth(p) }))
      if (mark !== run.current) return
      // The first of equals, and the tab the link opens comes first. The text is not kept in the box, so the next press reads the link again.
      const best = parts.reduce((a, b) => (b.worth > a.worth ? b : a))
      await read(best.text, block, mark, best.tab)
    } catch (e) { if (mark === run.current) setState({ error: e instanceof Error ? e.message : String(e) }) }
  }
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
      {state.error && <p role="alert" className="text-sm text-miss">{state.error}</p>}
      {ACCOUNT && <p className="text-xs text-muted">{file && 'Google lets Semita open only the file you choose, and it is read in this browser. '}Lines from your plan, starting at your last class, go to an AI at Cloudflare. <a href="#privacy" className="underline">Privacy</a></p>}
    </form>
  )
}

/** Nothing is added until the student presses the button. */
function Review({ plan, brief: part, sent, items, list, tab, column, school, course, how, back, done }: Result & { course: Course; how: { link?: string; block?: string }; back: () => void; done: (said: string) => void }) {
  // A line only the word check found starts unticked, and leaving it so is not a refusal.
  const [ticked, setTicked] = useState(() => new Set(list.filter((x) => !x.check)))
  const tick = (x: Found) => { const next = new Set(ticked); if (!next.delete(x)) next.add(x); setTicked(next) }
  const from = [tab && `tab “${tab}”`, column && `column “${column}”`].filter(Boolean).join(', ')
  // `part` is what the answer covers, `sent` what the AI got: they differ when it stopped half way.
  const last = part.days.at(-1), partly = part.cut && `The plan is long, so only ${last ? `the days up to ${date(last.day)} were` : 'part of it was'} read.`
  const known = items.filter((x) => x.day >= TODAY).length - list.length
  // The form has just turned into this, so the keyboard and screen reader start at its question.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  // A moved date is a change to what is there, not one more thing.
  const moves = [...ticked].some((x) => x.was)
  const save = () => {
    const yes = list.filter((x) => ticked.has(x)), refused = list.filter((x) => !ticked.has(x) && !x.check)
    update(addPlan(getState(), course, plan, part, items, yes, refused, how, Date.now()))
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
