import { useRef, useState } from 'react'
import { disconnectAll } from './links'
import { ME } from './data'
import { reset } from './state'
import { exportAll, importAll } from './store'

const button = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium'

export function Settings() {
  const confirm = useRef<HTMLDialogElement>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const download = () => {
    setNote(''); setError('')
    try {
      const json = exportAll()
      if (json === 'null') return setNote('Nothing saved yet.')
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      Object.assign(document.createElement('a'), { href: url, download: 'semita-data.json' }).click()
      setTimeout(() => URL.revokeObjectURL(url))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const bring = async (file?: File) => {
    if (!file) return
    download() // the current save, in case this was the wrong file
    try { importAll(await file.text()); location.reload() } catch (e) { setError(`${file.name} was not imported. ${e instanceof Error ? e.message : ''}`) }
  }
  const remove = async () => {
    // The links go first: if that fails, nothing is reported as deleted.
    try { if (ME) await disconnectAll() } catch (e) { confirm.current?.close(); return setError(`Nothing was deleted. ${e instanceof Error ? e.message : ''}`) }
    reset(); setError(''); setNote(exportAll() === 'null' ? 'Everything deleted.' : ''); confirm.current?.close()
  }

  return (
    <div className="px-8 pt-6">
      <h1 className="font-display text-[30px] font-medium">Settings</h1>
      <div className="mt-6 flex gap-2">
        <button onClick={() => { location.hash = 'setup' }} className={button}>Redo setup</button>
        <button onClick={download} className={button}>Export my data</button>
        <label className={`${button} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>Import my data
          <input type="file" accept=".json" className="sr-only" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button onClick={() => confirm.current?.showModal()} className={`${button} text-miss`}>Delete everything</button>
      </div>
      <p role="status" className="mt-4 text-sm text-muted">{note}</p>
      {error && <p role="alert" className="text-sm text-miss">{error}</p>}

      <dialog ref={confirm} aria-labelledby="delete-title" className="m-auto rounded-2xl bg-surface p-6 text-ink shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)] backdrop:bg-black/30">
        <p id="delete-title" className="font-display text-2xl font-medium">Delete everything?</p>
        <p className="mt-1 text-sm text-muted">{ME && 'Your Google Calendar link goes too. Your school tools keep their files. '}This cannot be undone.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={() => confirm.current?.close()} className={button}>Cancel</button>
          <button onClick={remove} className="rounded-lg bg-miss px-4 py-2 text-sm font-medium text-surface">Delete</button>
        </div>
      </dialog>
    </div>
  )
}
