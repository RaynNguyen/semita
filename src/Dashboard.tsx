import { ArrowRight, Check, Play } from 'lucide-react'
import { missSession } from './busy'
import { CLOCK as minute, courseName, DAY_LIMIT, dayMinutes, DAYS, dot, fmtTime, GOAL, ME, NOW, TODAY, tone, dateOf } from './data'
import { ACCOUNT, REAL } from './mode'
import { catchUpOrder, isDone, nextTest, practiceSkill, sessionAnswers, skillName, totalFor } from './progress'
import { update, useStudy } from './state'
import { sessionOf, testKind } from './due'
import { lessonsOn } from './planWork'
import { classes, firstStep, keyOf, knownIn, linkTo, topicOfSkill, topicsOf } from './topics'

const date = NOW.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })

export function Dashboard({ go }: { go: (s: 'plan' | 'practice/review') => void }) {
  const state = useStudy()
  const { plan, blocked, testDay } = state
  const today = plan.filter((s) => s.day === TODAY).sort((a, b) => a.start - b.start)
  const next = plan.filter((s) => !isDone(state, s) && (s.day > TODAY || (s.day === TODAY && s.start + s.dur > minute)))
    .sort((a, b) => a.day - b.day || a.start - b.start)[0]
  const week = dayMinutes(plan)
  // An account counts down to a test it added; the other two have one set day.
  const test = ACCOUNT ? nextTest(state) : undefined
  const testOn = ACCOUNT ? test?.day ?? Infinity : testDay
  const left = testOn - TODAY
  // An account has no skill percentages yet: it shows how much of each AP class it knows.
  const known = (ap: string) => { const keys = topicsOf(ap).map((t) => keyOf(ap, t.n)); return knownIn(state, keys) / keys.length }
  const skills: [string, number | undefined][] = ACCOUNT ? classes(state).filter((ap) => topicsOf(ap).length).map((ap) => [`AP ${ap}`, known(ap)]) : ME ? ME.skills.map((k) => [k, state.mastery[k]]) : Object.entries(state.mastery)
  const weakest = Object.entries(state.mastery).sort((a, b) => a[1] - b[1])[0]?.[0]
  const late = REAL ? [] : catchUpOrder(state)
  const missed = REAL ? plan.filter((s) => s.day >= 0 && (s.day < TODAY || (s.day === TODAY && s.start + s.dur <= minute)) && !isDone(state, s)) : []
  const answered = next?.skill ? sessionAnswers(state, next.skill).length : 0
  const total = next?.skill ? totalFor(next.skill) : 0
  const H0 = Math.min(15, ...today.map((s) => Math.floor(s.start / 60)))
  const H1 = Math.max(21, ...today.map((s) => Math.ceil((s.start + s.dur) / 60)))
  const pct = (minutes: number) => (minutes / 60 / (H1 - H0)) * 100
  const canStart = next?.day === TODAY && !!next.skill && next.skill === practiceSkill(state) && answered < total
  // A session planned by skill, from an imported week, opens that skill's topic.
  const topic = next?.topic ?? (ACCOUNT && next?.skill ? topicOfSkill(next.skill) : undefined)
  const step = firstStep(state)
  const due = REAL ? state.deadlines.filter((d) => !d.done && d.day <= TODAY && !testKind(d) && !sessionOf(state, d)).sort((a, b) => a.day - b.day) : []
  const nextDay = minute >= 910 ? 1 : 0, lessons = lessonsOn(state, TODAY + nextDay) // after school, tomorrow's classes matter
  const testChip = <div className="grid h-14 w-9 shrink-0 place-items-center rounded bg-miss-wash text-xs font-medium text-miss">Test</div>

  return (
    <div className="flex min-h-full flex-col px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <div className="flex items-center justify-between gap-6 phone:flex-wrap phone:gap-3">
        <div>
          <h1 className="font-display text-[30px] font-medium">{date}</h1>
          <p className="tnum mt-1 text-sm text-muted">{today.length ? `${today.length} session${today.length === 1 ? '' : 's'} today · ${week[TODAY]} min` : 'No sessions today'}</p>
        </div>
        {!(ACCOUNT && !plan.length) && <p className="flex items-center gap-4 text-sm text-muted phone:w-full phone:justify-between">Lost an evening? Your week can move.
          <a href="#plan/busy" className="shrink-0 rounded-lg border border-line bg-surface px-4 py-2 font-medium text-ink phone:flex phone:min-h-11 phone:items-center">I’m busy…</a></p>}
      </div>

      {lessons.length > 0 && (
        <section aria-label="In class" className="mt-5 text-sm"><h2 className="text-muted">In class {nextDay ? 'tomorrow' : 'today'}</h2>
          <ul className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1.5 phone:flex-col">{lessons.map((l) => <li key={l.course} className="flex min-w-0 items-center gap-2"><span className={`size-2 shrink-0 rounded-full ${dot[l.course]}`} /><span className="min-w-0 break-words"><span className="text-muted">{courseName[l.course]}</span> {l.title}</span></li>)}</ul>
        </section>
      )}

      <div className="mt-6 grid max-h-[800px] flex-1 auto-rows-[minmax(min-content,1fr)] grid-cols-[1.25fr_1fr] gap-5 phone:max-h-none phone:flex-none phone:auto-rows-auto phone:grid-cols-[minmax(0,1fr)] phone:gap-4">
        <section className="flex gap-6 rounded-2xl border border-line bg-surface p-6 phone:flex-col-reverse phone:p-4">
            <div className="relative min-h-[204px] w-[190px] shrink-0 phone:h-[220px] phone:w-full" role="group" aria-label="Today's timeline">
              {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: `${pct(i * 60)}%` }}>
                  <span className="absolute -top-2 left-0 bg-surface pr-1.5 text-xs text-muted">{(H0 + i) % 12 || 12} {H0 + i < 12 ? 'AM' : 'PM'}</span>
                </div>
              ))}
              {blocked.includes(TODAY) && (
                <div className="hatch absolute inset-y-0 right-0 left-12 grid place-items-center">
                  <span className="rounded bg-surface px-2 py-0.5 text-sm font-medium text-muted">Busy</span>
                </div>
              )}
              {today.map((s) => {
                const done = isDone(state, s)
                return (
                  <div key={s.id} className={`absolute right-0 left-12 flex items-center gap-1 overflow-hidden rounded-md px-2 text-xs leading-none font-medium ${tone[s.course]} ${s === next ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`} style={{ top: `${pct(s.start - H0 * 60)}%`, height: `max(16px, calc(${pct(s.dur)}% - 2px))` }}>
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
                  <p className="mt-1 font-display text-[32px] leading-tight font-medium">{next.skill ? `${skillName(next.skill)} review` : next.title}</p>
                  <p className="tnum mt-2 text-sm leading-[1.45]">
                    {next.skill && skillName(next.skill) === weakest && `Your weakest ${REAL ? 'topic so far' : 'Unit 4 skill'}. `}
                    {canStart ? answered ? `${total - answered} of ${total} questions left.` : `${total} questions. You have ${next.dur} minutes.` : `${courseName[next.course]} · ${next.dur} min`}
                  </p>
                  {state.startPlan && (
                    <p className="tnum mt-3 border-l-2 border-accent pl-3 text-sm leading-[1.45]">
                      When it’s {next.day === TODAY ? '' : `${DAYS[next.day]} `}{fmtTime(next.start)}, I’ll {next.skill ? `open my ${skillName(next.skill).toLowerCase()} review` : `start “${next.title}”`}.
                    </p>
                  )}
                </>
              ) : <p className="font-display text-2xl font-medium">{ACCOUNT && !plan.length ? 'Nothing planned yet' : 'Nothing left this week'}</p>}
              {canStart
                ? <button onClick={() => go('practice/review')} className="mt-auto flex w-fit items-center gap-2 phone:mt-4 phone:min-h-11 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent"><Play size={14} fill="currentColor" /> {answered ? 'Continue' : 'Start'} session</button>
                : topic ? <a href={linkTo(topic)} className="mt-auto flex w-fit items-center gap-2 phone:mt-4 phone:min-h-11 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent"><Play size={14} fill="currentColor" /> Open the videos</a>
                : ACCOUNT && !plan.length ? <a href={step.href} className="mt-auto flex w-fit items-center gap-2 phone:mt-4 phone:min-h-11 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent">{step.text} <ArrowRight size={14} /></a>
                : <button onClick={() => go('plan')} className="mt-auto w-fit phone:mt-4 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium">Open plan</button>}
            </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-surface p-6 phone:p-4">
          {ACCOUNT && !test ? <p className="text-sm text-muted">This week</p> : <>
            <p className="text-sm text-muted">{test ? `${courseName[test.course]} · ${test.title} · ${dateOf(test.day).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })}` : <>AP Statistics · {ME ? 'AP exam' : GOAL.test}</>}</p>
            <p className="font-display text-[44px] leading-none font-medium tnum mt-2">{left > 0 ? <>{left} <span className="text-2xl text-muted">{left === 1 ? 'day' : 'days'}</span></> : left === 0 ? 'Today' : 'Done'}</p>
          </>}
          <p className="mt-5 text-xs text-muted">Study planned each day</p>
          <div className="mt-2 flex min-h-[100px] flex-1 gap-2" role="img" aria-label={`Planned study minutes: ${DAYS.map((d, i) => `${d} ${week[i]}`).join(', ')}. ${testOn < 14 ? `Test on ${DAYS[testOn % 7]}.` : testOn === Infinity ? '' : `${GOAL.test} in ${left} days.`}`}>
            {week.map((m, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full flex-1 flex-col items-center justify-end gap-1.5">
                  {i === testOn && testChip}
                  <div className={`w-full rounded-t ${m > DAY_LIMIT ? 'bg-miss' : i === TODAY ? 'bg-accent' : 'bg-accent/35'}`} style={{ height: m ? `${Math.min(m, 120) / 1.2}%` : 2 }} />
                </div>
                <span className={`text-xs ${i === TODAY ? 'font-medium text-ink' : 'text-muted'}`}>{DAYS[i][0]}</span>
              </div>
            ))}
            {testOn > 6 && testOn < 14 && <div className="flex flex-col items-center justify-end gap-1.5">{testChip}<span className="text-xs text-muted">{DAYS[testOn % 7][0]}</span></div>}
          </div>
        </section>

        {skills.length > 0 && <section className="flex flex-col rounded-2xl border border-line bg-surface p-6 phone:p-4">
          <p className="text-sm text-muted">{ACCOUNT ? 'Topics you know' : <>{GOAL.skills}, from your answers</>}</p>
          <ul className="mt-4 flex flex-1 flex-col justify-between gap-3">
            {skills.map(([k, p]) => [k, p === undefined ? null : Math.round(p * 100)] as const).map(([k, v]) => (
              <li key={k}>
                <div className="flex justify-between text-sm"><span>{k}</span><span className={`tnum ${!ACCOUNT && v !== null && v < 50 ? 'text-miss' : 'text-muted'}`}>{v === null ? 'New' : `${v}%`}</span></div>
                <div className="mt-2 h-2 rounded-full bg-surface-2"><div className={`h-full rounded-full ${!ACCOUNT && v !== null && v < 50 ? 'bg-miss' : 'bg-accent'}`} style={{ width: `${v ?? 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>}

        {missed.length ? (
          <section className="flex flex-col rounded-2xl bg-miss-wash p-6 phone:p-4">
            <p className="text-sm text-miss">Missed this week</p>
            <ul className="mt-3 space-y-2">{missed.map((s) => <li key={s.id} className="flex justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm"><span className="font-medium">{s.title}</span><span className="tnum shrink-0 text-muted">{DAYS[s.day]} {fmtTime(s.start)}</span></li>)}</ul>
            <button onClick={() => update({ plan: missed.reduce((p, s) => missSession({ ...state, plan: p }, s.id).plan, plan) })} className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline phone:min-h-11">Find new times <ArrowRight size={14} /></button>
          </section>
        ) : late.length ? (
          <section className="flex flex-col rounded-2xl bg-miss-wash p-6 phone:p-4">
            <p className="text-sm text-miss">Falling behind</p>
            <p className="mt-1 font-display text-2xl font-medium">{courseName[late[0].session.course]}</p>
            <ol className="mt-4 space-y-2">
              {late.map((t, i) => (
                <li key={t.id} className="flex items-center gap-4 rounded-lg bg-surface px-4 py-3 phone:flex-wrap phone:gap-x-3 phone:gap-y-1">
                  <span className="tnum w-4 font-display text-xl text-miss">{i + 1}</span>
                  <span className="flex-1 text-sm"><span className="block font-medium">{t.name}</span><span className="tnum text-muted">{t.reason}</span></span>
                  <span className="tnum text-sm font-medium phone:basis-full phone:pl-7">{t.session.day < 0 ? 'No slot yet' : `${DAYS[t.session.day]} ${fmtTime(t.session.start)}`}</span>
                </li>
              ))}
            </ol>
            <button onClick={() => go('plan')} className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline phone:min-h-11">Open plan <ArrowRight size={14} /></button>
          </section>
        ) : due.length ? (
          <section className="flex flex-col rounded-2xl bg-miss-wash p-6 phone:p-4">
            <p className="text-sm text-miss">Due now</p>
            <ul className="mt-3 space-y-2">{due.slice(0, 4).map((d, i) => <li key={i} className="flex justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm"><span className="min-w-0 truncate font-medium">{d.title}</span><span className="shrink-0 text-muted">{d.day === TODAY ? 'Today' : 'Overdue'}</span></li>)}</ul>
            <a href="#homework" className="mt-auto flex w-fit items-center gap-2 pt-4 text-sm font-medium text-miss hover:underline phone:min-h-11">{due.length > 4 ? `See all ${due.length}` : 'Open homework'} <ArrowRight size={14} /></a>
          </section>
        ) : ACCOUNT && !plan.length ? null : (
          <section className={`rounded-2xl bg-accent-wash p-6 ${REAL ? 'self-start' : ''}`}><p className="font-display text-2xl font-medium">All caught up</p></section>
        )}
      </div>
    </div>
  )
}
