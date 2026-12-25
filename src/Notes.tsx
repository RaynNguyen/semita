import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Check, ImagePlus, X } from 'lucide-react'
import { aiReady, draftQuestions, readNotes, replayed, SAMPLE_PAGE } from './ai/client'
import type { ConceptQuestion } from './ai/types'
import { ME } from './data'
import { getState, update, useStudy } from './state'
import { creditOf, placeOf } from './questions'
import { addToTopic, classes, keyOf, linkTo, maps, sessionTitle, type Asked } from './topics'
import { card, field, primary, quiet, title, pageGrid } from './ui'

const creditLink = 'inline-flex min-h-6 items-center underline decoration-edge underline-offset-4 hover:text-ink phone:min-h-11'

export const explanationName = (q: Asked) => q.bank ? q.src === 'ai' ? 'Explanation, written by AI' : 'Explanation from the source' : q.by === 'code' ? 'How to get it' : 'From your notes'

export function Question({ q, n, discard, onCheck, again }: { q: Asked; n: number; discard: () => void; onCheck?: (right: boolean) => void; again?: ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [checked, setChecked] = useState(false) // for an open question: its answer is shown
  const [had, setHad] = useState<boolean | null>(null) // for an open question: what the student said about their answer
  const credit = q.bank ? creditOf(q) : null
  const wrong = q.open ? had === false : checked && picked !== q.correct
  const mistake = q.choices.find((c) => c.k === picked && c.k !== q.correct)?.mistake
  // Check goes away once pressed, so focus moves to what it brought.
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => { if (checked) result.current?.focus() }, [checked, had])
  return (
    <li className={`${card} p-7 phone:p-4`}>
      <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
        <span className="tnum grid size-7 place-items-center rounded bg-ink text-sm font-medium text-bg">{n}</span>
        <span className="text-sm text-muted">{q.bank ? placeOf(q) || 'Copied question' : q.by === 'code' ? 'Worked out by code' : 'Drafted by AI, may be wrong'}</span>
        <button onClick={discard} aria-label={`Discard question ${n}`} className="ml-auto min-h-6 text-sm text-muted hover:text-ink hover:underline">Discard</button>
      </div>
      <p id={`q${n}`} className="mt-5 max-w-[70ch] text-[21px] leading-[1.45] break-words whitespace-pre-line">{q.prompt.replaceAll(' = ', '\u00a0=\u00a0')}</p>
      {!q.open && <div role="group" aria-labelledby={`q${n}`} className="mt-6 space-y-2.5">
        {q.choices.map((c) => {
          const isPick = picked === c.k, isRight = checked && c.k === q.correct, isWrong = checked && isPick && !isRight
          return (
            <button key={c.k} disabled={checked} aria-pressed={isPick} onClick={() => setPicked(c.k)}
              className={`flex w-full items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors phone:flex-wrap phone:gap-x-3 phone:px-3 ${isRight ? 'border-ok bg-ok-wash ring-2 ring-ok' : isWrong ? 'border-miss bg-miss-wash' : isPick ? 'border-ink ring-1 ring-ink' : 'border-edge hover:border-muted'}`}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-full border text-sm font-medium ${isPick && !checked ? 'mark border-ink bg-ink text-bg' : isRight ? 'mark border-ok bg-ok text-surface' : isWrong ? 'mark border-miss bg-miss text-surface' : 'border-muted'}`}>{isRight ? <><Check size={16} strokeWidth={2.5} aria-hidden /><span className="sr-only">{c.k}</span></> : c.k}</span>
              <span className="min-w-0 text-lg leading-snug break-words phone:max-w-[calc(100%-2.5rem)]">{c.text}</span>
              {isRight && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-ok"><Check size={16} /> Correct</span>}
              {isWrong && <span className="ml-auto flex shrink-0 items-center gap-1 text-sm font-medium text-miss"><X size={16} /> Your answer</span>}
            </button>
          )
        })}
      </div>}
      {/* Always there, so a screen reader hears what is put into it. */}
      <div ref={result} role="status" tabIndex={-1} className={checked ? 'mt-6 space-y-3' : 'sr-only'}>
        {checked && <>
          {!q.open && <p className="sr-only">{picked === q.correct ? 'Right.' : 'Wrong.'}</p>}
          {mistake && <p className="text-miss">{mistake}</p>}
          {q.open && <div className="rounded-xl bg-surface-2 px-4 py-3"><p className="text-sm text-muted">Answer</p><p className="mt-1 break-words whitespace-pre-wrap">{q.choices[0].text}</p></div>}
          {q.quote && <div className="rounded-xl bg-surface-2 px-4 py-3"><p className="text-sm text-muted">{explanationName(q)}</p><p className="mt-1 whitespace-pre-wrap">{q.quote}</p></div>}
          {had !== null && <p className="text-sm font-medium">Saved as {had ? 'I had it' : 'not yet'}.</p>}
        </>}
      </div>
      {q.open && checked && had === null && <div role="group" aria-label={`Did you have the answer to question ${n}?`} className="mt-4 flex justify-end gap-2">
        {([['I had it', true], ['Not yet', false]] as const).map(([text, right]) => <button key={text} onClick={() => { setHad(right); onCheck?.(right) }} className={`${quiet} phone:min-h-11`}>{text}</button>)}
      </div>}
      {!checked ? <button disabled={!q.open && !picked} onClick={() => { setChecked(true); if (!q.open) onCheck?.(picked === q.correct) }} className={`${primary} mt-6 ml-auto block phone:min-h-11`}>{q.open ? 'Show answer' : 'Check'}</button>
        : wrong && again && <div className="mt-3">{again}</div>}
      {credit?.text && <p className="mt-5 flex flex-wrap items-center gap-x-2 border-t border-dashed border-line pt-3 text-xs text-muted">
        {credit.url ? <a href={credit.url} target="_blank" rel="noreferrer" className={creditLink}>{credit.text}</a> : <span>{credit.text}</span>}
        {credit.licenceUrl ? <a href={credit.licenceUrl} target="_blank" rel="noreferrer" className={creditLink}>{credit.licence}</a> : credit.licence && <span>{credit.licence}</span>}
      </p>}
    </li>
  )
}

export function Notes() {
  const study = useStudy()
  const [pages, setPages] = useState<Record<string, string>>({}) // what was last saved to each topic
  const [kept, setKept] = useState('') // the topic these notes were saved to
  const [photo, setPhoto] = useState<{ file: Blob; url: string; sample?: boolean } | null>(null)
  const [text, setText] = useState('')
  const [recorded, setRecorded] = useState('') // the sample page's saved answer, while it is still in the text
  const [questions, setQuestions] = useState<{ q: ConceptQuestion; id: string }[] | null>(null)
  const [busy, setBusy] = useState<'photo' | 'questions' | null>(null)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [ai, setAi] = useState<boolean | null>(null)
  const check = () => { aiReady().then(setAi, () => setAi(false)) }
  useEffect(check, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const choose = (file?: File) => {
    if (!file || busy) return
    if (!file.type.startsWith('image/')) return setError('That file is not a photo.')
    setError(''); setPhoto({ file, url: URL.createObjectURL(file) })
  }
  const sample = async () => {
    setError('')
    const res = await fetch('/samples/notes.jpg').catch(() => null)
    if (!res?.ok) return setError('The sample page could not be opened.')
    const file = await res.blob()
    setPhoto({ file, url: URL.createObjectURL(file), sample: true })
  }
  const run = async (kind: 'photo' | 'questions', job: () => Promise<void>) => {
    setBusy(kind); setError('')
    try { await job() } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    setBusy(null); check()
  }
  // A second page is added below the first, so corrections are never overwritten.
  const read = () => run('photo', async () => { const page = await readNotes(photo!.file, photo!.sample ? SAMPLE_PAGE : undefined); if (photo!.sample) setRecorded(replayed.has(SAMPLE_PAGE) ? page : ''); setText((t) => (t.trim() ? `${t.trimEnd()}\n\n${page}` : page)) })
  const draft = () => run('questions', async () => { const made = await draftQuestions(text); setQuestions(made.map((q) => ({ q, id: crypto.randomUUID() }))) })

  // Added below what the topic already has, so nothing written there is lost.
  const keep = (key: string) => {
    update(addToTopic(getState(), key, text, (questions ?? []).map((x) => x.q), pages[key]))
    setPages({ ...pages, [key]: text.trim() })
    setKept(key)
  }

  return (
    <div className="flex min-h-full flex-col px-8 pt-6 pb-8 phone:px-4 phone:pt-4">
      <h1 className={title}>Notes</h1>
      {ai === false && <p role="status" className="mt-4 rounded-[10px] bg-surface-2 px-4 py-2.5 text-sm">{ME ? 'The AI on this Mac is off, so it cannot read photos or write questions now.' : 'Recorded answers from Ministral 3 14B, an open AI model that runs on your own Mac. Here, only the sample page can be read.'}</p>}
      {error && <p role="alert" className="mt-4 rounded-[10px] bg-miss-wash px-4 py-2.5 text-sm text-miss">{error}</p>}
      <div className="mt-6 grid flex-1 grid-cols-2 gap-5 phone:grid-cols-[minmax(0,1fr)] phone:gap-6">
        <section aria-label="Photo of your notes" className="flex flex-col" onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]) }}>
          <label className={`relative grid min-h-[400px] flex-1 phone:min-h-[220px] cursor-pointer place-items-center overflow-hidden rounded-2xl focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${over ? 'border-2 border-accent bg-accent-wash' : photo ? 'border border-line bg-surface' : 'border border-dashed border-muted bg-surface'}`}>
            <input type="file" accept="image/*" disabled={!!busy} aria-label={photo ? 'Choose another photo' : 'Add a photo of your notes'} className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
            {photo ? <img src={photo.url} alt="Your page of notes" className="pointer-events-none absolute inset-0 size-full object-contain" onError={() => { setPhoto(null); setError('This photo cannot be opened here. Try a JPEG or PNG.') }} />
              : <span className="flex flex-col items-center gap-3 font-medium"><ImagePlus size={28} strokeWidth={1.75} className="text-accent" />Add a photo of your notes</span>}
          </label>
          <div className="mt-4 flex gap-2 phone:flex-wrap">
            <button disabled={!photo || !!busy} onClick={read} className={primary}>{busy === 'photo' ? 'Reading…' : 'Read this photo'}</button>
            {photo && !busy && <button onClick={() => setPhoto(null)} className={quiet}>Remove</button>}
            {!ME && !photo && <button onClick={sample} className={quiet}>Use a sample page</button>}
          </div>
        </section>
        <section className="flex flex-col">
          <textarea aria-label="Your notes as text" placeholder="Your notes as text" disabled={!!busy} value={text} onChange={(e) => { setText(e.target.value); setKept('') }}
            className="block min-h-[400px] w-full flex-1 phone:min-h-[220px] resize-none rounded-[10px] border border-edge bg-surface p-5 leading-relaxed placeholder:text-muted" />
          <div className="mt-4 flex items-center gap-2 phone:flex-wrap">
            <button disabled={!text.trim() || !!busy} onClick={draft} className={`${primary} shrink-0`}>{busy === 'questions' ? 'Writing questions…' : questions ? 'Write new questions' : 'Make questions'}</button>
            {kept ? <p role="status" className="text-sm">Saved to <a href={linkTo(kept)} className="font-medium text-accent underline underline-offset-2">{sessionTitle(kept)}</a></p> : (
              <select aria-label="Save these notes to a topic" value="" disabled={!text.trim() || !!busy} onChange={(e) => keep(e.target.value)} className={`${field} max-w-[220px] px-4 py-2 font-medium disabled:bg-surface-2 disabled:text-muted`}>
                <option value="" disabled>Save to a topic</option>
                {classes(study).flatMap((ap) => maps[ap]?.map((u) => <optgroup key={ap + u.n} label={`AP ${ap}, Unit ${u.n}`}>{u.topics.map((t) => <option key={t.n} value={keyOf(ap, t.n)}>{t.n} {t.name}</option>)}</optgroup>) ?? [])}
              </select>
            )}
          </div>
        </section>
      </div>
      {recorded && text.includes(recorded) && <p role="status" className="mt-4 text-sm text-muted">Recorded answer from Ministral 3 14B.</p>}
      {questions && (
        <div className={`${pageGrid} mt-10`}>
        <section aria-label="Questions from your notes" className="col-span-12 min-[1280px]:col-span-8">
          {questions.length ? <ol className="space-y-6">{questions.map(({ q, id }, i) => <Question key={id} q={q} n={i + 1} discard={() => setQuestions(questions.filter((x) => x.id !== id))} />)}</ol>
            : <p role="status" className="text-center text-muted">No questions here. Add more notes and try again.</p>}
        </section>
        </div>
      )}
    </div>
  )
}
