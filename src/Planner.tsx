import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { addHours, missSession, squeezeWeek } from './busy'
import { courseIds, courseName, dateNum, dateOf, DAY_LIMIT, dayMinutes, DAYS, fmtDur, fmtTime, GOAL, noSchool, opens, TODAY, tone } from './data'
import { addSession, type EditResult, moveSession, removeSession } from './engine/edits'
import type { Event, History, Study } from './engine/types'
import { type Ask, PlannerBusyBar } from './PlannerBusyBar'
import { type Fields, PlannerPopover, type Slot } from './PlannerPopover'
import { ACCOUNT } from './mode'
import { usePhone } from './phone'
import { isDone, toggleDone } from './progress'
import { update, useStudy } from './state'
import { firstStep } from './topics'
import { float, primary, quiet, title } from './ui'

const H0 = Math.min(...DAYS.map((_, d) => Math.floor(opens(d) / 60)), 14), H1 = 22, GUT = 56, HEAD = 104
const OPEN = DAYS.map((_, d) => Math.ceil(opens(d) / 15) * 15)
const col = (d: number) => `calc(${GUT}px + (100% - ${GUT}px) * ${d} / 7)`
const colW = `calc((100% - ${GUT}px) / 7)`
/** Pixels per hour, so the calendar fills the window (226px is everything above and below the hours). */
const fit = () => clamp(Math.floor((innerHeight - 226) / (H1 - H0)), H0 < 14 ? 48 : 68, 96)
const place = (PXH: number, { day, start, dur }: Slot) => ({
  top: ((start - H0 * 60) / 60) * PXH + 1, height: (dur / 60) * PXH - 2, left: `calc(${col(day)} + 3px)`, width: `calc(${colW} - 6px)`,
})
const label = (d: number) => `${DAYS[d]} ${dateNum(d)}`
const month = (d: number, style: 'short' | 'long') => dateOf(d).toLocaleDateString('en-US', { month: style, timeZone: 'UTC' })
const range = `${month(0, 'short')} ${dateNum(0)} – ${month(0, 'short') === month(6, 'short') ? '' : `${month(6, 'short')} `}${dateNum(6)}`
const down15 = (m: number) => Math.floor(m / 15) * 15
const snap = (m: number) => Math.round(m / 15) * 15
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const beside = ({ day, start }: Slot) =>
  `${day >= 5 ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'} ${start >= 18 * 60 ? 'bottom-[-4px]' : 'top-[-4px]'}`

/** Phones draw one day, so whatever is on it takes the whole width. */
const whole = (inset: number, gap = inset) => ({ left: GUT + inset, width: `calc(100% - ${GUT + inset + gap}px)` })
// An hour on a phone: tall enough that a half-hour session is a 44px touch target.
const PHONE_HOUR = 96
// Over the daily limit the bar is dashed, so it does not depend on colour.
const load = (min: number) => ({ className: `block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 ${min > DAY_LIMIT ? 'bg-[repeating-linear-gradient(90deg,var(--miss)_0_5px,transparent_5px_7px)]' : 'bg-accent'}`, style: { width: `${Math.min(100, (min / 120) * 100)}%` } })

type Week = { plan: Study[]; blocked: number[]; testDay: number; events?: Event[] } // events only when the step changed them: a calendar sync must not be undone
type Gesture = { mode: 'move' | 'resize' | 'new'; id: string; x: number; y: number; from: Slot; moved: boolean }
// Kept outside the component so Undo survives a visit to another screen. An entry only applies while its result is still the saved week,
// and only until another session is finished: undoing past that would put a finished session back at another time.
const undos: { label: string; before: Week; after: Week; history: History[] }[] = []

export function Planner() {
  const state = useStudy()
  const { plan, blocked, deadlines, testDay, history, events = [] } = state
  // Blocks keep one DOM order for the whole visit, so a plan sorted by time still slides instead of jumping.
  const [order] = useState(() => plan.map((s) => s.id))
  const rank = (s: Study) => { const i = order.indexOf(s.id); return i < 0 ? order.length : i }
  const sessions = [...plan].sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1))
  const loose = sessions.filter((s) => s.day < 0)

  const phone = usePhone()
  const [shown, setShown] = useState(Math.max(0, TODAY))
  const shows = (d: number) => !phone || d === shown
  const [fitted, setPXH] = useState(fit)
  const PXH = phone ? PHONE_HOUR : fitted
  const box = (slot: Slot) => ({ ...place(PXH, slot), ...(phone && whole(3)) })
  const span = (d: number) => (phone ? whole(0) : { left: col(d), width: colW })
  const inside = (d: number) => (phone ? whole(1, 0) : { left: `calc(${col(d)} + 1px)`, width: `calc(${colW} - 1px)` })
  const [wave, setWave] = useState<string[]>([]) // sessions still sliding after a squeeze, in the order they leave
  const askBusy = (): Ask => ({ text: '', pick: false, days: blocked, testDay, ...(!blocked.length && { text: "I'm busy the next 2 days", days: [TODAY, TODAY + 1].filter((d) => DAYS[d]) }) })
  const [ask, setAsk] = useState<Ask | null>(() => (location.hash === '#plan/busy' ? askBusy() : null)) // from the button on Today
  useEffect(() => { if (location.hash === '#plan/busy') window.history.replaceState(null, '', '#plan') }, [])
  const [open, setOpen] = useState<string | null>(null)
  const [draft, setDraft] = useState<(Slot & { ready: boolean }) | null>(null)
  const [preview, setPreview] = useState<(Slot & { id: string }) | null>(null)
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const swallow = useRef(false) // the click that follows a drag must not open the popover

  const taken = ask?.hours && (blocked.includes(ask.hours.day) || events.some((e) => e.day === ask.hours!.day && e.start <= ask.hours!.start && e.start + e.dur >= ask.hours!.start + ask.hours!.dur))
  const asked = ask?.hours ? (taken ? null : addHours(state, ask.hours)) : ask && (ask.testDay !== testDay || DAYS.some((_, d) => ask.days.includes(d) !== blocked.includes(d)))
    ? squeezeWeek(state, ask.days, ask.testDay) : null
  const mins = dayMinutes(plan)
  const last = undos.at(-1)
  const undo = last && last.after.plan === plan && last.after.blocked === blocked && last.after.testDay === testDay && (!last.after.events || last.after.events === state.events) && last.history === history ? last : undefined

  // A squeeze stays readable for as long as it can be undone: where each session was, and what happened to it.
  const squeezed = undo?.label === 'Undo squeeze' ? undo.before.plan : []
  const now = (s: Study) => plan.find((x) => x.id === s.id)
  const left = squeezed.filter((s) => { const n = now(s); return s.day >= 0 && n && (n.day !== s.day || n.start !== s.start) })
  const shorter = squeezed.filter((s) => (now(s)?.dur ?? s.dur) < s.dur).length
  const over = DAYS.filter((_, d) => mins[d] > DAY_LIMIT)

  const focus = (selector: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(selector)?.focus())
  const focusSession = (id: string) => focus(`[data-id="${CSS.escape(id)}"]`)
  const say = (warnings: string[]) => setNotice(warnings.length ? { text: warnings.join(' ') } : null)
  const commit = (patch: Partial<Week>, name = 'Undo') => {
    const before = { plan, blocked, testDay, ...(patch.events && { events }) }
    setWave([])
    undos.push({ label: name, before, after: { ...before, ...patch }, history })
    update(patch)
  }
  const startDraft = (slot: Slot) => {
    // A session needs a course, and a new account has none yet.
    if (!courseIds.length) { setDraft(null); location.hash = 'connections'; return }
    setAsk(null); setShown(slot.day); setDraft({ ...slot, ready: true })
  }
  const showDay = (d: number) => { setShown(d); setOpen(null); setDraft(null) }
  const toggleBusy = (i: number) => ask && setAsk({ ...ask, days: DAYS.map((_, x) => x).filter((x) => ask.days.includes(x) !== (x === i)) })
  const chips = (i: number) => <>
    {i === testDay && <span title={GOAL.test} className="min-w-0 truncate rounded bg-miss-wash px-1.5 py-0.5 text-miss">{GOAL.test}</span>}
    {deadlines.filter((x) => x.day === i && !x.done).map((x, n) => <span key={n} title={[x.title, courseName[x.course]].filter(Boolean).join(', ')} className={`min-w-0 truncate rounded px-1.5 py-0.5 ${tone[x.course]}`}>{x.title}{courseName[x.course] && <span className="sr-only">, {courseName[x.course]}</span>}</span>)}
  </>

  useEffect(() => {
    const resize = () => setPXH(fit())
    addEventListener('resize', resize)
    return () => removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (!wave.length) return
    const timer = setTimeout(() => setWave([]), 700 + wave.length * 80)
    return () => clearTimeout(timer)
  }, [wave])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (gesture.current) { swallow.current = true; cancel() }
      else if (open) { setOpen(null); focusSession(open) }
      else if (draft) { setDraft(null); focus(`[data-day="${draft.day}"]`) }
      else if (ask) closeAsk()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function cancel() {
    if (gesture.current?.mode === 'new') setDraft(null)
    gesture.current = null
    setPreview(null)
  }
  function closeAsk() { setAsk(null); focus('[data-busy]') }

  function edit(result: EditResult, id: string) {
    if (!result.ok) return result.reason
    // The planner's reason no longer describes a session the student placed.
    commit({ plan: result.plan.map((s) => (s.id === id ? { ...s, moved: undefined, why: undefined } : s)) })
    say(result.warnings)
  }

  function change(s: Study, to: Slot) {
    const changes = Object.fromEntries((['day', 'start', 'dur'] as const).filter((k) => to[k] !== s[k]).map((k) => [k, to[k]]))
    if (Object.keys(changes).length) return edit(moveSession(plan, s.id, changes, blocked, events), s.id)
  }

  function add({ title, course, day, start, dur }: Fields) {
    const id = crypto.randomUUID()
    const refused = edit(addSession(plan, { id, title, course, day, start, dur }, blocked, events), id)
    if (refused) return refused
    setDraft(null)
    setShown(day)
    focusSession(id)
  }

  function remove(s: Study) {
    const result = removeSession(plan, s.id)
    if (!result.ok) return
    commit({ plan: result.plan })
    setOpen(null)
    setNotice({ text: `Deleted ${s.title}.` })
    focus('[data-undo]')
  }

  function missed(s: Study) {
    const result = missSession(state, s.id)
    commit({ plan: result.plan })
    say(result.warnings)
    const to = result.plan.find((x) => x.id === s.id)
    if (to && to.day >= 0) setShown(to.day)
    focusSession(s.id)
  }

  /** Practice marks its own sessions; the student marks everything else, and can take it back. */
  function finish(s: Study) {
    update({ history: toggleDone(state, s) })
    focusSession(s.id)
  }

  function squeezeNow() {
    if (!ask || !asked) return
    commit({ plan: asked.plan, ...(ask.hours ? { events: [...events, ask.hours] } : { blocked: ask.days, testDay: ask.testDay }) }, 'Undo squeeze')
    const went = plan.filter((s) => { const n = asked.plan.find((x) => x.id === s.id)!; return n.day !== s.day || n.start !== s.start }).sort((a, b) => a.day - b.day || a.start - b.start).map((s) => s.id)
    setWave(went)
    const landed = asked.plan.find((s) => s.day >= 0 && went.includes(s.id)) // a phone shows one day, and the busy one is empty now
    if (landed) setShown(landed.day)
    setNotice(null)
    closeAsk()
  }

  function takeBack() {
    if (!undo) return
    undos.pop()
    setWave([])
    update(undo.before)
    setShown(Math.max(0, TODAY))
    setOpen(null)
    setNotice(null)
    focus('[data-busy]')
  }

  // First half hour that is free, for a session added from the keyboard.
  const freeSlot = (day: number, dur = 30): Slot => {
    const starts = [...Array.from({ length: 32 }, (_, i) => 840 + ((i * 15 + 120) % 480)), ...Array.from({ length: 20 }, (_, i) => 540 + i * 15)]
    const fits = (start: number) => addSession(plan, { id: '', title: '', course: 'stats', day, start, dur }, blocked, events).ok
    return { day, start: starts.find(fits) ?? 960, dur }
  }

  const point = (e: PointerEvent) => {
    const r = grid.current!.getBoundingClientRect()
    return { x: e.clientX, y: e.clientY - r.top, day: clamp(Math.floor((e.clientX - r.left - GUT) / ((r.width - GUT) / 7)), 0, 6) }
  }
  const minute = (y: number) => H0 * 60 + (y / PXH) * 60

  function slotAt(g: Gesture, e: PointerEvent): Slot {
    const p = point(e), { from } = g
    if (g.mode === 'new') {
      const open = OPEN[from.day]
      const a = clamp(down15(minute(g.y)), open, H1 * 60 - 15), b = clamp(down15(minute(p.y)), open, H1 * 60 - 15)
      return { day: from.day, start: Math.min(a, b), dur: Math.abs(a - b) + 15 }
    }
    const by = snap(((p.y - g.y) / PXH) * 60)
    if (g.mode === 'resize') return { ...from, dur: by ? clamp(snap(from.dur + by), 15, down15(H1 * 60 - from.start)) : from.dur }
    return { ...from, day: p.day, start: by ? clamp(snap(from.start + by), H0 * 60, down15(H1 * 60 - from.dur)) : from.start }
  }

  const track = (mode: Gesture['mode'], id: string, from: Slot) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button || gesture.current) return
      swallow.current = false
      if (mode === 'new' && (open || draft)) { setOpen(null); setDraft(null); return }
      e.currentTarget.setPointerCapture(e.pointerId)
      const p = point(e)
      gesture.current = { mode, id, x: p.x, y: p.y, from, moved: false }
    },
    onPointerMove: (e: PointerEvent) => {
      const g = gesture.current
      if (!g) return
      const p = point(e)
      if (!g.moved && Math.hypot(p.x - g.x, p.y - g.y) < 5) return
      if (!g.moved) { g.moved = true; setOpen(null); setNotice(null) }
      const to = slotAt(g, e)
      if (g.mode === 'new') setDraft({ ...to, ready: false })
      else setPreview({ ...to, id })
    },
    onPointerUp: (e: PointerEvent) => {
      const g = gesture.current
      if (!g) return
      gesture.current = null
      const to = slotAt(g, e)
      if (g.mode === 'new') return startDraft(g.moved ? to : { ...to, dur: Math.min(30, H1 * 60 - to.start) })
      setPreview(null)
      if (!g.moved) return
      swallow.current = true
      const s = plan.find((x) => x.id === id)
      const refused = s && change(s, to)
      if (refused) setNotice({ text: refused, bad: true })
    },
    onPointerCancel: cancel,
  })

  const popover = (s: Study, slot: Slot, where: string) => (
    <PlannerPopover key={`${s.day}/${s.start}/${s.dur}`} session={s} was={squeezed.find((x) => x.id === s.id && x.day >= 0 && (x.day !== s.day || x.start !== s.start || x.dur !== s.dur))} slot={slot} blocked={blocked} place={where} done={isDone(state, s)}
      onSave={(f) => { const refused = change(s, f); if (!refused) { setOpen(null); setShown(f.day >= 0 ? f.day : shown); focusSession(s.id) } return refused }}
      onClose={() => { setOpen(null); focusSession(s.id) }} onRemove={() => remove(s)}
      onMissed={s.day >= 0 && s.day <= TODAY ? () => missed(s) : undefined}
      onDone={(ACCOUNT || !s.skill) && s.day >= 0 && s.day <= TODAY ? () => finish(s) : undefined} />
  )

  return (
    <div ref={root} className="flex h-full flex-col px-8 pt-6 pb-4 phone:h-auto phone:px-3 phone:pt-4">
      <header className="flex items-start justify-between phone:flex-col phone:gap-3">
        <div>
          <h1 className={title}>{month(TODAY, 'long')} {dateOf(TODAY).getUTCFullYear()}</h1>
          <p className="tnum mt-1 text-sm text-muted phone:min-h-10">
            <span aria-live="polite" className="text-ink">{squeezed.length > 0 && <>
              {left.filter((s) => now(s)!.day >= 0).length} moved{shorter > 0 && ` · ${shorter} shorter`} · {loose.length ? <span className="text-miss">{loose.length} without a slot</span> : `all ${plan.length} kept`}
              {over.length > 0 && <span className="text-miss"> · {over.join(' and ')} over {DAY_LIMIT} min</span>}
            </>}</span>
            {!squeezed.length && (ACCOUNT && !plan.length ? <>Nothing planned yet · <a href={firstStep(state).href} className="font-medium text-accent underline phone:inline-flex phone:min-h-11 phone:items-center">{firstStep(state).text}</a></> : <>{blocked.length === DAYS.length ? 'No free days' : blocked.length ? `Squeezed into ${DAYS.length - blocked.length} days` : range} · {plan.length} {plan.length === 1 ? 'session' : 'sessions'} · {fmtDur(mins.reduce((a, b) => a + b, 0))}</>)}
            {squeezed.length > 0 && left.some((s) => now(s)!.why) && <> · <span className="mark inline-block size-2.5 rounded-full bg-why" /> Tap to see why</>}
            {!ACCOUNT && (!squeezed.length || undo?.before.testDay !== testDay) && testDay >= TODAY && ` · ${GOAL.test} ${testDay === TODAY ? 'today' : testDay === TODAY + 1 ? 'tomorrow' : `in ${testDay - TODAY} days`}`}
          </p>
        </div>
        <div className="flex items-center gap-2 phone:flex-wrap">
          {undo && <button data-undo onClick={takeBack} className={`${quiet} phone:px-2.5`}>{undo.label}</button>}
          <a href="#homework" className={`flex items-center gap-1.5 ${quiet} phone:min-h-11 phone:px-2.5`}>Homework <span className="tnum text-muted">{deadlines.filter((d) => !d.done).length}</span></a>
          <button data-busy onClick={() => { setAsk(askBusy()); setOpen(null); setDraft(null); setNotice(null) }}
            className={`${primary} phone:px-2.5`}>I'm busy…</button>
        </div>
      </header>

      {loose.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-miss">No free slot</span>
          {loose.map((s) => (
            <div key={s.id} className="relative">
              <button data-id={s.id} title={s.title} aria-expanded={open === s.id} onClick={() => { setDraft(null); setAsk(null); setOpen(open === s.id ? null : s.id) }} className={`rounded-md px-2 py-1 text-xs font-medium phone:min-h-11 ${tone[s.course]}`}>{s.title}</button>
              {open === s.id && popover(s, freeSlot(DAYS.findIndex((_, d) => d >= TODAY && !blocked.includes(d)), s.dur), 'top-[calc(100%+6px)] left-0 z-40')}
            </div>
          ))}
        </div>
      )}

      <div className="relative mt-5 flex-1">
        {/* day headers */}
        {phone ? (
          <>
            <div role="group" aria-label={ask?.pick ? 'Busy days' : 'Day'} className="flex">
              {DAYS.map((d, i) => {
                const marked = !!ask && ask.days.includes(i), count = plan.filter((s) => s.day === i).length
                const busy = blocked.includes(i)
                return (
                  <button key={d} aria-label={ask?.pick ? `Busy on ${label(i)}` : `${label(i)}, ${count} ${count === 1 ? 'session' : 'sessions'}, ${mins[i]} min${busy ? ', busy' : ''}${mins[i] > DAY_LIMIT ? ', over the daily limit' : ''}`}
                    aria-current={i === TODAY ? 'date' : undefined}
                    aria-pressed={ask?.pick ? marked : shown === i} onClick={() => (ask?.pick ? toggleBusy(i) : showDay(i))}
                    className={`flex min-w-0 flex-1 flex-col items-center rounded-xl border-[1.5px] py-1.5 ${marked ? 'border-dashed border-accent/80 bg-accent/[.07]' : shown === i ? 'border-ink bg-surface forced-colors:outline-2 forced-colors:-outline-offset-4' : 'border-transparent'} ${busy ? 'hatch' : ''}`}>
                    <span className="text-xs text-muted">{d}</span>
                    <span className={`tnum mt-0.5 grid size-8 place-items-center rounded-full text-lg ${i === TODAY ? 'mark bg-accent text-on-accent' : ''}`}>{dateNum(i)}</span>
                    <span className="mark mt-1 h-1 w-7 overflow-hidden rounded-full bg-surface-2">
                      <span {...load(mins[i])} />
                    </span>
                    <span className="tnum mt-1 text-xs text-muted">{count}</span>
                  </button>
                )
              })}
            </div>
            <div className="my-2 flex flex-wrap gap-1 text-xs font-medium empty:hidden">{chips(shown)}</div>
            <div className="h-2" />
          </>
        ) : <div className="relative" style={{ height: HEAD }}>
          {DAYS.map((d, i) => (
            <div key={d} aria-current={i === TODAY ? 'date' : undefined} className="absolute top-0 flex flex-col items-center" style={{ left: col(i), width: colW }}>
              <span className="text-xs text-muted">{d}</span>
              <span className={`tnum mt-1 grid size-9 place-items-center rounded-full text-xl ${i === TODAY ? 'mark bg-accent text-on-accent' : ''}`}>{dateNum(i)}</span>
              <span className="mark mt-2 h-1 w-[calc(100%-28px)] overflow-hidden rounded-full bg-surface-2" title={`${mins[i]} min planned`}>
                <span {...load(mins[i])} />
              </span>
              {mins[i] > DAY_LIMIT && <span className="sr-only">over the daily limit</span>}
              <div className="mt-2 flex w-full gap-0.5 px-[3px] text-xs font-medium">
                {chips(i)}
              </div>
            </div>
          ))}
        </div>}

        {/* time grid */}
        <div ref={grid} className="relative" style={{ height: (H1 - H0) * PXH }}>
          {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
            <div key={i} className="absolute right-0 border-t border-line" style={{ top: i * PXH, left: GUT }}>
              {i < H1 - H0 && <span className="absolute -top-2 -left-[52px] w-11 text-right text-xs text-muted">{(H0 + i) % 12 || 12} {H0 + i < 12 ? 'AM' : 'PM'}</span>}
            </div>
          ))}
          {Array.from({ length: phone ? 1 : 8 }, (_, i) => <div key={i} className="absolute bottom-0 border-l border-line" style={{ left: col(i), top: phone ? 0 : -HEAD }} />)}
          {[0, 1, 2, 3, 4].filter((d) => shows(d) && !blocked.includes(d) && !noSchool(d)).map((d, i) => (
            <div key={d} className="hatch absolute top-0" style={{ ...inside(d), height: ((opens(d) - H0 * 60) / 60) * PXH }}>
              {i === 0 && <span className="mt-0.5 ml-0.5 inline-block rounded bg-bg px-1.5 py-0.5 text-xs text-muted">School</span>}
            </div>
          ))}
          {blocked.filter(shows).map((d) => (
            <div key={d} className={`hatch absolute inset-y-0 grid place-items-center ${wave.length ? 'transition-opacity duration-200 starting:opacity-0' : ''}`} style={inside(d)}>
              <span className="rounded bg-bg px-2 py-0.5 text-sm font-medium text-muted">Busy</span>
            </div>
          ))}
          {events.filter((e) => DAYS[e.day] && shows(e.day) && e.start < H1 * 60 && e.start + e.dur > H0 * 60).map((e, i) => {
            const start = Math.max(e.start, H0 * 60)
            return (
              <div key={i} className="absolute overflow-hidden rounded-md border border-line bg-surface-2 px-2 text-xs leading-tight text-muted" style={box({ day: e.day, start, dur: Math.min(e.start + e.dur, H1 * 60) - start })}>
                <span className="block truncate">{e.title}</span>
                {e.own && <button aria-label={`Free ${label(e.day)} ${fmtTime(e.start)} again`} title="Remove" onClick={() => { commit({ plan, events: events.filter((x) => x !== e) }); setNotice({ text: 'That time is free again.' }); focus('[data-undo]') }}
                  className="absolute top-0 right-0 z-10 grid size-6 place-items-center rounded-md hover:bg-surface hover:text-ink phone:size-11"><X size={14} /></button>}
              </div>
            )
          })}
          {DAYS.map((_, d) => shows(d) && !blocked.includes(d) && (
            <button key={d} data-day={d} aria-label={`Add a session on ${label(d)}`} className="absolute inset-y-0 touch-none phone:touch-auto" style={span(d)}
              {...(!phone && track('new', '', { day: d, start: 0, dur: 0 }))}
              onClick={(e) => {
                if (e.detail === 0) { setOpen(null); setAsk(null); return startDraft(freeSlot(d)) }
                if (!phone) return // a mouse press is handled by the drag above
                if (open || draft) { setOpen(null); setDraft(null); return }
                const start = clamp(down15(minute(e.clientY - grid.current!.getBoundingClientRect().top)), OPEN[d], H1 * 60 - 15)
                startDraft({ day: d, start, dur: Math.min(30, H1 * 60 - start) })
              }} />
          ))}
          {ask?.hours && !taken && shows(ask.hours.day) && ask.hours.start < H1 * 60 && ask.hours.start + ask.hours.dur > H0 * 60 && <div aria-hidden className="pointer-events-none absolute z-20 rounded-md border-[1.5px] border-dashed border-accent/80 bg-accent/[.07]"
            style={box({ day: ask.hours.day, start: Math.max(ask.hours.start, H0 * 60), dur: Math.min(ask.hours.start + ask.hours.dur, H1 * 60) - Math.max(ask.hours.start, H0 * 60) })} />}
          {!phone && ask && DAYS.map((d, i) => {
            const on = ask.days.includes(i)
            const look = `absolute bottom-0 rounded-md ${on ? 'border-[1.5px] border-dashed border-accent/80 bg-accent/[.07]' : ''}`
            const style = { left: col(i), width: colW, top: -HEAD - 4 }
            if (!ask.pick) return on && !blocked.includes(i) && <div key={d} className={`${look} pointer-events-none`} style={style} />
            return <button key={d} aria-label={`Busy on ${label(i)}`} aria-pressed={on} className={`${look} z-20 hover:bg-accent/[.07]`} style={style}
              onClick={() => toggleBusy(i)} />
          })}

          {left.filter((s) => shows(s.day)).map((s) => <div key={s.id} aria-hidden className={`pointer-events-none absolute rounded-md border-[1.5px] border-dashed border-current opacity-80 ${tone[s.course].split(' ')[1]}`} style={box(s)} />)}
          {sessions.filter((s) => s.day >= 0 && shows(s.day)).map((s) => {
            const done = isDone(state, s)
            const dragging = preview?.id === s.id
            const turn = wave.indexOf(s.id)
            const at = dragging ? preview : s
            const b = box(at)
            // A short session grows to a 44px target on phones, but never into whatever starts next.
            if (phone) b.height = Math.max(b.height, Math.min(44, ((Math.min(H1 * 60, ...[...plan, ...events].filter((x) => x !== s && x.day === s.day && x.start >= s.start + s.dur).map((x) => x.start)) - s.start) / 60) * PXH - 2))
            const about = [courseName[s.course], s.why && 'has a reason'].filter(Boolean).map((x) => `, ${x}`).join('')
            return (
              <div key={s.id} className={`ev absolute ${turn < 0 ? '' : 'moved z-10'} ${dragging ? 'z-30 rounded-md shadow-[0_2px_6px_rgb(0_0_0/.08),0_12px_32px_-6px_rgb(0_0_0/.12)]' : ''}`} style={{ ...b, ...(turn >= 0 && { transitionDelay: `${200 + turn * 80}ms` }), ...(dragging && { transition: 'none' }) }}>
                <button data-id={s.id} title={s.title + about} aria-expanded={open === s.id} {...(!done && !phone && track('move', s.id, s))}
                  aria-label={`${s.title}, ${label(s.day)}, ${fmtTime(s.start)} to ${fmtTime(s.start + s.dur)}${s.start + s.dur < 720 ? '' : ' PM'}${done ? ', done' : ''}${about}`}
                  onClick={(e) => { if (swallow.current && e.detail) { swallow.current = false; return } setDraft(null); setAsk(null); setOpen(open === s.id ? null : s.id) }}
                  className={`flex size-full touch-none phone:touch-auto flex-col items-start overflow-hidden rounded-md border-l-[3px] border-current pr-2 pl-[5px] text-left outline-1 -outline-offset-1 outline-transparent ${b.height < 20 ? '' : b.height < 24 ? 'py-0.5' : 'py-1'} ${tone[s.course]}`}>
                  <span className={`block w-full shrink-0 truncate text-[13px] leading-4 font-medium ${s.why || done ? 'pr-4' : ''}`}>{s.title}</span>
                  {b.height >= 36 && <span className="tnum block text-xs whitespace-nowrap">{fmtTime(at.start)} – {fmtTime(at.start + at.dur)}</span>}
                  {done ? <Check size={14} className="absolute top-1 right-1" />
                    : s.why && <span className="mark absolute top-1.5 right-1.5 size-2.5 rounded-full bg-why ring-2 ring-surface" />}
                </button>
                {!done && !phone && <div data-resize className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize touch-none" {...track('resize', s.id, s)} />}
                {open === s.id && popover(s, s, beside(s))}
              </div>
            )
          })}

          {draft && shows(draft.day) && (
            <div className="absolute rounded-md border-[1.5px] border-accent bg-accent-wash" style={box(draft)}>
              <span className="tnum block truncate px-2 text-xs text-accent">{fmtTime(draft.start)} – {fmtTime(draft.start + draft.dur)}</span>
              {draft.ready && <PlannerPopover slot={draft} blocked={blocked} place={beside(draft)} onSave={add} onChange={startDraft}
                onClose={() => { setDraft(null); focus(`[data-day="${draft.day}"]`) }} />}
            </div>
          )}
        </div>

        {ask && <PlannerBusyBar ask={ask} setAsk={setAsk} blocked={blocked} testDay={testDay} result={asked} onApply={squeezeNow} onClose={closeAsk} />}
        {notice && !ask && (
          <p role={notice.bad ? 'alert' : 'status'} className={`absolute bottom-2 left-1/2 z-40 -translate-x-1/2 ${float} rounded-2xl px-4 py-2 text-sm ${notice.bad ? 'text-miss' : ''} phone:fixed phone:inset-x-3 phone:bottom-[calc(var(--tabs)+8px)] phone:translate-x-0`}>{notice.text}</p>
        )}
      </div>
    </div>
  )
}
