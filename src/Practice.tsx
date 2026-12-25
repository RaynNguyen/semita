import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Bookmark, CalendarClock, Check, ChevronRight, Play, X } from 'lucide-react'
import aiOnly from './aiIndex.json'
import { Crumbs, StatusDot } from './Classes'
import { dot, ME, NOW, TODAY, type Item } from './data'
import { drillTopics } from './drills'
import { generateQuestion } from './engine/questions'
import { toView } from './engine/view'
import { pickQuestions } from './mine'
import { ACCOUNT } from './mode'
import { bringUp, usePhone } from './phone'
import { bankTopics, hasQuestions, loadBank } from './questions'
import { isDone, practiceSkill, recordAnswer, sessionAnswers, SKILL, skillName, totalFor } from './progress'
import { getState, update, useStudy } from './state'
import { TopicQuestions } from './TopicPage'
import { askable, classes, courseFor, keyOf, linkTo, maps, newNumbers, saveTopic, statusAt, topicOf, topicOfSkill, topicsOf, type Asked, type Topic, type Unit } from './topics'
import { card, primary, quiet, small, title, pageGrid } from './ui'

const FIRST_SEED = 2380164672 // shuffles the approved first question into A 12, B 2, C 0.33, D 2.03

type View = { id?: string; prompt: string; html?: boolean; worked: string; source?: string; correct: string; choices: { k: string; v: number | string; rule: string }[] }
const made: View[] = Array.from({ length: totalFor(SKILL) }, (_, i) => {
  const seed = (FIRST_SEED + Math.imul(i, 0x9e3779b9)) >>> 0
  return toView(generateQuestion('se', seed, i === 0 ? { n: 36, s: 12 } : undefined))
})
const own = (q: Item): View => ({
  id: q.id, prompt: q.stem, html: true, worked: q.explain, source: [q.source + '.', q.note].join(' '), correct: q.answer,
  choices: q.choices.map((v, i) => ({ k: 'ABCDE'[i], v, rule: 'Not quite' })),
})
const pct = (p: number) => Math.round(p * 100)
const when = (due: Date) => {
  const days = Math.round((due.getTime() - NOW.getTime()) / 86400000)
  if (days === 1) return 'tomorrow'
  return `on ${due.toLocaleDateString('en-US', { timeZone: 'UTC', ...(days < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' }) })}`
}

function NumberLine({ picked, correct, all }: { picked: number; correct: number; all: number[] }) {
  const max = Math.ceil(Math.max(...all) / 4) * 4
  const X = (v: number) => 12 + (v / max) * 296
  const away = Math.abs(picked - correct).toFixed(2)
  const mid = (X(picked) + X(correct)) / 2
  return (
    <svg viewBox="0 0 320 64" className="w-full text-[13px] max-[380px]:text-[16px]" role="img" aria-label={`Your answer is ${away} away from the correct answer. Your answer: ${picked}. Correct answer: ${correct}.`}>
      <line x1="12" y1="36" x2="308" y2="36" stroke="var(--edge)" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4].map((i) => (i * max) / 4).map((t) => (
        <g key={t}><line x1={X(t)} y1="32" x2={X(t)} y2="40" stroke="var(--edge)" /><text x={X(t)} y="58" textAnchor="middle" fill="var(--muted)">{t}</text></g>
      ))}
      <path d={`M${X(picked)} 28 Q ${mid} 10 ${X(correct)} 28`} fill="none" stroke="var(--miss)" strokeWidth="1.5" strokeLinecap="round" />
      <text x={Math.max(30, mid)} y="12" textAnchor="middle" fontWeight="500" fill="var(--miss)">{away} away</text>
      {all.filter((v) => v !== correct && v !== picked).map((v) => <circle key={v} cx={X(v)} cy="36" r="4" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />)}
      {/* Different shapes, not only colours: a dot with a check for correct, a cross for yours. */}
      <circle className="mark" cx={X(correct)} cy="36" r="7" fill="var(--ok)" />
      <path className="mark" d={`M${X(correct) - 3.5} 36l2.5 2.5 4.5-5`} fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path className="mark" d={`M${X(picked) - 5} 31l10 10m0-10l-10 10`} fill="none" stroke="var(--miss)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

const Numbers = ({ pick, answer, all, text }: { pick: number; answer: number; all: number[]; text: boolean }) => text
  ? <p className="tnum mt-3 text-sm">You chose {pick}. The answer is {answer}, so you were {Math.abs(pick - answer).toFixed(2)} away.</p>
  : <div className="mt-3"><NumberLine picked={pick} correct={answer} all={all} /></div>

const practiceLink = (...path: string[]) => ['#practice', ...path.map(encodeURIComponent)].join('/')
const named = (from: readonly string[], part?: string) => from.find((x) => x === part || encodeURIComponent(x) === part)
const mySkills = [...new Set(ME?.items.map((i) => i.skill))]

/** #practice, #practice/Chemistry, #practice/Chemistry/6.4, #practice/review and #practice/review/skill. */
export function Practice({ path, done }: { path: string[]; done: () => void }) {
  const study = useStudy()
  if (path[0] === 'review' && !ACCOUNT) return <Review chosen={named(mySkills, path[1])} done={done} />
  const aps = classes(study).filter((ap) => maps[ap]) // a class with no questions is listed too
  const ap = named(aps, path[0])
  const topic = ap && topicOf(keyOf(ap, path[1]))
  // A topic stays open when its last question is discarded.
  return topic && (hasQuestions(keyOf(ap, topic.n)) || study.topics?.[keyOf(ap, topic.n)]?.questions) ? <TopicPractice key={keyOf(ap, topic.n)} ap={ap} topic={topic} /> : <Choose aps={aps} ap={ap ?? aps[0]} />
}

function Choose({ aps, ap }: { aps: string[]; ap?: string }) {
  const study = useStudy()
  const due = practiceSkill(study), answered = due ? sessionAnswers(study, due).length : 0, total = due ? totalFor(due) : 0
  const saved = ap ? askable(study, ap) : []
  const has = (t: Topic) => hasQuestions(keyOf(ap!, t.n)) || saved.includes(t)
  const keys = Object.keys(maps).flatMap((x) => topicsOf(x).map((t) => keyOf(x, t.n)))
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <h1 className={title}>Practice</h1>
      <p className="tnum mt-1.5 text-sm text-muted">{keys.filter(hasQuestions).length} of {keys.length} topics have questions</p>
      {aiOnly.length > 0 && <p className="tnum text-sm text-muted">{aiOnly.length === 1 ? '1 topic has' : `${aiOnly.length} topics have`} only AI-written questions</p>}
      {due && answered < total && (
        <section aria-label="Planned review" className={`${card} mt-6 flex items-center justify-between gap-4 p-6 phone:flex-col phone:items-stretch phone:p-4`}>
          <div><p className="text-sm text-muted">Planned review · AP Statistics</p><p className="mt-1 text-2xl font-semibold tracking-tight">{skillName(due)}</p></div>
          <a href="#practice/review" className={`${primary} tnum flex shrink-0 items-center justify-center gap-2 phone:min-h-11`}><Play size={14} fill="currentColor" />{answered ? `Continue, ${total - answered} left` : `Start ${total} questions`}</a>
        </section>
      )}
      {ap ? <>
        <h2 className="mt-8 text-xl font-semibold tracking-tight phone:mt-6">Choose a course</h2>
        <nav aria-label="Courses" className="mt-3 flex flex-wrap gap-2">
          {aps.map((x) => { const course = courseFor(x); return (
            <a key={x} href={practiceLink(x)} aria-current={x === ap ? 'true' : undefined} className={`flex items-center gap-2 rounded-[10px] text-sm phone:min-h-11 ${x === ap ? 'border-2 border-ink bg-surface-2 px-[15px] py-[7px] font-semibold' : 'border border-edge bg-surface px-4 py-2 font-medium hover:border-muted'}`}>
              <span className={`mark size-2.5 rounded-full ${course ? dot[course] : 'bg-muted'}`} />AP {x}</a>) })}
        </nav>
        <ul aria-label={`AP ${ap} topics`} className={`${card} mt-5 divide-y divide-line`}>
          {ap === 'Statistics' && mySkills.length > 0 && (
            <li className="grid grid-cols-[240px_minmax(0,1fr)] gap-x-4 px-6 py-3 phone:grid-cols-[minmax(0,1fr)] phone:px-2">
              <h3 className="py-2 text-sm font-medium phone:px-3">Your own questions</h3>
              <div className="grid grid-cols-2 phone:grid-cols-[minmax(0,1fr)]">{mySkills.map((k) => <a key={k} href={practiceLink('review', k)} className={rowLink}><span className="min-w-0 flex-1 font-medium">{k}</span>{study.mastery[k] !== undefined && <span className="tnum text-muted">{pct(study.mastery[k])}%</span>}<ChevronRight size={16} className="shrink-0 text-muted" /></a>)}</div>
            </li>
          )}
          {maps[ap]!.map((u) => <UnitRow key={u.n} ap={ap} unit={u} has={has} />)}
        </ul>
      </> : <p className="mt-6 text-muted">Practice has questions for AP Chemistry, Statistics, Microeconomics and Macroeconomics. <a href="#classes" className="font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent">Add one in Classes</a></p>}
    </div>
  )
}

const rowLink = 'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2 phone:min-h-11'

/** Every unit is listed. The topics without questions stand in one line, with the unit's own page on Khan Academy. */
function UnitRow({ ap, unit, has }: { ap: string; unit: Unit; has: (t: Topic) => boolean }) {
  const study = useStudy()
  const missing = unit.topics.filter((t) => !has(t))
  return (
    <li className="grid grid-cols-[240px_minmax(0,1fr)] gap-x-4 px-6 py-3 phone:grid-cols-[minmax(0,1fr)] phone:px-2">
      <h3 className="py-2 text-sm text-muted phone:px-3"><span className="tnum">Unit {unit.n}</span> · {unit.name}</h3>
      <div>
        <div className="grid grid-cols-2 phone:grid-cols-[minmax(0,1fr)]">{unit.topics.filter(has).map((t) => (
          <a key={t.n} href={practiceLink(ap, t.n)} className={rowLink}><StatusDot status={statusAt(study, keyOf(ap, t.n))} /><span className="tnum w-8 shrink-0 text-muted">{t.n}</span><span className="min-w-0 flex-1 font-medium">{t.name}</span><ChevronRight size={16} className="shrink-0 text-muted" /></a>
        ))}</div>
        {missing.length > 0 && <p className="tnum px-3 py-1 text-sm text-muted">No questions yet: {missing.map((t) => t.n).join(', ')}. <a href={unit.khan} target="_blank" rel="noreferrer" aria-label={`Practice this unit on Khan Academy, Unit ${unit.n}, opens in a new tab`} className="inline-flex min-h-6 items-center gap-1 font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11">Practice this unit on Khan Academy<ArrowUpRight size={14} aria-hidden /></a></p>}
      </div>
    </li>
  )
}

/** The file's questions a topic is still missing, or null when it has some or the bank has none. The student's own stay as they are. */
export function withBank(saved: readonly Asked[], bank: readonly Asked[]): Asked[] | null {
  if (saved.some((q) => q.bank)) return null
  const more = bank.filter((q) => !saved.some((x) => x.prompt === q.prompt))
  return more.length ? [...saved, ...more] : null
}

function TopicPractice({ ap, topic }: { ap: string; topic: Topic }) {
  const key = keyOf(ap, topic.n)
  const [draws, setDraws] = useState(0)
  useEffect(() => { if (!getState().topics?.[key]?.questions?.length && drillTopics.includes(key)) update(newNumbers(getState(), key)) }, [key])
  // A unit's file of questions is fetched only when one of its topics is opened, and saved with the topic.
  const [load, setLoad] = useState<'loading' | 'failed' | ''>(() => (bankTopics.has(key) && !getState().topics?.[key]?.questions?.some((q) => q.bank) ? 'loading' : ''))
  const n = maps[ap]!.find((u) => u.topics.includes(topic))!.n
  useEffect(() => {
    if (!bankTopics.has(key)) return
    if (getState().topics?.[key]?.questions?.some((q) => q.bank)) return
    loadBank(ap, n).then((bank) => {
      const questions = withBank(getState().topics?.[key]?.questions ?? [], bank[key] ?? [])
      if (questions) update(saveTopic(getState(), key, { questions }))
      setLoad('')
    }, () => setLoad('failed'))
  }, [ap, n, key])
  const redraw = drillTopics.includes(key) && <button onClick={() => { update(newNumbers(getState(), key)); setDraws(draws + 1); document.querySelector('main')?.scrollTo(0, 0) }} className={small}>New numbers</button>
  const watch = 'flex items-center gap-1.5 text-sm font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11'
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-2">
      <Crumbs items={[['Practice', '#practice'], [`AP ${ap}`, practiceLink(ap)]]} />
      <div className="mt-1 flex items-start justify-between gap-6 phone:flex-col phone:gap-3">
        <h1 className={`${title} leading-tight`}><span className="tnum text-muted">{topic.n}</span> {topic.name}</h1>
        <div className="flex shrink-0 items-center gap-4"><a href={linkTo(key)} className={watch}><Play size={14} />Watch {topic.n}</a>{redraw}</div>
      </div>
      {load === 'loading' && <p role="status" className="mt-6 text-center text-sm text-muted">Loading questions…</p>}
      {load === 'failed' && <p role="alert" className="mt-6 rounded-[10px] bg-miss-wash px-4 py-2.5 text-sm text-miss">These questions could not be loaded. Reload the page to try again.</p>}
      <TopicQuestions key={draws} ap={ap} topic={topic} more={redraw} again={<a href={linkTo(key)} className={watch}><Play size={14} />Watch {topic.n}</a>} />
    </div>
  )
}

function Review({ chosen, done }: { chosen?: string; done: () => void }) {
  const study = useStudy()
  const [skill] = useState(() => chosen ?? practiceSkill(study)) // held for the visit: finishing a topic makes the next one current
  if (!skill) return (
    <div className="px-8 pt-6 phone:px-4 phone:pt-4">
      <h1 className={title}>Nothing left to practice this week</h1>
      <button onClick={done} className={`${primary} mt-6`}>Back to Today</button>
    </div>
  )
  return <Session skill={skill} done={done} />
}

function Session({ skill, done }: { skill: string; done: () => void }) {
  const study = useStudy()
  const phone = usePhone()
  const top = useRef<HTMLHeadingElement>(null)
  const TOTAL = totalFor(skill)
  const [questions] = useState(() => ME ? pickQuestions(ME.items, study.answers, skill).slice(0, TOTAL).map(own) : made)
  const [index, setIndex] = useState(() => sessionAnswers(study, skill).length) // pick up after the last saved answer
  const [picked, setPicked] = useState<string | null>(null)
  const [sure, setSure] = useState<boolean | null>(null)
  const [result, setResult] = useState<{ from?: number; to: number; due: Date } | null>(null)
  const [marked, setMarked] = useState(false)
  const [elim, setElim] = useState(false)
  const [crossed, setCrossed] = useState<string[]>([])
  // Once the session is over, the plan says when the review comes back; until then, the spacing formula does.
  const planned = sessionAnswers(study, skill).length === TOTAL && study.plan.find((s) => s.skill === skill && s.day >= 0 && !isDone(study, s))
  const back = (due: Date) => when(planned ? new Date(NOW.getTime() + (planned.day - TODAY) * 86400000) : due)
  const todays = sessionAnswers(study, skill)
  if (index >= TOTAL) return (
    <div className="px-8 pt-6 phone:px-4 phone:pt-4">
      <h1 ref={top} tabIndex={-1} className={title}>Review done</h1>
      <p className="tnum mt-6 text-[44px] leading-none font-semibold tracking-tight">{todays.filter((a) => a.correct).length} <span className="text-2xl text-muted">of {TOTAL} right</span></p>
      <p className="tnum mt-4 text-sm">{skillName(skill)} is now {pct(study.mastery[skillName(skill)])}%.</p>
      <p className="mt-2 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {back(study.cards[skill].due)}</p>
      <div className="mt-6 flex items-center gap-3"><button onClick={done} className={primary}>Back to Today</button><a href="#practice" className={`${quiet} phone:flex phone:min-h-11 phone:items-center`}>Practice something else</a></div>
    </div>
  )
  const { id, prompt, html, worked, source, choices, correct } = questions[index]
  const checked = result !== null
  const wrong = checked && picked !== correct
  const pick = choices.find((c) => c.k === picked)
  const answer = choices.find((c) => c.k === correct)!.v
  const last = index === TOTAL - 1
  const topic = topicOfSkill(skill)
  const check = () => {
    const patch = recordAnswer(study, { correct: picked === correct, sure: sure === true, ...(id && { q: id }) }, skill)
    update(patch)
    setResult({ from: study.mastery[skillName(skill)], to: patch.mastery[skillName(skill)], due: patch.cards[skill].due })
  }
  const next = () => {
    setIndex(index + 1)
    setPicked(null); setSure(null); setResult(null); setMarked(false); setElim(false); setCrossed([])
    // The last question gives way to "Review done", which has a heading of its own.
    requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); if (phone) bringUp(top.current) })
  }

  return (
    <div className="flex h-full flex-col">
      <p role="status" className="sr-only">{checked ? wrong ? `Not right. The answer is ${correct}.` : 'Right.' : ''}</p>
      <header className="flex items-center justify-between px-8 pt-6 phone:flex-col phone:items-start phone:gap-2 phone:px-4 phone:pt-4">
        <h1 ref={top} tabIndex={-1} className={`scroll-mt-4 ${title}`}>{skillName(skill)} review</h1>
        <div className="flex items-center gap-3" aria-label={`Question ${index + 1} of ${TOTAL}`}>
          <div className="flex gap-1">{Array.from({ length: TOTAL }, (_, i) => <span key={i} className={`mark w-5 self-center rounded-full ${i < index ? 'h-1.5 bg-accent' : i === index ? 'h-2.5 bg-ink' : 'h-1.5 border border-edge'}`} />)}</div>
          <span className="tnum text-sm text-muted">{index + 1} of {TOTAL}</span>
        </div>
      </header>

      <div className={`${pageGrid} mx-auto mt-[5vh] w-full max-w-[1280px] items-start px-8 pb-8 phone:mt-4 phone:items-stretch phone:gap-4 phone:px-4`}>
        <section className={`${card} flex-1 p-7 phone:p-4 ${checked ? 'col-span-7 min-[1280px]:col-span-8' : 'col-span-10 col-start-2 min-[1280px]:col-span-8 min-[1280px]:col-start-3'}`}>
          <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
            <span className="tnum grid size-7 place-items-center rounded bg-ink text-sm font-medium text-bg">{index + 1}</span>
            <button onClick={() => setMarked(!marked)} aria-pressed={marked} className={`flex min-h-6 items-center gap-1.5 text-sm phone:min-h-11 ${marked ? 'text-ink' : 'text-muted'}`}>
              <Bookmark size={16} fill={marked ? 'currentColor' : 'none'} /> Mark for review
            </button>
            <button onClick={() => setElim(!elim)} aria-pressed={elim} aria-label="Cross out choices" className={`ml-auto min-h-6 rounded-md border px-2 py-0.5 text-xs font-medium line-through ${elim ? 'border-ink bg-surface-2 text-ink' : 'border-edge text-muted'} phone:min-h-11`}>ABC</button>
          </div>

          {/* The HTML comes only from the student's own file. docs/PRIVATE-COPY.md says to use only questions you trust. */}
          {html ? <div className="q mt-5 text-[21px] leading-[1.45]" dangerouslySetInnerHTML={{ __html: prompt }} />
            : <p className="mt-5 text-[21px] leading-[1.45]">{prompt}</p>}

          <div role="group" aria-label="Choices" className="mt-6 space-y-2.5">
            {choices.map((c) => {
              const isPick = picked === c.k, isRight = checked && c.k === correct, isWrong = checked && isPick && c.k !== correct
              const out = crossed.includes(c.k)
              return (
                <div key={c.k} className="flex items-center gap-2">
                  <button
                    disabled={checked || out}
                    onClick={() => setPicked(c.k)}
                    aria-pressed={isPick}
                    className={`flex flex-1 items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors phone:min-w-0 phone:flex-wrap phone:gap-x-3 phone:px-3 ${
                      isRight ? 'border-ok bg-ok-wash ring-2 ring-ok' : isWrong ? 'border-miss bg-miss-wash' : isPick ? 'border-ink ring-1 ring-ink' : 'border-edge hover:border-muted'
                    } ${out && !checked ? 'opacity-60' : ''}`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full border text-sm font-medium ${isPick && !checked ? 'mark border-ink bg-ink text-bg' : isRight ? 'mark border-ok bg-ok text-surface' : isWrong ? 'mark border-miss bg-miss text-surface' : 'border-muted'}`}>{isRight ? <><Check size={16} strokeWidth={2.5} aria-hidden /><span className="sr-only">{c.k}</span></> : c.k}</span>
                    {html ? <span className={`text-lg leading-snug ${out ? 'line-through' : ''}`} dangerouslySetInnerHTML={{ __html: c.v }} />
                      : <span className={`tnum text-xl ${out ? 'line-through' : ''}`}>{c.v}</span>}
                    {isRight && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-ok"><Check size={16} /> Correct</span>}
                    {isWrong && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-miss"><X size={16} /> Your answer</span>}
                  </button>
                  {elim && !checked && (
                    <button onClick={() => setCrossed(out ? crossed.filter((x) => x !== c.k) : [...crossed, c.k])} aria-label={out ? `Undo crossing out ${c.k}` : `Cross out ${c.k}`} className="min-h-6 w-12 text-xs text-muted underline-offset-2 hover:underline">{out ? 'Undo' : <span className="line-through">{c.k}</span>}</button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mt-6 flex items-center gap-2 phone:flex-wrap">
            {!checked ? (
              <>
                <span className="text-sm text-muted phone:basis-full">How sure are you?</span>
                <div role="group" aria-label="How sure are you" className="flex gap-2">
                  {[['Not sure', false], ['Sure', true]].map(([label, v]) => (
                    <button key={String(label)} onClick={() => setSure(v as boolean)} aria-pressed={sure === v} className={`rounded-[10px] border px-3 py-1 text-sm ${sure === v ? 'mark border-ink bg-ink text-bg' : 'border-edge'}`}>{label}</button>
                  ))}
                </div>
                <button disabled={!picked || sure === null} onClick={check} className={`${primary} ml-auto min-w-24`}>Check</button>
              </>
            ) : (
              <span className="text-xs text-muted">{source ?? 'Made by Semita. The answer is computed, not written by AI.'}</span>
            )}
          </div>
        </section>

        {result && (
          <aside ref={phone ? bringUp : undefined} className="scroll-mt-4 sticky top-6 col-span-5 space-y-4 min-[1280px]:col-span-4 phone:static">
            {wrong && pick ? (
              <div className={`${card} p-5 phone:px-3`}>
                <p className="font-medium text-miss">{pick.rule}</p>
                {html ? <div className="q mt-3 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: worked }} /> : <Numbers pick={+pick.v} answer={+answer} all={choices.map((c) => +c.v)} text={study.explain === 'text'} />}
                {!html && <p className="tnum mt-2 text-sm">{worked}</p>}
                {topic && <a href={linkTo(topic)} className="mt-3 flex min-h-6 items-center gap-1.5 text-sm font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11"><Play size={14} />Watch {topicOf(topic)!.n}</a>}
              </div>
            ) : (
              <div className="rounded-2xl bg-ok-wash p-5">
                <p className="font-medium text-ok">{sure === false ? 'Right, but you were not sure' : 'Right'}</p>
                {sure === false && <p className="mt-1 text-sm">It still comes back soon, so a lucky guess does not count as mastered.</p>}
                {html && <div className="q mt-3 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: worked }} />}
              </div>
            )}
            <div className={`${card} p-5`}>
              <div className="flex justify-between text-sm"><span>{skillName(skill)}</span><span className="tnum">{result.from === undefined ? 'New' : pct(result.from)} → {pct(result.to)}%</span></div>
              <div className="relative mt-2 h-1.5 rounded-full bg-surface-2">
                <span className="absolute inset-y-0 left-0 rounded-full bg-muted/30" style={{ width: `${pct(result.from ?? 0)}%` }} />
                <span className={`mark absolute inset-y-0 left-0 rounded-full ${wrong ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${pct(result.to)}%` }} />
                {/* A tick where mastery was before this answer: the pale fill alone is too faint. */}
                {result.from !== undefined && <span className="mark absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `calc(${pct(result.from)}% - 1px)` }} />}
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {back(result.due)}</p>
            </div>
            <button autoFocus={!phone} onClick={next} className={`${primary} min-h-10 w-full`}>{last ? 'Finish' : 'Next question'}</button>
          </aside>
        )}
      </div>
    </div>
  )
}
