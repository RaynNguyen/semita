import { useState } from 'react'
import { Bookmark, CalendarClock, Check, X } from 'lucide-react'
import { DAYS, demoWeek, FIRST_DATE, fmtTime, TODAY } from './data'
import { nextReview, updateMastery } from './engine/learning'
import { generateQuestion } from './engine/questions'
import { toView } from './engine/view'

const TOTAL = 8
const FIRST_SEED = 2380164672 // shuffles the approved first question into A 12, B 2, C 0.33, D 2.03
const NOW = new Date(2027, 0, FIRST_DATE + TODAY, 16) // the demo's fixed clock
const startMastery = demoWeek.find((s) => s.skill === 'SE')!.mastery!

const questions = Array.from({ length: TOTAL }, (_, i) => {
  const seed = (FIRST_SEED + Math.imul(i, 0x9e3779b9)) >>> 0
  return toView(generateQuestion('se', seed, i === 0 ? { n: 36, s: 12 } : undefined))
})
const pct = (p: number) => Math.round(p * 100)
const daysUntil = (due: Date) => Math.round((due.getTime() - NOW.getTime()) / 86400000)
const when = (due: Date) => daysUntil(due) === 1 ? `tomorrow at ${fmtTime(due.getHours() * 60)}` : `on ${DAYS[(TODAY + daysUntil(due)) % 7]}`

function NumberLine({ picked, correct, all }: { picked: number; correct: number; all: number[] }) {
  const max = Math.ceil(Math.max(...all) / 4) * 4
  const X = (v: number) => 12 + (v / max) * 296
  const away = Math.abs(picked - correct).toFixed(2)
  const mid = (X(picked) + X(correct)) / 2
  return (
    <svg viewBox="0 0 320 64" className="w-full" role="img" aria-label={`Your answer is ${away} away from the correct answer`}>
      <line x1="12" y1="36" x2="308" y2="36" stroke="var(--line)" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4].map((i) => (i * max) / 4).map((t) => (
        <g key={t}><line x1={X(t)} y1="32" x2={X(t)} y2="40" stroke="var(--line)" /><text x={X(t)} y="56" textAnchor="middle" fontSize="10" fill="var(--muted)">{t}</text></g>
      ))}
      <path d={`M${X(picked)} 28 Q ${mid} 10 ${X(correct)} 28`} fill="none" stroke="var(--miss)" strokeWidth="1.5" strokeLinecap="round" />
      <text x={Math.max(30, mid)} y="11" textAnchor="middle" fontSize="11" fontWeight="500" fill="var(--miss)">{away} away</text>
      {all.filter((v) => v !== correct && v !== picked).map((v) => <circle key={v} cx={X(v)} cy="36" r="4" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />)}
      <circle cx={X(correct)} cy="36" r="6" fill="var(--accent)" />
      <circle cx={X(picked)} cy="36" r="5.5" fill="var(--miss)" />
    </svg>
  )
}

export function Practice({ done }: { done: () => void }) {
  const [index, setIndex] = useState(0)
  const [mastery, setMastery] = useState(startMastery)
  const [picked, setPicked] = useState<string | null>(null)
  const [sure, setSure] = useState<boolean | null>(null)
  const [checked, setChecked] = useState(false)
  const [marked, setMarked] = useState(false)
  const [elim, setElim] = useState(false)
  const [crossed, setCrossed] = useState<string[]>([])
  const { prompt, worked, choices, correct } = questions[index]
  const wrong = checked && picked !== correct
  const pick = choices.find((c) => c.k === picked)
  const answer = { correct: picked === correct, sure: sure === true }
  const after = updateMastery(answer, mastery)
  const last = index === TOTAL - 1
  const next = () => {
    if (last) return done()
    setMastery(after); setIndex(index + 1)
    setPicked(null); setSure(null); setChecked(false); setMarked(false); setElim(false); setCrossed([])
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-line px-8 py-4">
        <h1 className="font-display text-2xl font-medium">Standard error review</h1>
        <div className="flex items-center gap-3" aria-label={`Question ${index + 1} of ${TOTAL}`}>
          <div className="flex gap-1">{Array.from({ length: TOTAL }, (_, i) => <span key={i} className={`h-1 w-4 rounded-full ${i < index ? 'bg-accent' : i === index ? 'bg-ink' : 'bg-surface-2'}`} />)}</div>
          <span className="tnum text-sm text-muted">{index + 1} of {TOTAL}</span>
        </div>
      </header>

      <div className={`mx-auto flex w-full flex-1 items-start gap-6 px-8 py-8 transition-[max-width] duration-500 ${checked ? 'max-w-[1040px]' : 'max-w-[720px]'}`}>
        <section className="flex-1 rounded-2xl border border-line bg-surface p-7">
          <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
            <span className="tnum grid size-7 place-items-center rounded bg-ink text-sm font-medium text-bg">{index + 1}</span>
            <button onClick={() => setMarked(!marked)} className={`flex items-center gap-1.5 text-sm ${marked ? 'text-ink' : 'text-muted'}`}>
              <Bookmark size={16} fill={marked ? 'currentColor' : 'none'} /> Mark for review
            </button>
            <button onClick={() => setElim(!elim)} aria-pressed={elim} className={`ml-auto rounded-md border px-2 py-0.5 text-xs font-medium line-through ${elim ? 'border-ink text-ink' : 'border-line text-muted'}`}>ABC</button>
          </div>

          <p className="mt-5 font-display text-[21px] leading-[1.45]">
            {prompt}
          </p>

          <div className="mt-6 space-y-2.5">
            {choices.map((c) => {
              const isPick = picked === c.k, isRight = checked && c.k === correct, isWrong = checked && isPick && c.k !== correct
              const out = crossed.includes(c.k)
              return (
                <div key={c.k} className="flex items-center gap-2">
                  <button
                    disabled={checked || out}
                    onClick={() => setPicked(c.k)}
                    className={`flex flex-1 items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors ${
                      isRight ? 'border-accent bg-accent-wash' : isWrong ? 'border-miss bg-miss-wash' : isPick ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-muted'
                    } ${out ? 'opacity-45' : ''}`}
                  >
                    <span className={`grid size-7 place-items-center rounded-full border text-sm font-medium ${isPick && !checked ? 'border-ink bg-ink text-bg' : isRight ? 'border-accent bg-accent text-on-accent' : isWrong ? 'border-miss bg-miss text-surface' : 'border-muted'}`}>{c.k}</span>
                    <span className={`tnum font-display text-xl ${out ? 'line-through' : ''}`}>{c.v}</span>
                    {isRight && <span className="ml-auto flex items-center gap-1 text-sm font-medium text-accent"><Check size={16} /> Correct</span>}
                    {isWrong && <span className="ml-auto flex items-center gap-1 text-sm font-medium text-miss"><X size={16} /> Your answer</span>}
                  </button>
                  {elim && !checked && (
                    <button onClick={() => setCrossed(out ? crossed.filter((x) => x !== c.k) : [...crossed, c.k])} className="w-12 text-xs text-muted underline-offset-2 hover:underline">{out ? 'Undo' : <span className="line-through">{c.k}</span>}</button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mt-6 flex items-center gap-2">
            {!checked ? (
              <>
                <span className="text-sm text-muted">How sure are you?</span>
                {[['Not sure', false], ['Sure', true]].map(([label, v]) => (
                  <button key={String(label)} onClick={() => setSure(v as boolean)} className={`rounded-full border px-3 py-1 text-sm ${sure === v ? 'border-ink bg-ink text-bg' : 'border-line'}`}>{label}</button>
                ))}
                <button disabled={!picked || sure === null} onClick={() => setChecked(true)} className="ml-auto rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent disabled:opacity-40">Check</button>
              </>
            ) : (
              <span className="text-xs text-muted">Made by Semita. The answer is computed, not written by AI.</span>
            )}
          </div>
        </section>

        {checked && (
          <aside className="w-[340px] shrink-0 space-y-4">
            {wrong && pick ? (
              <div className="rounded-2xl bg-miss-wash p-5">
                <p className="font-medium text-miss">{pick.rule}</p>
                <div className="mt-3"><NumberLine picked={pick.v} correct={choices.find((c) => c.k === correct)!.v} all={choices.map((c) => c.v)} /></div>
                <p className="tnum mt-2 text-sm">{worked}</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-accent-wash p-5">
                <p className="font-medium text-accent">{sure === false ? 'Right, but you were not sure' : 'Right'}</p>
                <p className="mt-1 text-sm">{sure === false ? 'It still comes back soon, so a lucky guess does not count as mastered.' : 'This skill moves further out in your plan.'}</p>
              </div>
            )}
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex justify-between text-sm"><span>Standard error</span><span className="tnum">{pct(mastery)} → {pct(after)}%</span></div>
              <div className="relative mt-2 h-1.5 rounded-full bg-surface-2">
                <span className="absolute inset-y-0 left-0 rounded-full bg-muted/30" style={{ width: `${pct(mastery)}%` }} />
                <span className={`absolute inset-y-0 left-0 rounded-full ${wrong ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${pct(after)}%` }} />
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {when(nextReview(answer, NOW).due)}</p>
            </div>
            <button onClick={next} className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-on-accent">{last ? 'Finish' : 'Next question'}</button>
          </aside>
        )}
      </div>
    </div>
  )
}
