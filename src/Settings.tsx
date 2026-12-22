import { type ReactNode, useRef, useState } from 'react'
import { disconnectAll } from './links'
import { ME } from './data'
import { reset, restore } from './state'
import { exportAll } from './store'
import { setTheme, useTheme } from './theme'

const button = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium'

const Row = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-6 py-5 phone:flex-col phone:items-start phone:gap-3 phone:py-4">
    <div><h2 className="font-medium">{title}</h2><p className="text-sm text-muted">{text}</p></div>
    {children}
  </div>
)

export function Settings() {
  const confirm = useRef<HTMLDialogElement>(null)
  const theme = useTheme()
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
    try { restore(await file.text()); location.reload() } catch (e) { setError(`${file.name} was not imported. ${e instanceof Error ? e.message : ''}`) }
  }
  const remove = async () => {
    // The links go first: if that fails, nothing is reported as deleted.
    try { if (ME) await disconnectAll() } catch (e) { confirm.current?.close(); return setError(`Nothing was deleted. ${e instanceof Error ? e.message : ''}`) }
    reset(); setTheme('device'); setError(''); setNote(exportAll() === 'null' ? 'Everything deleted.' : ''); confirm.current?.close()
  }

  return (
    <div className="mx-auto max-w-[820px] px-8 pt-6 phone:px-4 phone:pt-4 phone:pb-6">
      <h1 className="font-display text-[30px] font-medium">Settings</h1>
      <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface px-6 phone:px-4">
        <Row title="Appearance" text="Light, dark or the same as your device">
          <div role="group" aria-label="Appearance" className="flex gap-1 rounded-lg bg-surface-2 p-1">{([['device', 'Device'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([id, name]) => (
            <button key={id} aria-pressed={theme === id} onClick={() => setTheme(id)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${theme === id ? 'bg-surface text-ink' : 'text-muted hover:text-ink'}`}>{name}</button>))}</div>
        </Row>
        <Row title="Setup" text="Your courses, schoolwork and how you study">
          <button onClick={() => { location.hash = 'setup' }} className={button}>Redo setup</button>
        </Row>
        <Row title="Back up" text="Save everything to a file">
          <button onClick={download} className={button}>Export my data</button>
        </Row>
        <Row title="Restore" text="Replaces what is here, and saves a copy of it first">
          <label className={`${button} phone:flex phone:min-h-11 phone:items-center cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>Import my data
            <input type="file" accept=".json" className="sr-only" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = '' }} />
          </label>
        </Row>
        <Row title="Start over" text="Removes all your data from this device">
          <button onClick={() => confirm.current?.showModal()} className={`${button} text-miss`}>Delete everything</button>
        </Row>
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
