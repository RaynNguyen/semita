import { useEffect, useMemo, useRef, useState } from 'react'
import { courseName, type Course } from './data'
import { addSchoolwork, readFiles, type SchoolFile } from './imports'
import { SetupSchoolwork } from './SetupSchoolwork'
import { update, useStudy } from './state'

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

const steps = ['Your courses', 'Bring in your schoolwork', 'How do you usually work?']
const courses = Object.keys(courseName) as Course[]
const dot: Record<Course, string> = { stats: 'bg-stats', chem: 'bg-chem', lit: 'bg-lit', span: 'bg-span' }

function Seg({ label, opts, val, set }: { label: string; opts: string[]; val: string; set: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-surface-2 p-0.5">
      {opts.map((o) => <button key={o} aria-pressed={val === o} onClick={() => set(o)} className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${val === o ? 'bg-surface font-medium shadow-[0_1px_2px_rgb(0_0_0/.08)]' : 'text-muted'}`}>{o}</button>)}
    </div>
  )
}

export function Onboarding({ done }: { done: () => void }) {
  const { deadlines } = useStudy()
  const [step, setStep] = useState(0)
  const [on, setOn] = useState(courses)
  const [files, setFiles] = useState<SchoolFile[]>([])
  const [picks, setPicks] = useState<Record<string, Course>>({})
  const [problem, setProblem] = useState('')
  const [a, setA] = useState<Record<number, number>>({ 0: 1, 1: 2, 2: 1, 3: 0 })
  const [look, setLook] = useState('Diagrams')
  const found = useMemo(() => readFiles(files), [files])
  const result = addSchoolwork(found.items, deadlines, on, picks)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [step])

  // A file with the same name replaces the earlier one.
  const keep = (next: SchoolFile[]) => setFiles((old) => [...old.filter((f) => !next.some((n) => n.name === f.name)), ...next])
  const read = async (load: () => Promise<SchoolFile[]>) => {
    setProblem('')
    try { keep(await load()) } catch (e) { setProblem(e instanceof Error ? e.message : String(e)) }
  }
  const add = (list: File[]) => read(() => Promise.all(list.map(async (f) => {
    if (f.size > 2_000_000) throw new Error(f.name + ' is larger than 2 MB.')
    return { name: f.name, text: await f.text().catch(() => { throw new Error(f.name + ' could not be read.') }) }
  })))
  const sample = () => read(() => Promise.all(['schoology.ics', 'powerschool.csv'].map(async (name) => {
    const res = await fetch('/samples/' + name)
    if (!res.ok) throw new Error('The sample files could not be opened.')
    return { name, text: await res.text() }
  })))
  // Saved once, at the end, so going back and changing an answer never leaves old items behind.
  const next = () => {
    if (step < steps.length - 1) return setStep(step + 1)
    update({ deadlines: result.deadlines })
    done()
  }

  return (
    // Dropping a file anywhere must not make the browser leave the page.
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (step === 1) add([...e.dataTransfer.files]) }}
      className="mx-auto grid min-h-screen max-w-[1120px] grid-cols-[minmax(0,1fr)_380px] items-center gap-16 px-10">
      <div className="flex min-h-[688px] flex-col py-6">
        <p className="font-display text-xl text-accent">Semita</p>
        <div role="img" aria-label={`Step ${step + 1} of ${steps.length}`} className="mt-6 flex gap-1.5">{steps.map((s, i) => <span key={s} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-surface-2'}`} />)}</div>
        <h1 ref={title} tabIndex={-1} className="mt-8 font-display text-[40px] leading-tight font-medium outline-none">{steps[step]}</h1>
        {step === 0 && (
          <>
            <p className="mt-2 text-muted">Imported work from a course that is off is left out.</p>
            <div className="mt-8 divide-y divide-line">
              {courses.map((c) => (
                <label key={c} className="flex cursor-pointer items-center gap-3 py-4">
                  <span className={`size-2.5 rounded-full ${on.includes(c) ? dot[c] : 'bg-line'}`} />
                  <span className={`flex-1 ${on.includes(c) ? '' : 'text-muted'}`}>{courseName[c]}</span>
                  <input type="checkbox" checked={on.includes(c)} disabled={on.length === 1 && on[0] === c} className="size-5 accent-accent"
                    onChange={(e) => setOn(courses.filter((x) => (x === c ? e.target.checked : on.includes(x))))} />
                </label>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <SetupSchoolwork files={files} rows={result.rows} errors={problem ? [problem, ...found.errors] : found.errors} picks={picks}
            pick={(text, course) => setPicks(({ [text]: _, ...rest }) => (course ? { ...rest, [text]: course } : rest))}
            add={add} remove={(name) => setFiles(files.filter((f) => f.name !== name))} sample={sample} />
        )}
        {step === 2 && (
          <>
            <p className="mt-2 text-muted">This sets your first plan. After a week, Semita follows what you actually do.</p>
            <div className="mt-8 divide-y divide-line">
              {traits.map((t, i) => (
                <div key={t} className="flex items-center justify-between py-3.5">
                  <span>{t}</span>
                  <Seg label={t} opts={scale} val={scale[a[i]]} set={(v) => setA({ ...a, [i]: scale.indexOf(v) })} />
                </div>
              ))}
              <div className="flex items-center justify-between py-3.5">
                <span>Show me things as <span className="text-sm text-muted">(only changes the look)</span></span>
                <Seg label="Show me things as" opts={['Diagrams', 'Text', 'Practice first']} val={look} set={setLook} />
              </div>
            </div>
          </>
        )}
        <div className="mt-auto flex gap-2 pt-8">
          {step > 0 && <button onClick={() => setStep(step - 1)} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Back</button>}
          <button onClick={next} className="rounded-lg bg-accent px-5 py-2 text-sm font-medium text-on-accent">Continue</button>
        </div>
      </div>
      <Desk />
    </div>
  )
}
