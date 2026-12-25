import { useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarClock, ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { Crumbs, classLink, StatusDot } from './Classes'
import { drillTopics } from './drills'
import { DAYS, fmtTime } from './data'
import { REAL } from './mode'
import { Question } from './Notes'
import { bankTopics } from './questions'
import { getState, update, useStudy } from './state'
import { answerTopic, discardQuestion, keyOf, linkTo, markKnown, newNumbers, plannedFor, saveTopic, statusOf, topicOfSkill, topicsOf, type Topic, type Unit, type Video } from './topics'
import { card, primary, quiet, small, title, pageGrid } from './ui'

const arrow = 'grid h-8 w-9 place-items-center rounded-full border phone:size-11'

/** Nothing loads from YouTube until the student presses play. */
function Player({ videos, start, children }: { videos: Video[]; start?: string; children: ReactNode }) {
  const asked = videos.find((v) => v.id === start && !v.away)
  // A link followed inside the app was a click. An address that was pasted or reloaded was not, so it waits.
  const [on, setOn] = useState(() => (navigator.userActivation?.hasBeenActive ? asked : undefined))
  const first = asked ?? videos.find((v) => !v.away) ?? videos[0]
  const row = '-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[10px] px-2 py-2.5 text-left text-sm hover:bg-surface-2 phone:min-h-11'
  const text = (v: Video) => <><span className="min-w-0 flex-1"><span className={`line-clamp-2 ${v === on ? 'font-semibold' : 'font-medium'}`}>{v.title}</span><span className="tnum block text-muted">{v.by} · {v.min} min</span></span></>
  return (
    <section aria-label="Watch" className={`${card} ${pageGrid} mt-6 overflow-hidden phone:gap-0`}>
      <div className="col-span-8 aspect-video bg-surface-2">
        {on ? <iframe key={on.id} src={`https://www.youtube-nocookie.com/embed/${on.id}?autoplay=1&rel=0`} title={on.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="size-full" />
          : first.away ? null : (
            <button onClick={() => setOn(first)} className="grid size-full place-items-center focus-visible:-outline-offset-4!" aria-label={`${first.by} · ${first.min} min: play ${first.title}`}>
              <span className="flex flex-col items-center gap-3"><span className="grid size-16 place-items-center rounded-full bg-accent text-on-accent"><Play size={26} fill="currentColor" className="ml-1" /></span><span className="tnum text-sm text-muted">{first.by} · {first.min} min</span></span>
            </button>
          )}
      </div>
      <div className="col-span-4 flex flex-col py-2 pr-5 phone:px-4">
      <ul className="divide-y divide-line">
        {videos.map((v) => <li key={v.id}>{v.away
          ? <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" title={v.title} className={row}>{text(v)}<ArrowUpRight size={16} className="shrink-0 text-muted" aria-label="Opens YouTube" /></a>
          : <button onClick={() => setOn(v)} title={v.title} aria-pressed={v === on} className={`${row} ${v === on ? 'bg-surface-2' : ''}`}>{text(v)}<Play size={15} fill={v === on ? 'currentColor' : 'none'} className={`shrink-0 ${v === on ? '' : 'text-muted'}`} /></button>}</li>)}
      </ul>
      <div className="mt-auto flex flex-wrap gap-2 py-3 empty:hidden">{children}</div>
      </div>
    </section>
  )
}

/** A topic's saved questions, each with its own check. `more` joins the last line when all are answered. */
export function TopicQuestions({ ap, topic, again, more }: { ap: string; topic: Topic; again: ReactNode; more?: ReactNode }) {
  const key = keyOf(ap, topic.n)
  const study = useStudy()
  const [round, setRound] = useState(0) // a new number shows the questions unanswered again
  const { questions = [], card } = study.topics?.[key] ?? {}, session = plannedFor(study, key)
  if (!questions.length) return null
  return (
    <div className={`${pageGrid} mt-10 phone:mt-6`}>
    <section aria-label="Questions" className="col-span-12 scroll-mt-6 min-[1280px]:col-span-8">
      <ol className="space-y-6">{questions.map((q, i) => <Question key={`${round}/${q.ref}/${q.prompt}`} q={q} n={i + 1} discard={() => update(discardQuestion(getState(), key, i))}
        onCheck={(right) => update(answerTopic(getState(), key, i, right))} again={again} />)}</ol>
      <div className="mt-6 flex items-center justify-between gap-3 text-sm text-muted phone:flex-wrap"><p role="status" className="tnum">{questions.filter((q) => q.right).length} right of {questions.filter((q) => q.at).length} answered{card && session && ` · Back ${DAYS[session.day]} ${fmtTime(session.start)}`}</p>
        {questions.every((q) => q.at) && <span className="flex gap-2"><button onClick={() => setRound(round + 1)} className={small}>Try them again</button>{more}</span>}</div>
    </section>
    </div>
  )
}

export function TopicPage({ ap, unit, topic, video }: { ap: string; unit: Unit; topic: Topic; video?: string }) {
  const key = keyOf(ap, topic.n)
  const study = useStudy()
  const saved = study.topics?.[key] ?? {}
  const notes = saved.notes ?? '', questions = saved.questions ?? []
  const [draws, setDraws] = useState(0)
  const status = statusOf(saved), session = plannedFor(study, key)
  const all = topicsOf(ap), at = all.findIndex((t) => t.n === topic.n)
  const save = (patch: Parameters<typeof saveTopic>[2]) => update(saveTopic(getState(), key, patch))
  const practise = () => {
    update(newNumbers(getState(), key)); setDraws(draws + 1)
    requestAnimationFrame(() => document.querySelector('[aria-label="Questions"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const step = (t: Topic | undefined, name: string, Icon: typeof ChevronLeft) => t
    ? <a href={linkTo(keyOf(ap, t.n))} aria-label={`${name}: ${t.n} ${t.name}`} title={`${t.n} ${t.name}`} className={`${arrow} border-line bg-surface`}><Icon size={18} /></a>
    : <span className={`${arrow} border-transparent bg-surface-2 text-muted`}><Icon size={18} /></span>
  return (
    <div className="px-8 pt-6 pb-8 phone:px-4 phone:pt-2">
      <Crumbs items={[['Classes', '#classes'], [`AP ${ap}`, classLink(ap)], [`Unit ${unit.n}`, classLink(ap, `/${unit.n}`)]]} />
      <div className="mt-1 flex items-start justify-between gap-6 phone:flex-col phone:items-stretch phone:gap-3">
        <div>
          <h1 className={`${title} leading-tight`}><span className="tnum text-muted">{topic.n}</span> {topic.name}</h1>
          <p className="mt-1.5 flex items-center gap-2 text-sm text-muted phone:flex-wrap"><StatusDot status={status} />{status === 'known' ? 'Known' : status === 'started' ? 'Started' : 'Not started'}
            {session && <span className="tnum ml-3 flex items-center gap-1.5"><CalendarClock size={16} />{session.title.startsWith('Review') ? 'Back' : 'Planned'} {DAYS[session.day]} {fmtTime(session.start)}</span>}</p>
        </div>
        <div className="flex shrink-0 gap-2 phone:flex-wrap">
          {status !== 'known' ? <button onClick={() => update(markKnown(getState(), [key]))} className={small}>I know this</button> : saved.known && <button onClick={() => save({ known: false })} className={small}>I don’t know this yet</button>}
          {step(all[at - 1], 'Previous topic', ChevronLeft)}{step(all[at + 1], 'Next topic', ChevronRight)}
        </div>
      </div>
      <Player videos={topic.videos} start={video}>
        {drillTopics.includes(key) && <button onClick={practise} className={primary}>{questions[0]?.by === 'code' ? 'New numbers' : 'Practice questions'}</button>}
        {bankTopics.has(key) && !drillTopics.includes(key) && !questions.some((q) => q.bank) && <a href={`#practice/${encodeURIComponent(ap)}/${topic.n}`} className={`${primary} text-center phone:flex phone:min-h-11 phone:items-center`}>Practice questions</a>}
        {!REAL && key === topicOfSkill('SE') && <a href="#practice/review" className={`${quiet} phone:flex phone:min-h-11 phone:items-center`}>Practice standard error</a>}
      </Player>
      {notes.trim() && (
        <section aria-label="Your notes" className={`${card} mt-6 p-5 phone:mt-4 phone:p-4`}>
          <h2 className="text-sm text-muted">Your notes</h2>
          <p className="mt-2 max-w-[70ch] leading-relaxed break-words whitespace-pre-wrap">{notes}</p>
        </section>
      )}
      <TopicQuestions key={draws} ap={ap} topic={topic}
        again={<button onClick={() => document.querySelector('[aria-label="Watch"]')?.scrollIntoView({ block: 'center' })} className="flex items-center gap-1.5 py-0.5 text-sm font-medium text-accent underline underline-offset-2 phone:min-h-11"><Play size={14} />Watch {topic.n} again</button>} />
    </div>
  )
}
