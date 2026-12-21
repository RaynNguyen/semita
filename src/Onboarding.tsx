import { useState } from 'react'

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
    <svg viewBox="125 -40 235 310" className="w-full" aria-hidden>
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

const traits = ['I plan my week before it starts', 'I put off starting assignments', 'I get anxious before tests', 'I lose track of due dates']
const scale = ['Rarely', 'Sometimes', 'Often']

export function Onboarding({ done }: { done: () => void }) {
  const [a, setA] = useState<Record<number, number>>({ 0: 1, 1: 2, 2: 1, 3: 0 })
  const [look, setLook] = useState('Diagrams')
  const Seg = ({ opts, val, set }: { opts: string[]; val: string; set: (v: string) => void }) => (
    <div className="flex rounded-full bg-surface-2 p-0.5">
      {opts.map((o) => <button key={o} onClick={() => set(o)} className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${val === o ? 'bg-surface font-medium shadow-[0_1px_2px_rgb(0_0_0/.08)]' : 'text-muted'}`}>{o}</button>)}
    </div>
  )
  return (
    <div className="mx-auto grid min-h-screen max-w-[1120px] grid-cols-[1fr_380px] items-center gap-16 px-10">
      <div>
        <p className="font-display text-xl text-accent">Semita</p>
        <div className="mt-6 flex gap-1.5">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < 3 ? 'bg-accent' : 'bg-surface-2'}`} />)}</div>
        <h1 className="mt-8 font-display text-[40px] leading-tight font-medium">How do you usually work?</h1>
        <p className="mt-2 text-muted">This sets your first plan. After a week, Semita follows what you actually do.</p>
        <div className="mt-8 divide-y divide-line">
          {traits.map((t, i) => (
            <div key={t} className="flex items-center justify-between py-3.5">
              <span>{t}</span>
              <Seg opts={scale} val={scale[a[i]]} set={(v) => setA({ ...a, [i]: scale.indexOf(v) })} />
            </div>
          ))}
          <div className="flex items-center justify-between py-3.5">
            <span>Show me things as <span className="text-sm text-muted">(only changes the look)</span></span>
            <Seg opts={['Diagrams', 'Text', 'Practice first']} val={look} set={setLook} />
          </div>
        </div>
        <div className="mt-8 flex gap-2">
          <button className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Back</button>
          <button onClick={done} className="rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent">Continue</button>
        </div>
      </div>
      <Desk />
    </div>
  )
}
