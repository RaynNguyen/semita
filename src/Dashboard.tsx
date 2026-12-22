import { useState } from 'react'
import { ArrowRight, Check, Play } from 'lucide-react'
import { missSession } from './busy'
import { CLOCK as minute, courseName, DAY_LIMIT, dayMinutes, DAYS, fmtTime, GOAL, ME, NOW, TODAY, tone } from './data'
import { catchUpOrder, isDone, practiceSkill, sessionAnswers, skillName, totalFor } from './progress'
import { update, useStudy } from './state'

const date = NOW.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })

export function Dashboard({ go }: { go: (s: 'plan' | 'practice') => void }) {
  const state = useStudy()
  const [ranked, setRanked] = useState(false)
  const { plan, blocked, testDay } = state
  const today = plan.filter((s) => s.day === TODAY).sort((a, b) => a.start - b.start)
  const next = plan.filter((s) => !isDone(state, s) && (s.day > TODAY || (s.day === TODAY && s.start + s.dur > minute)))
    .sort((a, b) => a.day - b.day || a.start - b.start)[0]
  const week = dayMinutes(plan)
  const left = testDay - TODAY
  const skills: [string, number | undefined][] = ME ? ME.skills.map((k) => [k, state.mastery[k]]) : Object.entries(state.mastery)
  const weakest = Object.entries(state.mastery).sort((a, b) => a[1] - b[1])[0]?.[0]
  const late = ME ? [] : catchUpOrder(state)
  const missed = ME ? plan.filter((s) => s.day >= 0 && (s.day < TODAY || (s.day === TODAY && s.start + s.dur <= minute)) && !isDone(state, s)) : []
  const answered = next?.skill ? sessionAnswers(state, next.skill).length : 0
  const total = next?.skill ? totalFor(next.skill) : 0
  const H0 = Math.min(15, ...today.map((s) => Math.floor(s.start / 60)))
  const H1 = Math.max(21, ...today.map((s) => Math.ceil((s.start + s.dur) / 60)))
  const PX = 204 / (H1 - H0)
  const canStart = next?.day === TODAY && !!next.skill && next.skill === practiceSkill(state) && answered < total
  const testChip = <div className="grid h-14 w-7 place-items-center rounded bg-miss-wash text-[11px] font-medium text-miss">Test</div>

  return (
    <div className="px-8 pt-6 pb-8">
      <h1 className="font-display text-[30px] font-medium">{date}</h1>
      <p className="tnum mt-1 text-sm text-muted">{today.length ? `${today.length} session${today.length === 1 ? '' : 's'} today · ${week[TODAY]} min` : 'No sessions today'}</p>

      <div className="mt-6 grid grid-cols-[1.25fr_1fr] gap-5">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex gap-5">
            <div className="relative w-[160px] shrink-0" style={{ height: (H1 - H0) * PX }} role="group" aria-label="Today's timeline">
              {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * PX }}>
                  <span className="absolute -top-2 left-0 bg-surface pr-1 text-[10px] text-muted">{(H0 + i) % 12 || 12} {H0 + i < 12 ? 'AM' : 'PM'}</span>
                </div>
              ))}
              {blocked.includes(TODAY) && (
                <div className="hatch absolute inset-y-0 right-0 left-10 grid place-items-center">
                  <span className="rounded bg-surface px-2 py-0.5 text-sm font-medium text-muted">Busy</span>
                </div>
              )}
              {today.map((s) => {
                const done = isDone(state, s)
                return (
                  <div key={s.id} className={`absolute right-0 left-10 flex items-center gap-1 overflow-hidden rounded-md px-2 text-xs leading-none font-medium ${tone[s.course]} ${s === next ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`} style={{ top: ((s.start - H0 * 60) / 60) * PX, height: Math.max(14, (s.dur / 60) * PX - 2) }}>
                    <span className="truncate leading-normal">{s.title}</span>
                    {done && <Check size={14} className="ml-auto shrink-0" role="img" aria-label="Done" />}
                  </div>
                )
              })}
            </div>
            <div className="flex flex-1 flex-col">
              {next ? (
                <>
                  <p className="tnum text-sm text-muted">Next up · {next.day === TODAY ? '' : `${DAYS[next.day]} `}{fmtTime(next.start)}</p>
                  <p className="mt-1 font-display text-2xl font-medium">{next.skill ? `${skillName(next.skill)} review` : next.title}</p>
                  <p className="tnum mt-2 text-sm leading-[1.45]">
                    {next.skill && skillName(next.skill) === weakest && `Your weakest ${ME ? 'topic so far' : 'Unit 4 skill'}. `}
                    {canStart ? answered ? `${total - answered} of ${total} questions left.` : `${total} questions, about ${next.dur} minutes.` : `${courseName[next.course]} · ${next.dur} min`}
                  </p>
                  {state.startPlan && (
                    <p className="tnum mt-3 border-l-2 border-accent pl-3 text-sm leading-[1.45]">
                      When it’s {next.day === TODAY ? '' : `${DAYS[next.day]} `}{fmtTime(next.start)}, I’ll {next.skill ? `open my ${skillName(next.skill).toLowerCase()} review` : `start “${next.title}”`}.
                    </p>
                  )}
                </>
              ) : <p className="font-display text-2xl font-medium">Nothing left this week</p>}
              {canStart
                ? <button onClick={() => go('practice')} className="mt-auto flex w-fit items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent"><Play size={14} fill="currentColor" /> {answered ? 'Continue' : 'Start'} session</button>
                : <button onClick={() => go('plan')} className="mt-auto w-fit rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Open plan</button>}
            </div>
          </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">AP Statistics · {ME ? 'AP exam' : GOAL.test}</p>
          <p className="font-display text-[44px] leading-none font-medium tnum mt-2">{left > 0 ? <>{left} <span className="text-2xl text-muted">{left === 1 ? 'day' : 'days'}</span></> : left === 0 ? 'Today' : 'Done'}</p>
          <div className="mt-auto flex items-end gap-2 pt-5" role="img" aria-label={`Planned study minutes: ${DAYS.map((d, i) => `${d} ${week[i]}`).join(', ')}. ${testDay < 14 ? `Test on ${DAYS[testDay % 7]}.` : `${GOAL.test} in ${left} days.`}`}>
            {week.map((m, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                {i === testDay && testChip}
                <div className={`w-full rounded-t ${m > DAY_LIMIT ? 'bg-miss' : i === TODAY ? 'bg-accent' : 'bg-accent/35'}`} style={{ height: m ? 6 + Math.min(m, 120) * 0.6 : 2 }} />
                <span className={`text-[11px] ${i === TODAY ? 'font-medium text-ink' : 'text-muted'}`}>{DAYS[i][0]}</span>
              </div>
            ))}
            {testDay > 6 && testDay < 14 && <div className="flex flex-col items-center gap-1.5">{testChip}<span className="text-[11px] text-muted">{DAYS[testDay % 7][0]}</span></div>}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">{GOAL.skills}</p>
          <ul className="mt-3 space-y-3">
            {skills.map(([k, p]) => [k, p === undefined ? null : Math.round(p * 100)] as const).map(([k, v]) => (
              <li key={k}>
                <div className="flex justify-between text-sm"><span>{k}</span><span className={`tnum ${v !== null && v < 50 ? 'text-miss' : 'text-muted'}`}>{v === null ? 'New' : `${v}%`}</span></div>
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-2"><div className={`h-full rounded-full ${v !== null && v < 50 ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${v ?? 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>

        {missed.length ? (
          <section className="flex flex-col rounded-2xl bg-miss-wash p-5">
            <p className="text-sm text-miss">Missed this week</p>
            <ul className="mt-3 space-y-2">{missed.map((s) => <li key={s.id} className="flex justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm"><span className="font-medium">{s.title}</span><span className="tnum shrink-0 text-muted">{DAYS[s.day]} {fmtTime(s.start)}</span></li>)}</ul>
            <button onClick={() => update({ plan: missed.reduce((p, s) => missSession({ ...state, plan: p }, s.id).plan, plan) })} className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline">Find new times <ArrowRight size={14} /></button>
          </section>
        ) : late.length ? (
          <section className="flex flex-col rounded-2xl bg-miss-wash p-5">
            <p className="text-sm text-miss">Falling behind</p>
            <p className="mt-1 font-display text-2xl font-medium">{courseName[late[0].session.course]}</p>
            <div aria-live="polite" className="mt-3">
              {ranked ? (
                <ol className="space-y-2">
                  {late.map((t, i) => (
                    <li key={t.id} className="flex items-center gap-3 rounded-lg bg-surface px-3 py-2">
                      <span className="tnum font-display text-xl text-miss">{i + 1}</span>
                      <span className="flex-1 text-sm"><span className="block font-medium">{t.name}</span><span className="tnum text-muted">{t.reason}</span></span>
                      <span className="tnum text-sm">{t.session.day < 0 ? 'No slot yet' : `${DAYS[t.session.day]} ${fmtTime(t.session.start)}`}</span>
                    </li>
                  ))}
                </ol>
              ) : <div className="flex gap-2">{late.map((t) => <span key={t.id} className="rounded-md bg-surface px-2.5 py-1 text-sm">{t.name}</span>)}</div>}
            </div>
            <button onClick={() => ranked ? go('plan') : setRanked(true)} className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline">{ranked ? 'Open plan' : 'Make a catch-up plan'} <ArrowRight size={14} /></button>
          </section>
        ) : (
          <section className={`rounded-2xl bg-accent-wash p-5 ${ME ? 'self-start' : ''}`}><p className="font-display text-2xl font-medium">All caught up</p></section>
        )}
      </div>
    </div>
  )
}
