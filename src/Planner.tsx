import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DAY_LIMIT, dayMinutes, DAYS, deadlines, demoWeek, FIRST_DATE, fmtDur, fmtTime, TODAY } from './data'
import { squeeze } from './engine/planner'

const H0 = 14, H1 = 22, PXH = 68, GUT = 56
const tone: Record<string, string> = {
  stats: 'bg-stats-wash text-stats', chem: 'bg-chem-wash text-chem', lit: 'bg-lit-wash text-lit', span: 'bg-span-wash text-span',
}
const col = (d: number) => `calc(${GUT}px + (100% - ${GUT}px) * ${d} / 7)`
const colW = `calc((100% - ${GUT}px) / 7)`

// "I'm busy the next 2 days", counted from today.
const block = { type: 'block', from: TODAY, to: TODAY + 1 } as const
const blocked = DAYS.map((_, d) => d).filter((d) => d >= block.from && d <= block.to)
const label = (d: number) => `${DAYS[d]} ${FIRST_DATE + d}`

export function Planner() {
  const [squeezed, setSqueezed] = useState(false)
  const [asking, setAsking] = useState(false)
  const [open, setOpen] = useState<string | null>('se')
  const result = useMemo(() => squeeze(demoWeek, block, { today: TODAY }), [])
  // Render in a fixed order so each block keeps its element and slides to its new slot.
  const data = squeezed ? demoWeek.map((s) => result.plan.find((x) => x.id === s.id)!) : demoWeek
  const busy = squeezed ? blocked : []
  const mins = dayMinutes(data)
  const total = mins.reduce((a, b) => a + b, 0)

  const apply = () => { setSqueezed(true); setAsking(false); setOpen('se') }

  return (
    <div className="flex h-full flex-col px-8 pt-6 pb-4">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium">January 2027</h1>
          <p className="tnum mt-1 text-sm text-muted">
            {squeezed ? `Squeezed into ${DAYS.length - blocked.length} days` : 'Jan 11 – 17'} · {data.length} sessions · {fmtDur(total)} · Unit 4 test in 7 days
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2" aria-label="Previous week"><ChevronLeft size={18} /></button>
          <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2" aria-label="Next week"><ChevronRight size={18} /></button>
          {squeezed ? (
            <button onClick={() => { setSqueezed(false); setOpen('se') }} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Undo squeeze</button>
          ) : (
            <button onClick={() => { setAsking(true); setOpen(null) }} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent">I'm busy…</button>
          )}
        </div>
      </header>

      <div className="relative mt-5 flex-1">
        {/* day headers */}
        <div className="relative h-[92px]">
          {DAYS.map((d, i) => (
            <div key={d} className="absolute top-0 flex flex-col items-center" style={{ left: col(i), width: colW }}>
              <span className="text-xs text-muted">{d}</span>
              <span className={`tnum mt-1 grid size-9 place-items-center rounded-full text-[22px] ${i === TODAY ? 'bg-accent text-on-accent' : ''}`}>{FIRST_DATE + i}</span>
              <span className="mt-2 h-1 w-[calc(100%-28px)] overflow-hidden rounded-full bg-surface-2" title={`${mins[i]} min planned`}>
                <span className={`block h-full rounded-full transition-[width] duration-500 ${mins[i] > DAY_LIMIT ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${Math.min(100, (mins[i] / 120) * 100)}%` }} />
              </span>
            </div>
          ))}
          {deadlines.map((x) => (
            <span key={x.title} className={`absolute top-[70px] truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${tone[x.course]}`} style={{ left: `calc(${col(x.day)} + 3px)`, maxWidth: `calc(${colW} - 6px)` }}>{x.title}</span>
          ))}
        </div>

        {/* time grid */}
        <div className="relative" style={{ height: (H1 - H0) * PXH }}>
          {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
            <div key={i} className="absolute right-0 border-t border-line" style={{ top: i * PXH, left: GUT }}>
              {i < H1 - H0 && <span className="absolute -top-2 -left-[52px] w-11 text-right text-[11px] text-muted">{H0 + i - 12} PM</span>}
            </div>
          ))}
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="absolute top-[-92px] bottom-0 border-l border-line" style={{ left: col(i) }} />)}
          {[0, 1, 2, 3, 4].filter((d) => !busy.includes(d)).map((d) => (
            <div key={d} className="hatch absolute top-0" style={{ left: `calc(${col(d)} + 1px)`, width: `calc(${colW} - 1px)`, height: (70 / 60) * PXH }}>
              {d === 0 && <span className="ml-2 text-[11px] text-muted">School</span>}
            </div>
          ))}
          {busy.map((d) => (
            <div key={d} className="hatch absolute inset-y-0 grid place-items-center" style={{ left: `calc(${col(d)} + 1px)`, width: `calc(${colW} - 1px)` }}>
              <span className="rounded bg-bg px-2 py-0.5 text-sm font-medium text-muted">Busy</span>
            </div>
          ))}
          {asking && !squeezed && (
            <div className="absolute top-[-96px] bottom-0 rounded-md border-[1.5px] border-dashed border-accent/60 bg-accent/[.07]" style={{ left: col(block.from), width: `calc(${colW} * ${blocked.length})` }} />
          )}

          {data.map((s) => {
            const top = ((s.start - H0 * 60) / 60) * PXH + 1
            const h = (s.dur / 60) * PXH - 2
            const hasWhy = !!s.why && (squeezed ? s.moved : true)
            return (
              <div key={s.id} className="ev absolute" style={{ top, height: h, left: `calc(${col(s.day)} + 3px)`, width: `calc(${colW} - 6px)` }}>
                <button onClick={() => hasWhy && setOpen(open === s.id ? null : s.id)} className={`flex size-full flex-col items-start overflow-hidden rounded-md px-2 text-left ${h < 24 ? 'py-0.5' : 'py-1'} ${tone[s.course]}`}>
                  <span className={`block w-full shrink-0 truncate text-xs font-medium ${hasWhy ? 'pr-3' : ''}`}>{s.title}</span>
                  {h >= 36 && <span className="tnum block text-[11px] opacity-75">{fmtTime(s.start)} – {fmtTime(s.start + s.dur)}</span>}
                  {hasWhy && <span className="absolute top-1.5 right-1.5 size-[7px] rounded-full bg-why" aria-label="Why this moved" />}
                </button>
                {open === s.id && hasWhy && (
                  <div className={`absolute top-[-4px] z-20 w-[248px] rounded-[10px] bg-surface px-3.5 pt-3 pb-3.5 shadow-[0_2px_6px_rgb(30_25_20/.08),0_12px_32px_-6px_rgb(30_25_20/.12)] ${s.day >= 5 ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'}`}>
                    <p className="flex items-center gap-1.5 text-[13px] font-medium text-why"><span className="size-[7px] rounded-full bg-why" />Why here?</p>
                    <p className="mt-1 text-sm leading-[1.45]">{s.why}</p>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {asking && !squeezed && (
          <div className="glass absolute bottom-2 left-1/2 z-30 w-[600px] -translate-x-1/2 rounded-2xl border border-white/60 p-4 shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)]">
            <input autoFocus defaultValue="I'm busy the next 2 days" className="w-full rounded-[10px] border-[1.5px] border-accent bg-surface px-3.5 py-2.5 text-[15px] outline-none" />
            <div className="mt-3.5 flex items-center gap-2">
              <div className="flex-1">
                <p className="text-[15px] font-medium">Block {blocked.map(label).join(' and ')}?</p>
                <p className="text-[13px] text-muted">{result.moved.length} sessions move. The test date stays.</p>
              </div>
              <button onClick={() => setAsking(false)} className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Pick dates</button>
              <button onClick={apply} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent">Squeeze my week</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
