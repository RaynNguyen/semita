import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { clearAuthError, signIn, useAuthError, useUser } from './auth'
import { choose, type SaveState, useSaveState } from './cloud'
import { ACCOUNT, SIGN_IN } from './mode'
import { Notice } from './Notice'
import { float, quiet } from './ui'

// The menu is on the page twice and the phone's copy is in a closed list, so one of them puts the dialogs on the page itself.
const menus = new Set<string>()
const listeners = new Set<() => void>()
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const emit = () => listeners.forEach((f) => f())
let later = 0 // the conflict the student closed without choosing
const putOff = (when: number) => { later = when; emit() }

const words = (s: SaveState) => (s.at === 'loading' ? 'Loading' : s.at === 'saving' ? 'Saving' : s.at === 'saved' ? 'Saved' : '')
/** The states that are not one quiet word. `signedOut` covers a login that is gone, whatever the save says. */
function warning(s: SaveState, signedOut: boolean) {
  const unsent = 'unsent' in s && s.unsent ? ' Not sent yet.' : ''
  if (signedOut) return { bad: true, happened: `Signed out.${unsent}`, means: 'Changes stay in this browser and do not reach your other devices.', now: 'Press Sign in again.', why: 'Sign-ins run out after a while, or were ended on another device. Sign in when Semita asks.' }
  if (s.at === 'offline') return { happened: `Offline.${unsent}`, means: unsent ? 'Your newest changes are in this browser, not yet in your account.' : 'Changes from your other devices do not arrive for now.', now: 'Keep going. Semita sends changes when you are online again.', why: 'The connection dropped. Check your wifi before you move to another device.' }
  if (s.at === 'error') return { bad: true, happened: 'Not saved online.', means: 'Your other devices do not have your newest changes.', now: 'Keep using this browser, and export a copy in Settings.', why: /^(Saving online failed|The online copy keeps)/.test(s.message) ? `${s.message} A steady connection usually prevents this.` : s.message }
  if (s.at === 'conflict') return { bad: true, happened: 'Two different weeks.', means: 'Nothing more is saved online until you pick one.', now: 'Press Choose a week.', why: 'Two devices changed the week before they could share it. Let one finish saving before you change the other.' }
  return null
}

export const dialog = `m-auto rounded-2xl p-6 text-ink backdrop:bg-black/40 ${float}`
const open = (d: HTMLDialogElement | null) => { if (d && !d.open) d.showModal() }
const narrow = `${dialog} w-[min(24rem,calc(100%-2rem))]`
const link = 'w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium text-accent hover:bg-surface-2 phone:px-3'

/** Sign in, or who is signed in and whether the week is saved. Shown in the menu. */
export function Account() {
  const user = useUser(), save = useSaveState(), message = useAuthError(), id = useId()
  const [error, setError] = useState('')
  useEffect(() => { menus.add(id); emit(); return () => { menus.delete(id); emit() } }, [id])
  const first = useSyncExternalStore(subscribe, () => menus.values().next().value === id)
  const putAway = useSyncExternalStore(subscribe, () => later)
  if (!SIGN_IN) return null
  const theirs = save.at === 'conflict' ? save.theirs : null
  const expired = user === null || save.at === 'signed-out'
  const warn = warning(save, user === null || save.at === 'signed-out')
  const signInAgain = expired && <button onClick={() => void signIn()} className={link}>Sign in again</button>
  const chooseWeek = theirs && <button onClick={() => putOff(0)} className={link}>Choose a week</button>
  const keep = (which: 'this device' | 'other device') => { setError(''); choose(which).catch((e) => setError(e instanceof Error ? e.message : String(e))) }

  return (
    <div>
      {!ACCOUNT ? <button onClick={() => void signIn()} className={`${quiet} w-full text-accent hover:bg-surface-2`}>Sign in with Google</button> : <>
        {user && <p className="truncate px-2.5 text-sm phone:px-3" title={user.email}>{user.email}</p>}
        <p role="status" className="px-2.5 text-xs text-muted empty:hidden phone:px-3">{warn ? '' : words(save)}</p>
        {warn && <div className="px-2.5 phone:px-3"><Notice {...warn}>{(signInAgain || chooseWeek) && <>{signInAgain}{chooseWeek}</>}</Notice></div>}
      </>}
      {first && createPortal(<>
        {message && (
          <dialog ref={open} onClose={clearAuthError} aria-labelledby={`${id}m`} className={narrow}>
            <p id={`${id}m`}>{message}</p>
            <form method="dialog" className="mt-6 flex justify-end"><button className={quiet}>OK</button></form>
          </dialog>
        )}
        {theirs && putAway !== theirs.getTime() && (
          <dialog ref={open} onClose={() => putOff(theirs.getTime())} aria-labelledby={`${id}c`} className={narrow}>
            <p id={`${id}c`} className="text-2xl font-semibold tracking-tight">Which week do you want to keep?</p>
            <p className="mt-1 text-sm text-muted">Another device saved a different week on {theirs.toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. The one you don’t keep is downloaded as a file first.</p>
            {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button onClick={() => keep('this device')} className={quiet}>Keep this device’s</button>
              <button onClick={() => keep('other device')} className={quiet}>Keep the other one</button>
            </div>
          </dialog>
        )}
      </>, document.body)}
    </div>
  )
}
