import { useState } from 'react'
import { Bookmark, CalendarClock, Check, X } from 'lucide-react'

// Numeric distractors come from known mistake rules, so the diagnosis is computed, not guessed.
const n = 36, s = 12
const choices = [
  { k: 'A', v: s, rule: 'Forgot to divide: used s itself' },
  { k: 'B', v: s / Math.sqrt(n), rule: '' },
  { k: 'C', v: s / n, rule: 'Divided by n instead of √n' },
  { k: 'D', v: s / Math.sqrt(n - 1), rule: 'Used n − 1 under the root' },
]
const correct = 'B'
const show = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2))

function NumberLine({ picked }: { picked: string }) {
  const X = (v: number) => 12 + (v / 12) * 296
  const p = choices.find((c) => c.k === picked)!
  const b = choices.find((c) => c.k === correct)!
  return (
    <svg viewBox="0 0 320 64" className="w-full" role="img" aria-label={`Your answer is ${Math.abs(p.v - b.v).toFixed(2)} away from the correct answer`}>
      <line x1="12" y1="36" x2="308" y2="36" stroke="var(--line)" strokeWidth="1.5" />
      {[0, 4, 8, 12].map((t) => (
        <g key={t}><line x1={X(t)} y1="32" x2={X(t)} y2="40" stroke="var(--line)" /><text x={X(t)} y="56" textAnchor="middle" fontSize="10" fill="var(--muted)">{t}</text></g>
      ))}
      <path d={`M${X(p.v)} 28 Q ${(X(p.v) + X(b.v)) / 2} 10 ${X(b.v)} 28`} fill="none" stroke="var(--miss)" strokeWidth="1.5" strokeLinecap="round" />
      <text x={(X(p.v) + X(b.v)) / 2} y="11" textAnchor="middle" fontSize="11" fontWeight="500" fill="var(--miss)">{Math.abs(p.v - b.v).toFixed(2)} away</text>
      {choices.filter((c) => c.k !== correct && c.k !== picked).map((c) => <circle key={c.k} cx={X(c.v)} cy="36" r="4" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />)}
      <circle cx={X(b.v)} cy="36" r="6" fill="var(--accent)" />
      <circle cx={X(p.v)} cy="36" r="5.5" fill="var(--miss)" />
    </svg>
  )
}

export function Practice() {
  const [picked, setPicked] = useState<string | null>(null)
  const [sure, setSure] = useState<boolean | null>(null)
  const [checked, setChecked] = useState(false)
  const [marked, setMarked] = useState(false)
  const [elim, setElim] = useState(false)
  const [crossed, setCrossed] = useState<string[]>([])
  const wrong = checked && picked !== correct
  const pick = choices.find((c) => c.k === picked)

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-line px-8 py-4">
        <h1 className="font-display text-2xl font-medium">Unit 4 practice</h1>
        <div className="flex items-center gap-3" aria-label="Question 4 of 12">
          <div className="flex gap-1">{Array.from({ length: 12 }, (_, i) => <span key={i} className={`h-1 w-4 rounded-full ${i < 3 ? 'bg-accent' : i === 3 ? 'bg-ink' : 'bg-surface-2'}`} />)}</div>
          <span className="tnum text-sm text-muted">4 of 12</span>
        </div>
      </header>

      <div className={`mx-auto flex w-full flex-1 items-start gap-6 px-8 py-8 transition-[max-width] duration-500 ${checked ? 'max-w-[1040px]' : 'max-w-[720px]'}`}>
        <section className="flex-1 rounded-2xl border border-line bg-surface p-7">
          <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
            <span className="tnum grid size-7 place-items-center rounded bg-ink text-sm font-medium text-bg">4</span>
            <button onClick={() => setMarked(!marked)} className={`flex items-center gap-1.5 text-sm ${marked ? 'text-ink' : 'text-muted'}`}>
              <Bookmark size={16} fill={marked ? 'currentColor' : 'none'} /> Mark for review
            </button>
            <button onClick={() => setElim(!elim)} aria-pressed={elim} className={`ml-auto rounded-md border px-2 py-0.5 text-xs font-medium line-through ${elim ? 'border-ink text-ink' : 'border-line text-muted'}`}>ABC</button>
          </div>

          <p className="mt-5 font-display text-[21px] leading-[1.45]">
            A random sample of <i>n</i> = 36 test scores has a standard deviation of <i>s</i> = 12. What is the standard error of the sample mean?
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
                    <span className={`tnum font-display text-xl ${out ? 'line-through' : ''}`}>{show(c.v)}</span>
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
                <button disabled={!picked} onClick={() => setChecked(true)} className="ml-auto rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent disabled:opacity-40">Check</button>
              </>
            ) : (
              <span className="text-xs text-muted">From your photo of OpenStax Introductory Statistics, ch. 7</span>
            )}
          </div>
        </section>

        {checked && (
          <aside className="w-[340px] shrink-0 space-y-4">
            {wrong && pick ? (
              <div className="rounded-2xl bg-miss-wash p-5">
                <p className="font-medium text-miss">{pick.rule}</p>
                <div className="mt-3"><NumberLine picked={pick.k} /></div>
                <p className="tnum mt-2 text-sm">SE = s ÷ √n = 12 ÷ 6 = 2</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-accent-wash p-5">
                <p className="font-medium text-accent">{sure === false ? 'Right, but you were not sure' : 'Right'}</p>
                <p className="mt-1 text-sm">{sure === false ? 'It still comes back soon, so a lucky guess does not count as mastered.' : 'This skill moves further out in your plan.'}</p>
              </div>
            )}
            <div className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex justify-between text-sm"><span>Standard error</span><span className="tnum">{wrong ? '41 → 33%' : '41 → 49%'}</span></div>
              <div className="relative mt-2 h-1.5 rounded-full bg-surface-2">
                <span className="absolute inset-y-0 left-0 rounded-full bg-muted/30" style={{ width: '41%' }} />
                <span className={`absolute inset-y-0 left-0 rounded-full ${wrong ? 'bg-miss' : 'bg-accent'}`} style={{ width: wrong ? '33%' : '49%' }} />
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm"><CalendarClock size={16} className="text-muted" />Back {wrong ? 'tomorrow at 4:00' : 'on Thursday'}</p>
            </div>
            <button onClick={() => { setPicked(null); setSure(null); setChecked(false); setCrossed([]) }} className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-on-accent">Next question</button>
          </aside>
        )}
      </div>
    </div>
  )
}
