import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { askPlan, CAN_READ } from './ai/plan'
import { signIn } from './auth'
import { Crumbs } from './Classes'
import { courseIds, courseName, dateOf, dot, TODAY, type Course } from './data'
import { fileOf, readFile, warm, type Piece } from './gdoc'
import { replayed } from './ai/client'
import { ACCOUNT, SIGN_IN } from './mode'
import { ME } from './me'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels, type Brief, type Plan, type PlanItem } from './plans'
import { addPlan, newWork, type Found } from './planWork'
import { samplePlan } from './samplePlan'
import { getState, update, useStudy } from './state'
import { card, field, primary, quiet, small, title } from './ui'

const input = `${field} w-full px-3 py-2`
const outside = { target: '_blank', rel: 'noreferrer' } as const
const date = (day: number) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const readOn = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const label = { test: 'Test', project: 'Project', homework: 'Homework' } as const
const https = (text: string) => { try { const u = new URL(text.trim()); return u.protocol === 'https:' ? u.href : '' } catch { return '' } }

type Result = { plan: Plan; brief: Brief; items: PlanItem[]; list: Found[]; tab?: string }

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
          const saved = study.plans?.[id]
          return (
            <li key={id} className="py-4">
              <div className="flex items-center gap-3 phone:flex-wrap">
                <span className={`mark size-2.5 shrink-0 rounded-full ${dot[id]}`} />
                <div className="min-w-0 flex-1"><h2 className="font-medium break-words">{courseName[id]}</h2><p role="status" className="tnum text-sm text-muted">{said[id] ?? (saved ? `Read ${readOn(saved.read)}` : 'No plan yet')}</p></div>
                {saved?.link && <a href={saved.link} {...outside} className={`${small} flex items-center gap-1.5 phone:min-h-11`}>Open <ExternalLink size={14} aria-label="in a new tab" /></a>}
                <button aria-expanded={open === id} aria-label={`${open === id ? 'Close' : saved ? 'Update' : 'Add'} the plan for ${courseName[id]}`} onClick={() => setOpen(open === id ? null : id)} className={`${small} phone:min-h-11`}>{open === id ? 'Close' : saved ? 'Update' : 'Add plan'}</button>
              </div>
              {open === id && <Reader course={id} done={(text) => { setSaid({ ...said, [id]: text }); setOpen(null) }} />}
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
  const [state, setState] = useState<{ busy?: boolean; error?: string; result?: Result }>({})
  // An edit drops a read that is still on its way: its answer belongs to what the form said before.
  const run = useRef(0), edited = () => { run.current++; setState({}) }
  useEffect(() => () => { run.current++ }, []) // a closed form drops its read too

  const read = async (own: string, mine: string, mark = ++run.current, tab?: string) => {
    const fail = (error: string) => setState({ error })
    if (link.trim() && !https(link)) return fail('The link must start with https://')
    const plan = readPlan(own, mine)
    if (!plan) return fail('No class dates found. Copy the whole plan, with its dates.')
    const ask = plan.blocks.length ? plan.blocks.map((name) => ({ value: name, name })) : plan.two ? [{ value: '1', name: 'The first date' }, { value: '2', name: 'The second date' }] : []
    setChoices(ask)
    if (ask.length && !ask.some((c) => c.value === mine)) return setState({})
    const part = brief(plan, TODAY, PLAN_INPUT)
    if (!part.lines.length) return fail('This plan has nothing for the next three weeks.')
    setState({ busy: true })
    try {
      const answer = await askPlan(part.text)
      if (mark !== run.current) return
      const items = takeLabels(answer, part)
      setState({ result: { plan, brief: part, items, list: newWork(getState(), course, items), tab } })
    } catch (e) { if (mark === run.current) fail(e instanceof Error ? e.message : String(e)) }
  }
  // A signed-in student's Google link can be read where it is. Everyone else pastes.
  const file = ACCOUNT ? fileOf(link) : null, google = !!file && !text.trim()
  useEffect(() => { if (file) warm().catch(() => {}) }, [!!file])
  // What a sheet's tab has to say: 3 with a class from today on, 2 with only the last class, 1 with other dates, 0 when it is no plan.
  const worth = ({ text }: Piece) => { const p = readPlan(text, block), b = p && brief(p, TODAY, PLAN_INPUT); return !b ? 0 : b.days.some((d) => d.day >= TODAY) ? 3 : b.lines.length ? 2 : 1 }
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

  if (state.result) return <Review {...state.result} course={course} how={{ link: https(link) || undefined, block: choices.length ? block : undefined }} back={() => setState({})} done={done} />
  return (
    <form onSubmit={submit} aria-label={`Plan for ${courseName[course]}`} className="mt-4 grid gap-4 phone:gap-3">
      <label className="grid gap-1 text-sm">Link (optional)<input type="url" value={link} onChange={(e) => { setLink(e.target.value); setChoices([]); edited() }} placeholder="https://docs.google.com/…" maxLength={500} className={input} />{ACCOUNT && !file && <span className="text-xs text-muted">Semita can read a Google Docs or Sheets link for you, with no pasting.</span>}</label>
      {CAN_READ && <label className="grid gap-1 text-sm">{file ? 'Or open the plan, select all, copy, and paste it here.' : 'Open the plan, select all, copy, and paste it here.'}
        <textarea required={!file} rows={file ? 3 : 6} value={text} onChange={(e) => { setText(e.target.value); setChoices([]); edited() }} className={input} /></label>}
      {choices.length > 0 && (
        <fieldset className="text-sm"><legend className="mb-2">This plan has two dates for each lesson. Which are yours?</legend>
          <div className="flex flex-wrap gap-2">{choices.map((c) => <label key={c.value} className={`flex cursor-pointer items-center gap-2 rounded-[10px] border bg-surface px-3 py-2 font-medium phone:min-h-11 ${block === c.value ? 'border-accent ring-1 ring-accent' : 'border-line'}`}><input type="radio" name="block" className="size-4 min-h-0! min-w-0! accent-accent" checked={block === c.value} onChange={() => { setBlock(c.value); edited() }} />{c.name}</label>)}</div>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {CAN_READ ? <button disabled={state.busy || (!text.trim() && !file) || (choices.length > 0 && !choices.some((c) => c.value === block))} className={`${primary} phone:min-h-11`}>{state.busy ? 'Reading…' : google ? 'Read from Google' : 'Find work'}</button>
          : SIGN_IN && <button type="button" onClick={() => void signIn()} className={`${quiet} phone:min-h-11`}>Sign in to read your own</button>}
        {!ME && !ACCOUNT && course === 'chem' && <button type="button" disabled={state.busy} onClick={() => void read(samplePlan, '')} className={`${CAN_READ ? quiet : primary} phone:min-h-11`}>Try a sample plan</button>}
        <p role="status" className="sr-only">{state.busy ? 'Reading the plan' : ''}</p>
      </div>
      {state.error && <p role="alert" className="text-sm text-miss">{state.error}</p>}
      {ACCOUNT && <p className="text-xs text-muted">{file && 'Google lets Semita open only the file you choose, and it is read in this browser. '}Four weeks of the plan go to an AI at Cloudflare. <a href="#privacy" className="underline">Privacy</a></p>}
    </form>
  )
}

/** Nothing is added until the student presses the button. */
function Review({ plan, brief: part, items, list, tab, course, how, back, done }: Result & { course: Course; how: { link?: string; block?: string }; back: () => void; done: (said: string) => void }) {
  // A line only the word check found starts unticked, and leaving it so is not a refusal.
  const [ticked, setTicked] = useState(() => new Set(list.filter((x) => !x.check)))
  const tick = (x: Found) => { const next = new Set(ticked); if (!next.delete(x)) next.add(x); setTicked(next) }
  const known = items.filter((x) => x.day >= TODAY).length - list.length
  // The form has just turned into this, so the keyboard and screen reader start at its question.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const save = () => {
    const yes = list.filter((x) => ticked.has(x)), refused = list.filter((x) => !ticked.has(x) && !x.check)
    update(addPlan(getState(), course, plan, part, items, yes, refused, how, Date.now()))
    done(yes.length ? `${yes.length} added to Homework` : 'Plan saved')
  }
  return (
    <section aria-label={`Found in ${courseName[course]}`} className="mt-4">
      <h3 ref={heading} tabIndex={-1} className="font-medium">{list.length ? 'Is this right?' : 'Nothing new to add.'}</h3>
      <p className="tnum text-sm break-words text-muted">{[tab && `From the tab “${tab}”.`, known > 0 && `${known} already in Homework or left out before.`, replayed.has(part.text) && 'Recorded answer from Gemma 4 26B to a made-up plan.', part.cut && 'The plan is long, so its last days were not read.'].filter(Boolean).join(' ')}</p>
      <ul className="mt-2 divide-y divide-line">
        {list.map((x, i) => (
          <li key={i}><label className="flex cursor-pointer items-start gap-3 py-3 text-sm">
            <input type="checkbox" checked={ticked.has(x)} onChange={() => tick(x)} className="mt-0.5 size-5 min-h-0! min-w-0! shrink-0 accent-accent" />
            <span className="min-w-0 flex-1">
              <span className="block break-words"><span className={`mr-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium ${x.kind === 'test' ? 'bg-miss-wash text-miss' : 'bg-surface-2 text-muted'}`}>{label[x.kind]}</span><span className="font-medium">{x.title}</span>{x.check && <span className="ml-1.5 text-miss">Check this one</span>}</span>
              {x.quote !== x.title && <span className="mt-1 block break-words text-muted">“{x.quote.length > 160 ? x.quote.slice(0, 160) + '…' : x.quote}”</span>}
            </span>
            <span className="tnum shrink-0 text-right">{x.was && <><del className="block text-muted line-through"><span className="sr-only">was </span>{date(x.was.day)}</del><span className="sr-only">now </span></>}{date(x.day)}</span>
          </label></li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2"><button onClick={save} className={`${primary} phone:min-h-11`}>{ticked.size ? `Add ${ticked.size} to Homework` : 'Save plan'}</button><button onClick={back} className={`${quiet} phone:min-h-11`}>Back</button></div>
    </section>
  )
}
