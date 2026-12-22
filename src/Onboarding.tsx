import { Logo } from './Logo'
import { useEffect, useRef, useState } from 'react'
import { Courses } from './Courses'
import { courseIds } from './data'
import { ACCOUNT, REAL } from './mode'
import { SetupSchoolwork } from './SetupSchoolwork'
import { update, useStudy } from './state'
import { useImport } from './useImport'

// Isometric line drawing in the Hairline manner: one stroke weight, no fills but the page, one accent stroke.
const P = (x: number, y: number, z: number) => `${200 + (x - y) * 0.866},${170 + (x + y) * 0.5 - z}`
function Prism({ x, y, z, w, d, h, accent }: { x: number; y: number; z: number; w: number; d: number; h: number; accent?: boolean }) {
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)]
  const left = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)]
  const right = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)]
  return (
    <g fill="var(--bg)" stroke="var(--ink)" strokeWidth="1.25" strokeLinejoin="round">
      <polygon points={right.join(' ')} />
      <polygon points={left.join(' ')} stroke={accent ? 'var(--accent)' : 'var(--ink)'} />
      <polygon points={top.join(' ')} />
    </g>
  )
}
function Desk() {
  return (
    <svg viewBox="125 -40 235 310" className="w-full phone:hidden" aria-hidden>
      {/* planner card standing behind */}
      <Prism x={-30} y={-70} z={0} w={130} d={6} h={150} />
      {[30, 60, 90, 120].map((z) => <polyline key={z} points={`${P(-24, -64, z)} ${P(94, -64, z)}`} fill="none" stroke="var(--line)" strokeWidth="1.25" />)}
      <polyline points={`${P(10, -64, 60)} ${P(40, -64, 60)}`} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
      {/* book stack */}
      <Prism x={0} y={0} z={0} w={110} d={70} h={16} />
      <Prism x={8} y={6} z={16} w={96} d={60} h={14} accent />
      <Prism x={-4} y={10} z={30} w={104} d={56} h={12} />
    </svg>
  )
}

const steps = ['Your courses', 'Bring in your schoolwork', 'How can Semita help?']

function Seg({ label, opts, val, set }: { label: string; opts: string[]; val: string; set: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-full bg-surface-2 p-0.5">
      {opts.map((o) => <button key={o} aria-pressed={val === o} onClick={() => set(o)} className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${val === o ? 'bg-surface font-medium shadow-[0_1px_2px_rgb(0_0_0/.08)]' : 'text-muted'}`}>{o}</button>)}
    </div>
  )
}

export function Onboarding({ done }: { done: () => void }) {
  const saved = useStudy()
  const [step, setStep] = useState(0)
  const work = useImport()
  const [startPlan, setStartPlan] = useState(saved.startPlan)
  const [explain, setExplain] = useState(saved.explain)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [step])

  // Schoolwork is saved once, at the end, so going back and changing an answer never leaves old items behind.
  const next = () => {
    if (step < steps.length - 1) return setStep(step + 1)
    update({ deadlines: work.deadlines, startPlan, explain })
    done()
  }

  return (
    // Dropping a file anywhere must not make the browser leave the page.
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (step === 1) void work.add([...e.dataTransfer.files]) }}
      className="mx-auto grid min-h-screen max-w-[1120px] grid-cols-[minmax(0,1fr)_380px] items-center gap-16 px-10 phone:min-h-dvh phone:grid-cols-[minmax(0,1fr)] phone:items-stretch phone:px-4 phone:pt-[env(safe-area-inset-top)] phone:pb-[env(safe-area-inset-bottom)]">
      <div className="flex min-h-[688px] flex-col py-6 phone:min-h-0">
        <p><Logo size={20} /></p>
        <div role="img" aria-label={`Step ${step + 1} of ${steps.length}`} className="mt-6 flex gap-1.5">{steps.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-surface-2'}`} />)}</div>
        <h1 ref={title} tabIndex={-1} className="mt-8 font-display text-[40px] leading-tight font-medium outline-none phone:text-[32px]">{steps[step]}</h1>
        {step === 0 && <div className="mt-8"><Courses /></div>}
        {step === 1 && <SetupSchoolwork work={work} />}
        {step === 2 && (
          <div className="mt-8 divide-y divide-line">
            <div className="flex items-center justify-between gap-6 py-4 phone:flex-col phone:items-start phone:gap-3">
              <span>Help me get started<span className="mt-1 block text-sm text-muted">Today shows a plan like “When it’s 4:00, I’ll open my review.”</span></span>
              <Seg label="Help me get started" opts={['Off', 'On']} val={startPlan ? 'On' : 'Off'} set={(v) => setStartPlan(v === 'On')} />
            </div>
            {!REAL && <div className="flex items-center justify-between gap-6 py-4 phone:flex-col phone:items-start phone:gap-3">
              <span>Explain my mistakes with<span className="mt-1 block text-sm text-muted">Only changes how Practice looks.</span></span>
              <Seg label="Explain my mistakes with" opts={['Diagram', 'Text']} val={explain === 'text' ? 'Text' : 'Diagram'} set={(v) => setExplain(v === 'Text' ? 'text' : 'diagram')} />
            </div>}
          </div>
        )}
        <div className="mt-auto flex gap-2 pt-8">
          {step > 0 && <button onClick={() => setStep(step - 1)} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Back</button>}
          <button onClick={next} disabled={ACCOUNT && !courseIds.length} className="disabled:opacity-40 rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent">{step === 1 && !work.files.length ? 'Skip for now' : 'Continue'}</button>
        </div>
      </div>
      <Desk />
    </div>
  )
}
