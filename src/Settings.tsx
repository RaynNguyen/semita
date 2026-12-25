import { type ReactNode, type RefObject, useId, useRef, useState } from 'react'
import { disconnectAll } from './links'
import { ME } from './data'
import { dialog } from './Account'
import { deleteAccount, signIn, signOut, useUser } from './auth'
import { flush } from './cloud'
import { ACCOUNT, SIGN_IN } from './mode'
import { reset, restore, update } from './state'
import { exportAll, rawSave } from './store'
import { setTheme, useTheme } from './theme'
import { card, quiet, title as heading, pageGrid, pageRows } from './ui'

const Row = ({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-6 py-5 phone:flex-col phone:items-start phone:gap-3 phone:py-4">
    <div><h2 className="font-medium">{title}</h2><p className="text-sm text-muted">{text}</p></div>
    {children}
  </div>
)

function Confirm({ ref, title, text, no = 'Cancel', yes, onYes }: { ref: RefObject<HTMLDialogElement | null>; title: string; text: ReactNode; no?: string; yes: string; onYes: () => void }) {
  const id = useId()
  return (
    <dialog ref={ref} aria-labelledby={id} className={dialog}>
      <p id={id} className="text-2xl font-semibold tracking-tight">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button onClick={() => ref.current?.close()} className={quiet}>{no}</button>
        <button onClick={onYes} className="rounded-full bg-miss px-4 py-2 text-sm font-medium text-surface">{yes}</button>
      </div>
    </dialog>
  )
}

function AccountRows({ onError }: { onError: (message: string) => void }) {
  const user = useUser()
  const unsaved = useRef<HTMLDialogElement>(null)
  const gone = useRef<HTMLDialogElement>(null)
  // signOut only throws when the last changes could not be saved.
  const out = (anyway = false) => { signOut(anyway).catch(() => unsaved.current?.showModal()) }
  const drop = () => { onError(''); deleteAccount().catch((e) => { gone.current?.close(); onError(e instanceof Error ? e.message : String(e)) }) }
  const privacy = <a href="#privacy" className="underline">Privacy</a>

  if (!ACCOUNT) return (
    <Row title="Account" text={<>Open your week on any device. {privacy}</>}>
      <button onClick={() => void signIn()} className={quiet}>Sign in with Google</button>
    </Row>
  )
  return <>
    <Row title="Account" text={<><span className="break-all">{user ? user.email : user === null ? 'Your login ran out. Your week is still here.' : 'Signed in'}</span> · {privacy}</>}>
      <div className="flex flex-wrap gap-2">
        {user === null && <button onClick={() => void signIn()} className={quiet}>Sign in again</button>}
        <button onClick={() => out()} className={quiet}>Sign out</button>
      </div>
    </Row>
    {user && (
      <Row title="Delete account" text="Removes your login and saved week for good">
        <button onClick={() => gone.current?.showModal()} className={`${quiet} text-miss`}>Delete account</button>
      </Row>
    )}
    <Confirm ref={unsaved} title="Your changes are not saved" text="Signing out now removes them from this device." no="Stay signed in" yes="Sign out anyway" onYes={() => out(true)} />
    <Confirm ref={gone} title="Delete your account?" text="Your login and saved week are removed, here and online. This cannot be undone." yes="Delete account" onYes={drop} />
  </>
}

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
      give(json, 'semita-data.json')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const give = (text: string, name: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    setTimeout(() => URL.revokeObjectURL(url))
  }
  const bring = async (file?: File) => {
    if (!file) return
    // The current save, in case this was the wrong file. One that cannot be opened is kept as it is.
    try { exportAll(); download() } catch { give(rawSave() ?? '', 'semita-damaged-data.json') }
    try {
      restore(await file.text())
      if (ACCOUNT) await flush().catch(() => {}) // if it cannot be sent now, it is sent after the reload
      location.reload()
    } catch (e) { setError(`${file.name} was not imported. ${e instanceof Error ? e.message : ''}`) }
  }
  const remove = async () => {
    // The links go first: if that fails, nothing is reported as deleted.
    try { if (ME) await disconnectAll() } catch (e) { confirm.current?.close(); return setError(`Nothing was deleted. ${e instanceof Error ? e.message : ''}`) }
    reset(); setTheme('device'); setError(''); setNote(exportAll() === 'null' ? 'Everything deleted.' : ''); confirm.current?.close()
    // The empty week is saved too, so a device that never read the online copy still sends it.
    if (ACCOUNT) { update({}); await flush().catch(() => setNote('Emptied here, but not online yet.')) }
  }

  return (
    <div className={`${pageGrid} px-8 pt-6 phone:px-4 phone:pt-4 phone:pb-6`}>
      <div className={pageRows}>
      <h1 className={heading}>Settings</h1>
      <div className={`${card} mt-6 divide-y divide-line px-6 phone:px-4`}>
        {SIGN_IN && <AccountRows onError={setError} />}
        <Row title="Appearance" text="Light, dark or the same as your device">
          <div role="group" aria-label="Appearance" className="flex gap-1 rounded-[10px] bg-surface-2 p-1">{([['device', 'Device'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([id, name]) => (
            <button key={id} aria-pressed={theme === id} onClick={() => setTheme(id)} className={`rounded-md px-3 py-1.5 text-sm ${theme === id ? 'bg-surface font-semibold text-ink shadow-sm outline outline-1 outline-edge' : 'font-medium text-muted hover:text-ink'}`}>{name}</button>))}</div>
        </Row>
        <Row title="Setup" text="Your courses, schoolwork and how you study">
          <button onClick={() => { location.hash = 'setup' }} className={quiet}>Redo setup</button>
        </Row>
        <Row title="Back up" text="Save everything to a file">
          <button onClick={download} className={quiet}>Export my data</button>
        </Row>
        <Row title="Restore" text="Replaces what is here, and saves a copy of it first">
          <label className={`${quiet} phone:flex phone:items-center cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>Import my data
            <input type="file" accept=".json" className="sr-only" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = '' }} />
          </label>
        </Row>
        <Row title="Start over" text={ACCOUNT ? 'Empties your week on all your devices. Your account stays.' : 'Removes all your data from this device'}>
          <button onClick={() => confirm.current?.showModal()} className={`${quiet} text-miss`}>Delete everything</button>
        </Row>
      </div>
      <p role="status" className="mt-4 text-sm text-muted">{note}</p>
      {error && <p role="alert" className="text-sm text-miss">{error}</p>}

      <Confirm ref={confirm} title="Delete everything?" yes="Delete" onYes={remove}
        text={<>{ME && 'Your Google Calendar link goes too. Your school tools keep their files. '}{ACCOUNT && 'Your week is emptied on all your devices. Your account stays. '}This cannot be undone.</>} />
      </div>
    </div>
  )
}
