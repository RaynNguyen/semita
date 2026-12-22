import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { aiReady, draftQuestions, replayed } from './ai/client'
import { Crumbs, classLink, StatusDot } from './Classes'
import { sampleNotes } from './demoTopics'
import { drill, drillTopics } from './drills'
import { DAYS, fmtTime, ME } from './data'
import { Question } from './Notes'
import { getState, update, useStudy } from './state'
import { answerTopic, discardQuestion, keyOf, linkTo, markKnown, plannedFor, saveTopic, statusOf, topicOfSkill, topicsOf, type Asked, type Topic, type Unit, type Video } from './topics'

const quiet = 'rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium'
const primary = 'rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-40'

/** Nothing loads from YouTube until the student presses play. */
function Player({ videos, start }: { videos: Video[]; start?: string }) {
  const asked = videos.find((v) => v.id === start && !v.away)
  // A link followed inside the app was a click. An address that was pasted or reloaded was not, so it waits.
  const [on, setOn] = useState(() => (navigator.userActivation?.hasBeenActive ? asked : undefined))
  const first = asked ?? videos.find((v) => !v.away) ?? videos[0]
  const row = 'flex w-full items-center gap-3 py-2.5 text-left text-sm phone:min-h-11'
  const text = (v: Video) => <><span className="min-w-0 flex-1"><span className={`block truncate ${v === on ? 'font-medium text-accent' : 'font-medium'}`}>{v.title}</span><span className="tnum block text-muted">{v.by} · {v.min} min</span></span></>
  return (
    <section aria-label="Watch" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="aspect-video bg-surface-2">
        {on ? <iframe key={on.id} src={`https://www.youtube-nocookie.com/embed/${on.id}?autoplay=1&rel=0`} title={on.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="size-full" />
          : first.away ? null : (
            <button onClick={() => setOn(first)} className="group grid size-full place-items-center" aria-label={`${first.by} · ${first.min} min: play ${first.title}`}>
              <span className="flex flex-col items-center gap-3"><span className="grid size-16 place-items-center rounded-full bg-accent text-on-accent"><Play size={26} fill="currentColor" className="ml-1" /></span><span className="tnum text-sm text-muted">{first.by} · {first.min} min</span></span>
            </button>
          )}
      </div>
      <ul className="divide-y divide-line px-5 py-1 phone:px-4">
        {videos.map((v) => <li key={v.id}>{v.away
          ? <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" title={v.title} className={`${row} hover:text-accent`}>{text(v)}<ArrowUpRight size={16} className="shrink-0 text-muted" aria-label="Opens YouTube" /></a>
          : <button onClick={() => setOn(v)} title={v.title} aria-pressed={v === on} className={`${row} hover:text-accent`}>{text(v)}<Play size={15} className="shrink-0 text-muted" /></button>}</li>)}
      </ul>
    </section>
  )
}

export function TopicPage({ ap, unit, topic, video }: { ap: string; unit: Unit; topic: Topic; video?: string }) {
  const key = keyOf(ap, topic.n)
  const study = useStudy()
  const saved = study.topics?.[key] ?? {}
  const notes = saved.notes ?? '', questions = saved.questions ?? []
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ai, setAi] = useState<boolean | null>(null)
  const [round, setRound] = useState(0) // a new number draws the questions unanswered again
  useEffect(() => { aiReady().then(setAi, () => setAi(false)) }, [])
  const status = statusOf(saved), session = plannedFor(study, key)
  const all = topicsOf(ap), at = all.findIndex((t) => t.n === topic.n)
  const save = (patch: Parameters<typeof saveTopic>[2]) => update(saveTopic(getState(), key, patch))
  const sample = !ME && sampleNotes[key]
  const draft = async () => {
    setBusy(true); setError('')
    try {
      const made: Asked[] = await draftQuestions(notes)
      if (made.length) { save({ questions: made }); setRound(round + 1) } else setError('No questions came out of these notes. Write a little more and try again.')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    setBusy(false)
  }
  const practise = () => { setError(''); save({ questions: drill(key) }); setRound(round + 1) }
  const step = (t: Topic | undefined, name: string, Icon: typeof ChevronLeft) => t
    ? <a href={linkTo(keyOf(ap, t.n))} aria-label={`${name}: ${t.n} ${t.name}`} title={`${t.n} ${t.name}`} className={`${quiet} px-2 phone:grid phone:size-11 phone:place-items-center`}><Icon size={18} /></a>
    : <span className={`${quiet} px-2 opacity-40 phone:grid phone:size-11 phone:place-items-center`}><Icon size={18} /></span>
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-2">
      <Crumbs items={[['Classes', '#classes'], [`AP ${ap}`, classLink(ap)], [`Unit ${unit.n}`, classLink(ap, `/${unit.n}`)]]} />
      <div className="mt-1 flex items-start justify-between gap-6 phone:flex-col phone:items-stretch phone:gap-3">
        <div>
          <h1 className="font-display text-[30px] leading-tight font-medium"><span className="tnum text-muted">{topic.n}</span> {topic.name}</h1>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-muted phone:flex-wrap"><StatusDot status={status} />{status === 'known' ? 'Known' : status === 'started' ? 'Started' : 'Not started'}
            {session && <span className="tnum ml-3 flex items-center gap-1.5"><CalendarClock size={16} />{session.title.startsWith('Review') ? 'Back' : 'Planned'} {DAYS[session.day]} {fmtTime(session.start)}</span>}</p>
        </div>
        <div className="flex shrink-0 gap-2 phone:flex-wrap">
          {status !== 'known' ? <button onClick={() => update(markKnown(getState(), [key]))} className={quiet}>I know this</button> : saved.known && <button onClick={() => save({ known: false })} className={quiet}>I don’t know this yet</button>}
          {step(all[at - 1], 'Previous topic', ChevronLeft)}{step(all[at + 1], 'Next topic', ChevronRight)}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 items-stretch gap-6 phone:grid-cols-[minmax(0,1fr)] phone:gap-4">
        <Player videos={topic.videos} start={video} />
        <section aria-label="Notes" className="flex flex-col">
          <textarea aria-label={`Notes on ${topic.name}`} placeholder="Write notes while you watch" disabled={busy} value={notes} onChange={(e) => save({ notes: e.target.value })}
            className="block min-h-[320px] w-full flex-1 phone:min-h-[220px] resize-none rounded-2xl border border-line bg-surface p-5 leading-relaxed placeholder:text-muted" />
          <div className="mt-4 flex items-center gap-2 phone:flex-wrap">
            <button disabled={!notes.trim() || busy} onClick={draft} className={primary}>{busy ? 'Writing questions…' : questions.length && !questions[0].by ? 'Write new questions' : 'Make questions'}</button>
            {sample && !notes.trim() && <button onClick={() => save({ notes: sample })} className={`${quiet} py-2`}>Use sample notes</button>}
            {drillTopics.includes(key) && <button disabled={busy} onClick={practise} className={`${quiet} py-2`}>{questions[0]?.by === 'code' ? 'New numbers' : 'Practice questions'}</button>}
            {!ME && key === topicOfSkill('SE') && <a href="#practice" className={`${quiet} py-2 phone:flex phone:min-h-11 phone:items-center`}>Practise standard error</a>}
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-miss">{error}</p>}
          {ai === false && <p role="status" className="mt-3 text-sm text-muted">{ME ? 'The AI on this Mac is off, so it cannot write questions now.' : sample ? 'No AI is running here, so only the sample notes have questions, from a recorded answer.' : 'No AI is running here. Try the sample notes in AP Chemistry 6.4.'}</p>}
        </section>
      </div>
      {questions.length > 0 && (
        <section aria-label="Questions" className="mx-auto mt-10 max-w-[720px]">
          {!questions[0].by && (replayed.has(notes) || (ai === false && notes === sample)) && <p role="status" className="mb-4 text-sm text-muted">Recorded answer from the same AI.</p>}
          <ol className="space-y-6">{questions.map((q, i) => <Question key={`${round}/${q.prompt}`} q={q} n={i + 1} discard={() => update(discardQuestion(getState(), key, i))}
            onCheck={(right) => update(answerTopic(getState(), key, i, right))}
            again={<button onClick={() => document.querySelector('[aria-label="Watch"]')?.scrollIntoView({ block: 'center' })} className="flex items-center gap-1.5 text-sm font-medium text-accent hover:underline phone:min-h-11"><Play size={14} />Watch {topic.n} again</button>} />)}</ol>
          <p role="status" className="tnum mt-6 flex items-center justify-between text-sm text-muted"><span>{questions.filter((q) => q.right).length} of {questions.length} right{saved.card && session && ` · Back ${DAYS[session.day]} ${fmtTime(session.start)}`}</span>
            {questions.every((q) => q.at) && <button onClick={() => setRound(round + 1)} className={quiet}>Try them again</button>}</p>
        </section>
      )}
    </div>
  )
}
