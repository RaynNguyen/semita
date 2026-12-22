import { useRef, useState } from 'react'
import { Bookmark, CalendarClock, Check, Play, X } from 'lucide-react'
import { ME, NOW, TODAY, type Item } from './data'
import { generateQuestion } from './engine/questions'
import { toView } from './engine/view'
import { pickQuestions } from './mine'
import { bringUp, usePhone } from './phone'
import { isDone, practiceSkill, recordAnswer, sessionAnswers, SKILL, skillName, totalFor } from './progress'
import { update, useStudy } from './state'
import { linkTo, topicOf, topicOfSkill } from './topics'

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
    <svg viewBox="0 0 320 64" className="w-full" role="img" aria-label={`Your answer is ${away} away from the correct answer`}>
      <line x1="12" y1="36" x2="308" y2="36" stroke="var(--line)" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4].map((i) => (i * max) / 4).map((t) => (
        <g key={t}><line x1={X(t)} y1="32" x2={X(t)} y2="40" stroke="var(--line)" /><text x={X(t)} y="58" textAnchor="middle" fontSize="13" fill="var(--muted)">{t}</text></g>
      ))}
      <path d={`M${X(picked)} 28 Q ${mid} 10 ${X(correct)} 28`} fill="none" stroke="var(--miss)" strokeWidth="1.5" strokeLinecap="round" />
      <text x={Math.max(30, mid)} y="11" textAnchor="middle" fontSize="13" fontWeight="500" fill="var(--miss)">{away} away</text>
      {all.filter((v) => v !== correct && v !== picked).map((v) => <circle key={v} cx={X(v)} cy="36" r="4" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />)}
      <circle cx={X(correct)} cy="36" r="6" fill="var(--accent)" />
      <circle cx={X(picked)} cy="36" r="5.5" fill="var(--miss)" />
    </svg>
  )
}

const Numbers = ({ pick, answer, all, text }: { pick: number; answer: number; all: number[]; text: boolean }) => text
  ? <p className="tnum mt-3 text-sm">You chose {pick}. The answer is {answer}, so you were {Math.abs(pick - answer).toFixed(2)} away.</p>
  : <div className="mt-3"><NumberLine picked={pick} correct={answer} all={all} /></div>

export function Practice({ done }: { done: () => void }) {
  const study = useStudy()
  const [skill] = useState(() => practiceSkill(study)) // held for the visit: finishing a topic makes the next one current
  if (!skill) return (
    <div className="px-8 pt-6 phone:px-4 phone:pt-4">
      <h1 className="font-display text-[30px] font-medium">Nothing left to practice this week</h1>
      <button onClick={done} className="mt-6 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent">Back to Today</button>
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
      <h1 className="font-display text-[30px] font-medium">Review done</h1>
      <p className="tnum mt-6 font-display text-[44px] leading-none font-medium">{todays.filter((a) => a.correct).length} <span className="text-2xl text-muted">of {TOTAL} right</span></p>
      <p className="tnum mt-4 text-sm">{skillName(skill)} is now {pct(study.mastery[skillName(skill)])}%.</p>
      <p className="mt-2 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {back(study.cards[skill].due)}</p>
      <button onClick={done} className="mt-6 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent">Back to Today</button>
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
    top.current?.focus({ preventScroll: true })
    if (phone) bringUp(top.current)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between px-8 pt-6 phone:flex-col phone:items-start phone:gap-2 phone:px-4 phone:pt-4">
        <h1 ref={top} tabIndex={-1} className="scroll-mt-4 font-display text-[30px] font-medium">{skillName(skill)} review</h1>
        <div className="flex items-center gap-3" aria-label={`Question ${index + 1} of ${TOTAL}`}>
          <div className="flex gap-1">{Array.from({ length: TOTAL }, (_, i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i < index ? 'bg-accent' : i === index ? 'bg-ink' : 'bg-surface-2'}`} />)}</div>
          <span className="tnum text-sm text-muted">{index + 1} of {TOTAL}</span>
        </div>
      </header>

      <div className={`mx-auto mt-[5vh] flex w-full items-start gap-6 px-8 pb-8 phone:mt-4 phone:flex-col phone:items-stretch phone:gap-4 phone:px-4 ${checked ? 'max-w-[1040px]' : 'max-w-[720px]'}`}>
        <section className="flex-1 rounded-2xl border border-line bg-surface p-7 phone:p-4">
          <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
            <span className="tnum grid size-7 place-items-center rounded bg-ink text-sm font-medium text-bg">{index + 1}</span>
            <button onClick={() => setMarked(!marked)} aria-pressed={marked} className={`flex items-center gap-1.5 text-sm phone:min-h-11 ${marked ? 'text-ink' : 'text-muted'}`}>
              <Bookmark size={16} fill={marked ? 'currentColor' : 'none'} /> Mark for review
            </button>
            <button onClick={() => setElim(!elim)} aria-pressed={elim} aria-label="Cross out choices" className={`ml-auto rounded-md border px-2 py-0.5 text-xs font-medium line-through ${elim ? 'border-ink text-ink' : 'border-line text-muted'} phone:min-h-11`}>ABC</button>
          </div>

          {/* The HTML comes only from the student's own file. docs/PRIVATE-COPY.md says to use only questions you trust. */}
          {html ? <div className="q mt-5 font-display text-[21px] leading-[1.45]" dangerouslySetInnerHTML={{ __html: prompt }} />
            : <p className="mt-5 font-display text-[21px] leading-[1.45]">{prompt}</p>}

          <div className="mt-6 space-y-2.5">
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
                      isRight ? 'border-accent bg-accent-wash' : isWrong ? 'border-miss bg-miss-wash' : isPick ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-muted'
                    } ${out ? 'opacity-45' : ''}`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full border text-sm font-medium ${isPick && !checked ? 'border-ink bg-ink text-bg' : isRight ? 'border-accent bg-accent text-on-accent' : isWrong ? 'border-miss bg-miss text-surface' : 'border-muted'}`}>{c.k}</span>
                    {html ? <span className={`font-display text-lg leading-snug ${out ? 'line-through' : ''}`} dangerouslySetInnerHTML={{ __html: c.v }} />
                      : <span className={`tnum font-display text-xl ${out ? 'line-through' : ''}`}>{c.v}</span>}
                    {isRight && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-accent"><Check size={16} /> Correct</span>}
                    {isWrong && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-miss"><X size={16} /> Your answer</span>}
                  </button>
                  {elim && !checked && (
                    <button onClick={() => setCrossed(out ? crossed.filter((x) => x !== c.k) : [...crossed, c.k])} aria-label={out ? `Undo crossing out ${c.k}` : `Cross out ${c.k}`} className="w-12 text-xs text-muted underline-offset-2 hover:underline">{out ? 'Undo' : <span className="line-through">{c.k}</span>}</button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mt-6 flex items-center gap-2 phone:flex-wrap">
            {!checked ? (
              <>
                <span className="text-sm text-muted phone:basis-full">How sure are you?</span>
                {[['Not sure', false], ['Sure', true]].map(([label, v]) => (
                  <button key={String(label)} onClick={() => setSure(v as boolean)} aria-pressed={sure === v} className={`rounded-full border px-3 py-1 text-sm ${sure === v ? 'border-ink bg-ink text-bg' : 'border-line'}`}>{label}</button>
                ))}
                <button disabled={!picked || sure === null} onClick={check} className="ml-auto rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent disabled:opacity-40">Check</button>
              </>
            ) : (
              <span className="text-xs text-muted">{source ?? 'Made by Semita. The answer is computed, not written by AI.'}</span>
            )}
          </div>
        </section>

        {result && (
          <aside ref={phone ? bringUp : undefined} className="scroll-mt-4 sticky top-6 w-[340px] shrink-0 space-y-4 phone:static phone:w-full">
            {wrong && pick ? (
              <div className="rounded-2xl bg-miss-wash p-5 phone:px-3">
                <p className="font-medium text-miss">{pick.rule}</p>
                {html ? <div className="q mt-3 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: worked }} /> : <Numbers pick={+pick.v} answer={+answer} all={choices.map((c) => +c.v)} text={study.explain === 'text'} />}
                {!html && <p className="tnum mt-2 text-sm">{worked}</p>}
                {topic && <a href={linkTo(topic)} className="mt-3 flex items-center gap-1.5 text-sm font-medium text-miss hover:underline phone:min-h-11"><Play size={14} />Watch {topicOf(topic)!.n}</a>}
              </div>
            ) : (
              <div className="rounded-2xl bg-accent-wash p-5">
                <p className="font-medium text-accent">{sure === false ? 'Right, but you were not sure' : 'Right'}</p>
                {sure === false && <p className="mt-1 text-sm">It still comes back soon, so a lucky guess does not count as mastered.</p>}
                {html && <div className="q mt-3 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: worked }} />}
              </div>
            )}
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex justify-between text-sm"><span>{skillName(skill)}</span><span className="tnum">{result.from === undefined ? 'New' : pct(result.from)} → {pct(result.to)}%</span></div>
              <div className="relative mt-2 h-1.5 rounded-full bg-surface-2">
                <span className="absolute inset-y-0 left-0 rounded-full bg-muted/30" style={{ width: `${pct(result.from ?? 0)}%` }} />
                <span className={`absolute inset-y-0 left-0 rounded-full ${wrong ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${pct(result.to)}%` }} />
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {back(result.due)}</p>
            </div>
            <button autoFocus={!phone} onClick={next} className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-on-accent">{last ? 'Finish' : 'Next question'}</button>
          </aside>
        )}
      </div>
    </div>
  )
}
