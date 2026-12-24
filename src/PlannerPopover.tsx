import { useState } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import { ACCOUNT } from './mode'
import { linkTo, topicOfSkill } from './topics'
import { type Course, courseIds, courseName, dateNum, DAYS, dot, fmtDur, fmtTime, opens } from './data'
import { field, float, primary, small } from './ui'

export type Slot = { day: number; start: number; dur: number }
export type Fields = Slot & { title: string; course: Course }

const steps = (from: number, to: number, current: number) =>
  [...new Set([...Array.from({ length: (to - from) / 15 + 1 }, (_, i) => from + i * 15), current])].sort((a, b) => a - b)
const box = `${field} px-1.5 py-1.5`

/** Names a new session, or changes the time of an existing one. `onSave` returns the reason when it is refused. */
export function PlannerPopover({ session, was, slot, blocked, place, done, onSave, onChange, onClose, onRemove, onMissed, onDone }: {
  session?: { title: string; course: Course; why?: string; topic?: string; skill?: string }
  was?: Slot // where a squeeze that can still be undone took it from
  slot: Slot
  blocked: number[]
  place: string
  done?: boolean // finished work is a record: it can be read, not moved or deleted
  onSave: (f: Fields) => string | undefined
  onChange?: (slot: Slot) => void
  onClose: () => void
  onRemove?: () => void
  onMissed?: () => void
  onDone?: () => void // toggles; absent when Practice decides
}) {
  const [error, setError] = useState<string>()
  const none = !session && !courseIds.length // a new session needs a course
  // As on Today: in an account, a session planned by skill opens that skill's topic.
  const topic = session?.topic ?? (ACCOUNT && session?.skill ? topicOfSkill(session.skill) : undefined)
  const read = (form: HTMLFormElement): Fields => {
    const f = new FormData(form)
    return {
      title: String(f.get('title') ?? '').trim(), course: f.get('course') as Course,
      day: Number(f.get('day')), start: Number(f.get('start')), dur: Number(f.get('dur')),
    }
  }
  return (
    <form role="dialog" aria-label={session?.title ?? 'New session'}
      onSubmit={(e) => { e.preventDefault(); setError(onSave(read(e.currentTarget))) }}
      onChange={(e) => { setError(undefined); onChange?.(read(e.currentTarget)) }}
      className={`absolute z-20 w-[272px] rounded-2xl ${float} p-3.5 text-ink ${place} phone:fixed phone:inset-x-2 phone:top-auto phone:bottom-[calc(var(--tabs)+8px)] phone:z-[45] phone:max-h-[70dvh] phone:w-auto phone:overflow-auto`}>
      <div className="flex items-center gap-1">
        {session ? <p className="line-clamp-4 min-w-0 flex-1 text-sm wrap-anywhere font-medium">{session.title}</p>
          : none ? <p className="flex-1 text-sm">No courses yet.</p>
          : <input name="title" autoFocus required pattern=".*\S.*" maxLength={80} aria-label="Session name" placeholder="Session name" className={`${box} flex-1`} />}
        {onRemove && !done && <button type="button" onClick={onRemove} aria-label="Delete session" className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-miss"><Trash2 size={16} strokeWidth={1.75} /></button>}
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface-2"><X size={16} strokeWidth={1.75} /></button>
      </div>
      {session && courseName[session.course] && <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted"><span className={`mark size-2 shrink-0 rounded-full ${dot[session.course]}`} /><span className="min-w-0 wrap-anywhere">{courseName[session.course]}</span></p>}
      {session?.why && !done && (
        <div className="mt-2">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-why"><span className="mark size-[7px] rounded-full bg-why" />Why here?</p>
          <p className="mt-1 text-sm leading-[1.45]">{session.why}</p>
          {was && <p className="tnum mt-1 text-sm text-muted">Before: {DAYS[was.day]} {fmtTime(was.start)}, {fmtDur(was.dur)}</p>}
        </div>
      )}
      {topic && <a href={linkTo(topic)} className="mt-2 flex min-h-6 w-fit items-center text-sm font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11">Open the videos</a>}
      {none ? <a href="#connections" className="mt-2 flex min-h-6 w-fit items-center text-sm font-medium text-accent underline decoration-edge underline-offset-4 hover:decoration-accent phone:min-h-11">Add a course</a> : done ? <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-ok"><Check size={16} strokeWidth={1.75} />Done{onDone && <button type="button" onClick={onDone} className="ml-auto min-h-6 text-muted hover:text-ink hover:underline">Not done</button>}</p> : <>
      {!session && (
        <select name="course" aria-label="Course" className={`${box} mt-2 w-full`}>
          {courseIds.map((id) => <option key={id} value={id}>{courseName[id]}</option>)}
        </select>
      )}
      <div className="tnum mt-2.5 grid grid-cols-[1.2fr_1fr_1.2fr] gap-1.5">
        <select name="day" aria-label="Day" defaultValue={slot.day} className={box}>
          {DAYS.map((d, i) => <option key={d} value={i} disabled={blocked.includes(i)}>{d} {dateNum(i)}</option>)}
        </select>
        <select name="start" aria-label="Start" defaultValue={slot.start} className={box}>
          {steps(Math.min(...DAYS.map((_, d) => Math.ceil(opens(d) / 15) * 15), 840), 1305, slot.start).map((m) => <option key={m} value={m}>{fmtTime(m)}</option>)}
        </select>
        <select name="dur" aria-label="Length" defaultValue={slot.dur} className={box}>
          {steps(15, 120, slot.dur).map((m) => <option key={m} value={m}>{fmtDur(m)}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
      <div className="mt-3 flex flex-wrap items-stretch gap-1">
        <button className={primary}>Save</button>
        {onMissed && <button type="button" onClick={onMissed} className={small}>I missed this</button>}
        {onDone && <button type="button" onClick={onDone} className={small}>Done</button>}
      </div>
      </>}
    </form>
  )
}
