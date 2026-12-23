import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Eye, ListVideo, Play, X } from 'lucide-react'
import type { Video } from './topics'
import { float } from './ui'

const outside = { target: '_blank', rel: 'noreferrer' } as const
// Inset and two-tone, so it is not cut off by the rounded box and shows on any picture. The ! beats the unlayered rule in index.css.
const overPicture = 'relative block size-full rounded-xl focus-visible:outline-4! focus-visible:-outline-offset-4! focus-visible:after:absolute focus-visible:after:inset-1 focus-visible:after:z-10 focus-visible:after:rounded-lg focus-visible:after:border-2 focus-visible:after:border-surface'
const watchLink = (v: Video) => `https://www.youtube.com/watch?v=${v.id}`
/** A playlist made by the link itself, so nobody needs an account. YouTube takes up to 50 videos. */
export const playlistLink = (videos: readonly Video[]) => `https://www.youtube.com/watch_videos?video_ids=${videos.slice(0, 50).map((v) => v.id).join(',')}`

/** The videos of one topic, each with five silent seconds to judge it by. Its pictures come from YouTube, so this is shown only when asked for. */
export function Previews({ videos, play }: { videos: Video[]; play: (v: Video) => void }) {
  const [on, setOn] = useState<string | null>(null)
  const timer = useRef(0)
  const after = (ms: number, id: string | null) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOn(id), ms) }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div className="w-full pb-2 pl-9 phone:order-1 phone:pl-0">
      <ul className="grid grid-cols-3 gap-4 phone:grid-cols-[minmax(0,1fr)]">
        {videos.map((v) => {
          const picture = <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" className="size-full object-cover" />
          const name = `${v.away ? 'Open on YouTube' : 'Watch'}: ${v.title}`
          return (
            <li key={v.id} className="min-w-0">
              <div className="relative aspect-video overflow-hidden rounded-xl bg-surface-2"
                onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !v.away && !matchMedia('(prefers-reduced-motion: reduce)').matches) after(350, v.id) }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') after(0, null) }}>
                {v.away ? <a href={watchLink(v)} {...outside} aria-label={name} className={overPicture}>{picture}</a>
                  : <button onClick={() => { after(0, null); play(v) }} aria-label={name} className={overPicture}>{picture}</button>}
                {on === v.id && <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&mute=1&controls=0&start=20&end=25&rel=0`} title={`Preview of ${v.title}`} allow="autoplay" tabIndex={-1} onLoad={() => after(6500, null)} referrerPolicy="strict-origin-when-cross-origin" className="pointer-events-none absolute inset-0 size-full" />}
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-medium" title={v.title}>{v.title}</p>
              <div className="flex items-center justify-between gap-2 text-sm text-muted"><span className="tnum">{v.by} · {v.min} min</span>
                {v.away ? <a href={watchLink(v)} {...outside} className="flex items-center gap-1 py-1 underline underline-offset-2 hover:text-ink phone:min-h-11">YouTube<ArrowUpRight size={15} /></a>
                  : <button onClick={() => after(0, on === v.id ? null : v.id)} aria-pressed={on === v.id} className="flex items-center gap-1.5 py-1 hover:text-ink phone:min-h-11"><Eye size={15} />Preview 5 s</button>}</div>
            </li>
          )
        })}
      </ul>
      {videos.length > 1 && <a href={playlistLink(videos)} {...outside} className="mt-2 flex w-fit items-center gap-1.5 py-0.5 text-sm font-medium text-accent underline underline-offset-2 phone:min-h-11"><ListVideo size={16} />Play all {videos.length} on YouTube</a>}
    </div>
  )
}

/** The whole video over the page, with the topic's other videos one press away. */
export function VideoPopup({ title, videos, first, link, close }: { title: string; videos: Video[]; first: Video; link: string; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [on, setOn] = useState(first)
  useEffect(() => { box.current?.showModal() }, [])
  return (
    <dialog ref={box} aria-label={title} onClose={close} onClick={(e) => { if (e.target === box.current) box.current.close() }} className={`${float} m-auto w-[min(960px,calc(100vw-32px))] max-w-none overflow-hidden rounded-2xl p-0 text-ink backdrop:bg-black/60`}>
      <div className="flex items-center gap-3 px-5 py-3 phone:px-4"><h2 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{title}</h2>
        <button onClick={() => box.current?.close()} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink phone:size-11"><X size={18} /></button></div>
      <iframe key={on.id} src={`https://www.youtube-nocookie.com/embed/${on.id}?autoplay=1&rel=0`} title={on.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block aspect-video w-full bg-surface-2" />
      <div className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm phone:px-4">
        {videos.filter((v) => !v.away).map((v) => <button key={v.id} onClick={() => setOn(v)} aria-pressed={v === on} title={v.title} className={`tnum flex items-center gap-1.5 rounded-full border-2 px-3 py-1 phone:min-h-11 ${v === on ? 'border-accent' : 'border-line hover:border-muted'}`}><Play size={12} fill={v === on ? 'currentColor' : 'none'} />{v.by} {v.min} min</button>)}
        <a href={link} className="ml-auto py-0.5 font-medium text-accent underline underline-offset-2 phone:flex phone:min-h-11 phone:items-center">Open topic</a>
      </div>
    </dialog>
  )
}
