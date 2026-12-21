import { ArrowRight, Play } from 'lucide-react'
import { before, dayMinutes, DAYS, fmtTime, mastery, TODAY } from './data'

const today = before.filter((s) => s.day === TODAY)
const week = dayMinutes(before)
const tone: Record<string, string> = { stats: 'bg-stats-wash text-stats', chem: 'bg-chem-wash text-chem' }

export function Dashboard({ go }: { go: (s: 'plan' | 'practice') => void }) {
  const H0 = 15, H1 = 21, PX = 34
  return (
    <div className="px-8 pt-6 pb-8">
      <h1 className="font-display text-[30px] font-medium">Monday, January 11</h1>
      <p className="tnum mt-1 text-sm text-muted">{today.length} sessions today · {today.reduce((a, s) => a + s.dur, 0)} min</p>

      <div className="mt-6 grid grid-cols-[1.25fr_1fr] gap-5">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex gap-5">
            <div className="relative w-[160px] shrink-0" style={{ height: (H1 - H0) * PX }} aria-label="Today's timeline">
              {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * PX }}>
                  <span className="absolute -top-2 left-0 bg-surface pr-1 text-[10px] text-muted">{H0 + i - 12} PM</span>
                </div>
              ))}
              {today.map((s, i) => (
                <div key={s.id} className={`absolute right-0 left-10 rounded-md px-2 py-1 text-xs font-medium ${tone[s.course]} ${i === 0 ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`} style={{ top: ((s.start - H0 * 60) / 60) * PX, height: (s.dur / 60) * PX - 2 }}>
                  <span className="block truncate">{s.title}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-1 flex-col">
              <p className="text-sm text-muted">Next up · {fmtTime(today[0].start)}</p>
              <p className="mt-1 font-display text-2xl font-medium">Standard error review</p>
              <p className="mt-2 text-sm leading-[1.45]">Your weakest Unit 4 skill. 8 questions, about 40 minutes.</p>
              <button onClick={() => go('practice')} className="mt-auto flex w-fit items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent"><Play size={14} fill="currentColor" /> Start session</button>
            </div>
          </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">AP Statistics · Unit 4 test</p>
          <p className="font-display text-[44px] leading-none font-medium tnum mt-2">7 <span className="text-2xl text-muted">days</span></p>
          <div className="mt-auto flex items-end gap-2 pt-5" aria-label="Planned study minutes this week">
            {week.map((m, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <div className={`w-full rounded-t ${i === TODAY ? 'bg-accent' : 'bg-accent/35'}`} style={{ height: 6 + m * 0.6 }} />
                <span className={`text-[11px] ${i === TODAY ? 'font-medium text-ink' : 'text-muted'}`}>{DAYS[i][0]}</span>
              </div>
            ))}
            <div className="flex flex-col items-center gap-1.5">
              <div className="grid h-14 w-7 place-items-center rounded bg-miss-wash text-[11px] font-medium text-miss">Test</div>
              <span className="text-[11px] text-muted">M</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">Unit 4 skills</p>
          <ul className="mt-3 space-y-3">
            {mastery.map(([k, v]) => (
              <li key={k}>
                <div className="flex justify-between text-sm"><span>{k}</span><span className={`tnum ${v < 50 ? 'text-miss' : 'text-muted'}`}>{v}%</span></div>
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-2"><div className={`h-full rounded-full ${v < 50 ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${v}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col rounded-2xl bg-miss-wash p-5">
          <p className="text-sm text-miss">Falling behind</p>
          <p className="mt-1 font-display text-2xl font-medium">AP Chemistry</p>
          <div className="mt-3 flex gap-2">
            {['Lab 3', 'Unit 5 HW'].map((x) => <span key={x} className="rounded-md bg-surface px-2.5 py-1 text-sm">{x}</span>)}
          </div>
          <button onClick={() => go('plan')} className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline">Make a catch-up plan <ArrowRight size={14} /></button>
        </section>
      </div>
    </div>
  )
}
