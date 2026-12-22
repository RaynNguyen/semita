import { ArrowUpRight, X } from 'lucide-react'
import { apsOf, channels } from './channels'
import { courseIds, courseName } from './data'
import { update, useStudy } from './state'

export function Videos() {
  const aps = (useStudy().aps ?? courseIds.flatMap((c) => { const ap = courseName[c].replace(/^AP /i, ''); return channels[ap] ? [ap] : apsOf[c] ?? [] })).filter((ap) => channels[ap])
  return (
    <div className="px-8 pt-6 pb-8">
      <div className="flex items-center justify-between gap-6">
        <h1 className="font-display text-[30px] font-medium">Videos</h1>
        <select aria-label="Add an AP class" value="" onChange={(e) => update({ aps: [...aps, e.target.value] })} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium">
          <option value="" disabled>Add an AP class</option>
          {Object.keys(channels).filter((ap) => !aps.includes(ap)).map((ap) => <option key={ap}>{ap}</option>)}
        </select>
      </div>
      {!aps.length && <p className="mt-6 text-muted">Add your AP classes to see YouTube channels for them.</p>}
      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-8">
      {aps.map((ap) => (
        <section key={ap} aria-label={`AP ${ap}`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-medium">AP {ap}</h2>
            <button aria-label={`Remove AP ${ap}`} onClick={() => update({ aps: aps.filter((x) => x !== ap) })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={16} /></button>
          </div>
          {channels[ap].length ? (
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface px-5">
              {channels[ap].map(([name, handle, good]) => (
                <li key={handle}>
                  <a href={`https://www.youtube.com/@${handle}`} target="_blank" rel="noreferrer" className="group flex items-center gap-4 py-3.5">
                    <span className="flex-1"><span className="block font-medium group-hover:underline">{name}</span><span className="block text-sm text-muted">{good}</span></span>
                    <ArrowUpRight size={16} className="shrink-0 text-muted" aria-label="Opens YouTube" />
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">No channel worth recommending yet.</p>}
        </section>
      ))}
      </div>
    </div>
  )
}
