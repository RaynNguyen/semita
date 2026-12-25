import { useState } from 'react'
import { X } from 'lucide-react'
import type { Choice } from './busy'
import { courseName, DAYS, fmtDur, fmtTime } from './data'
import { kindOf } from './due'
import type { Study } from './engine/types'
import { field, float, primary, quiet } from './ui'

type Result = { plan: Study[]; moved: number; unplaced: number }
type Hours = { opensAt?: [number, number]; dayLimit?: number }

const steps = (from: number, to: number, by: number, current: number) =>
  [...new Set([...Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by), current])].sort((a, b) => a - b)
const box = `${field} px-2 py-1.5`
const heading = 'text-[13px] font-medium text-muted'

export const fitLine = (added: number, waits: number) =>
  `${added} ${added === 1 ? 'fits' : 'fit'}${waits ? `, ${waits} ${waits === 1 ? 'waits' : 'wait'}` : ''}`

/** What re-planning would do, before it does it. */
export function Preview({ plan, result, locked, onApply, onCancel }: { plan: readonly Study[]; result: Result; locked: readonly string[]; onApply: () => void; onCancel: () => void }) {
  const lines = plan.flatMap((s) => {
    const n = result.plan.find((x) => x.id === s.id)
    if (!n || (n.day === s.day && n.start === s.start)) return []
    const to = n.day < 0 ? 'no free time' : `${DAYS[n.day]} ${fmtTime(n.start)}`
    return [{ id: s.id, text: s.day < 0 || n.day < 0 ? `${s.title}: ${to}` : `${s.title}: ${DAYS[s.day]} ${fmtTime(s.start)} to ${to}` }]
  })
  return (
    <div aria-live="polite">
      <p className="text-sm font-medium">{lines.length ? `${result.moved || 'No'} ${result.moved === 1 ? 'session moves' : 'sessions move'}.${result.unplaced ? ` ${result.unplaced} with no free time.` : ''}` : 'Nothing needs to move.'}</p>
      <ul className="tnum mt-1 text-sm text-muted wrap-anywhere">{lines.map((l) => <li key={l.id}>{l.text}</li>)}</ul>
      {locked.length > 0 && <p className="mt-1 text-sm wrap-anywhere">Stays, because it is locked: {locked.join(', ')}</p>}
      <div className="mt-2 flex gap-1">
        <button type="button" autoFocus={!!lines.length} disabled={!lines.length} onClick={onApply} className={primary}>Apply</button>
        <button type="button" autoFocus={!lines.length} onClick={onCancel} className={quiet}>Cancel</button>
      </div>
    </div>
  )
}

/** Study hours, what to plan and re-planning. It changes nothing itself: the Plan page does, so Undo works. */
export function PlanWeek({ plan, opensAt, dayLimit, choices, locked, preview, onHours, onAdd, onReplan, onClose }: {
  plan: readonly Study[]
  opensAt: [number, number]
  dayLimit: number
  choices: readonly Choice[]
  locked: readonly string[] // titles of the locked sessions still to come
  preview: () => Result
  onHours: (patch: Hours) => void
  onAdd: (picked: Choice[]) => void
  onReplan: (result: Result) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [lengths, setLengths] = useState<Record<string, number>>({})
  const [previewing, setPreviewing] = useState<boolean>() // false after Cancel, so focus goes back to the button
  const chosen = choices.filter((c) => picked.includes(c.id)).map((c) => ({ ...c, dur: lengths[c.id] ?? c.dur }))
  const from = (i: 0 | 1, label: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">{label}
      <select value={opensAt[i]} onChange={(e) => onHours({ opensAt: opensAt.map((m, x) => (x === i ? Number(e.target.value) : m)) as [number, number] })} className={`${box} tnum`}>
        {steps(360, 1260, 15, opensAt[i]).map((m) => <option key={m} value={m}>{fmtTime(m)}</option>)}
      </select>
    </label>
  )
  return (
    <div role="dialog" aria-label="My week"
      className={`absolute top-0 right-0 z-30 flex max-h-[min(640px,80dvh)] w-[380px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-2xl ${float} p-4 phone:fixed phone:inset-x-2 phone:top-auto phone:bottom-[calc(var(--tabs)+8px)] phone:z-[45] phone:max-h-[70dvh] phone:w-auto`}>
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-semibold">My week</h2>
        <button type="button" autoFocus onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2"><X size={18} strokeWidth={1.75} /></button>
      </div>
      <section className="flex flex-col gap-2">
        <h3 className={heading}>Study hours</h3>
        {from(0, 'School days from')}
        {from(1, 'Weekends from')}
        <label className="flex items-center justify-between gap-3 text-sm">Most in a day
          <select value={dayLimit} onChange={(e) => onHours({ dayLimit: Number(e.target.value) })} className={`${box} tnum`}>
            {steps(30, 300, 10, dayLimit).map((m) => <option key={m} value={m}>{fmtDur(m)}</option>)}
          </select>
        </label>
        <p className="text-[13px] text-muted">Changing these moves nothing.</p>
      </section>
      <section className="flex flex-col gap-2 border-b border-line pb-4">
        {previewing
          ? <Preview plan={plan} result={preview()} locked={locked} onApply={() => onReplan(preview())} onCancel={() => setPreviewing(false)} />
          : <button type="button" autoFocus={previewing === false} onClick={() => setPreviewing(true)} className={`${quiet} self-start`}>Re-plan my week</button>}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className={heading}>What to plan</h3>
        {choices.length ? (
          <ul className="flex flex-col gap-1">
            {choices.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-sm phone:min-h-11">
                  <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((id) => id !== c.id))} className="size-4 min-h-0! min-w-0! shrink-0 accent-accent" />
                  <span className="min-w-0 wrap-anywhere"><span className="line-clamp-3">{c.title}</span><span className="block text-xs text-muted">{[courseName[c.course], c.work && kindOf(c.work) === 'test' && 'study for this test'].filter(Boolean).join(' · ')}</span></span>
                </label>
                <select aria-label={`Length of ${c.title}`} value={lengths[c.id] ?? c.dur} onChange={(e) => setLengths({ ...lengths, [c.id]: Number(e.target.value) })} className={`${box} tnum`}>
                  {steps(15, 120, 15, c.dur).map((m) => <option key={m} value={m}>{fmtDur(m)}</option>)}
                </select>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Nothing is waiting to be planned.</p>}
        <button type="button" disabled={!chosen.length} onClick={() => onAdd(chosen)} className={`${primary} self-start`}>Add to week</button>
      </section>
    </div>
  )
}
