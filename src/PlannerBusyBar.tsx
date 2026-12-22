import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { readBusy } from './ai/client'
import type { BusyChange } from './ai/types'
import { usePhone } from './phone'
import { checkBusy, parseBusy, parseHours, refusal, type squeezeWeek } from './busy'
import type { Event } from './engine/types'
import { dateNum, dateOf, DAYS, dayOf, fmtTime, isoOf, LAST_DATE_DAY, TODAY } from './data'
import { ACCOUNT, REAL } from './mode'

/** What the student is asking for: the full set of busy days and the test day, or busy hours on one day. */
export type Ask = { text: string; pick: boolean; days: number[]; testDay: number; hours?: Event }

const list = new Intl.ListFormat('en')
const names = (days: number[]) => list.format(days.map((d) => `${DAYS[d]} ${dateNum(d)}`))
const plain = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium'

export function PlannerBusyBar({ ask, setAsk, blocked, testDay, result, onApply, onClose }: {
  ask: Ask
  setAsk: (ask: Ask) => void
  blocked: number[]
  testDay: number
  result: ReturnType<typeof squeezeWeek> | null
  onApply: () => void
  onClose: () => void
}) {
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string>()
  const request = useRef(0)
  const phone = usePhone() // the keyboard would cover the sheet, so it waits for a tap
  useEffect(() => () => { request.current++ }, [])

  const show = (text: string, change: BusyChange | null) => setAsk({
    text, pick: false, hours: parseHours(text) ?? undefined,
    days: change?.type === 'block' ? DAYS.map((_, d) => d).filter((d) => blocked.includes(d) || (d >= change.from && d <= change.to)) : blocked,
    testDay: change?.type === 'deadline' ? change.date : testDay,
  })
  const reset = () => { request.current++; setReading(false); setError(undefined) }
  const type = (text: string) => { reset(); show(text, parseBusy(text)) }
  const read = async () => {
    const text = ask.text.trim()
    if (!text || result || reading) return
    if (ask.hours) return setError('That time is already blocked.')
    if (parseBusy(text)) return setError('Those days are already blocked.')
    // An account has no AI, and the recorded answers are about the made-up student's week.
    if (ACCOUNT) return setError("Couldn't read that. Pick the dates instead.")
    reset()
    const mine = request.current
    setReading(true)
    try {
      const change = checkBusy(await readBusy(text))
      if (mine !== request.current) return
      const no = change && refusal(text, change)
      show(ask.text, no ? null : change)
      if (no) setError(no)
      else if (!change) setError('No dates found in that. Pick them instead.')
      else if (change.type === 'block' ? DAYS.every((_, d) => d < change.from || d > change.to || blocked.includes(d)) : change.date === testDay)
        setError('That is already in your plan.')
    } catch {
      if (mine === request.current) setError("Couldn't read that right now. Pick the dates instead.")
    }
    if (mine === request.current) setReading(false)
  }

  const added = ask.days.filter((d) => !blocked.includes(d))
  const freed = blocked.filter((d) => !ask.days.includes(d))
  const parts = [
    ask.hours && `block ${names([ask.hours.day])}, ${ask.hours.start + ask.hours.dur === 1440 ? `after ${fmtTime(ask.hours.start)}` : `${fmtTime(ask.hours.start)} – ${fmtTime(ask.hours.start + ask.hours.dur)}`}`,
    added.length && `block ${names(added)}`, freed.length && `free ${names(freed)}`,
    ask.testDay !== testDay && `move the test to ${dateOf(ask.testDay).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}`,
  ].filter(Boolean).join(', ')

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ask.pick) void read() }}
      className="glass absolute bottom-2 left-1/2 z-30 w-[600px] -translate-x-1/2 rounded-2xl border border-white/60 p-4 shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)] dark:border-line phone:fixed phone:inset-x-2 phone:bottom-[calc(var(--tabs)+8px)] phone:z-[45] phone:w-auto phone:translate-x-0">
      <div className="flex items-center gap-2">
        {ask.pick && REAL ? <p className="flex-1 text-[15px]">Click the days you are busy.</p> : ask.pick ? (
          <label className="flex flex-1 items-center gap-3 text-[15px]">Test date
            <input type="date" autoFocus={!phone} min={isoOf(TODAY + 1)} max={isoOf(LAST_DATE_DAY)} defaultValue={isoOf(ask.testDay)}
              onChange={(e) => { const day = dayOf(e.target.value); setAsk({ ...ask, testDay: day > TODAY && day <= LAST_DATE_DAY ? day : testDay }) }}
              className="tnum rounded-[10px] border border-line bg-surface px-3 py-2 text-[15px]" />
          </label>
        ) : (
          <input autoFocus={!phone} onFocus={(e) => e.currentTarget.select()} value={ask.text} onChange={(e) => type(e.target.value)} maxLength={300} aria-label="When are you busy?" placeholder="Busy tomorrow 4 to 6"
            className="min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3.5 py-2.5 text-[15px]" />
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2"><X size={18} strokeWidth={1.75} /></button>
      </div>
      <div className="mt-3.5 flex items-center gap-2 phone:flex-wrap phone:justify-end">
        <div className="tnum min-w-0 flex-1 phone:basis-full" aria-live="polite">
          {result ? (
            <>
              <p className="text-[15px] font-medium">{parts[0].toUpperCase() + parts.slice(1)}?</p>
              <p className="text-[13px] text-muted">
                {result.moved || 'No'} {result.moved === 1 ? 'session moves' : 'sessions move'}.{result.shorter > 0 && ` ${result.shorter} ${result.shorter === 1 ? 'gets' : 'get'} shorter.`}{!REAL && ask.testDay === testDay && ' The test date stays.'}
              </p>
              {result.unplaced > 0 && <p className="text-[13px] text-miss">{result.unplaced} {result.unplaced === 1 ? "session doesn't" : "sessions don't"} fit.</p>}
              {result.warnings.filter((w) => w.includes('-minute limit')).map((w) => <p key={w} className="text-[13px] text-miss">{w}</p>)}
            </>
          ) : error ? <p role="alert" className="text-sm text-miss">{error}</p>
            : ask.pick && <p className="text-[15px] font-medium">Which days are busy?</p>}
        </div>
        {!ask.pick && <button type="button" onClick={() => { reset(); setAsk({ ...ask, pick: true, hours: undefined }) }} className={plain}>Pick dates</button>}
        {result || ask.pick
          ? <button type="button" disabled={!result} onClick={onApply} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-50">Squeeze my week</button>
          : <button disabled={!ask.text.trim() || reading} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-50">{reading ? 'Reading…' : 'Read'}</button>}
      </div>
    </form>
  )
}
