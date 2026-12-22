import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { clearAuthError, signIn, useAuthError, useUser } from './auth'
import { choose, type SaveState, useSaveState } from './cloud'
import { ACCOUNT, SIGN_IN } from './mode'

// The menu is on the page twice and the phone's copy is in a closed list, so one of them puts the dialogs on the page itself.
const menus = new Set<string>()
const listeners = new Set<() => void>()
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const emit = () => listeners.forEach((f) => f())
let later = 0 // the conflict the student closed without choosing
const putOff = (when: number) => { later = when; emit() }

const words = (s: SaveState) =>
  s.at === 'loading' ? 'Loading' : s.at === 'saving' ? 'Saving' : s.at === 'saved' ? 'Saved'
    : s.at === 'offline' ? (s.unsent ? 'Offline. Not sent yet' : 'Offline')
    : s.at === 'signed-out' ? (s.unsent ? 'Signed out. Not sent yet' : 'Signed out')
    : s.at === 'error' ? s.message : 'Two different weeks'

export const dialog = 'm-auto rounded-2xl bg-surface p-6 text-ink shadow-[0_2px_6px_rgb(30_25_20/.08),0_16px_40px_-8px_rgb(30_25_20/.18)] backdrop:bg-black/30'
export const button = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium'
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
  const keep = (which: 'this device' | 'other device') => { setError(''); choose(which).catch((e) => setError(e instanceof Error ? e.message : String(e))) }

  return (
    <div>
      {!ACCOUNT ? <button onClick={() => void signIn()} className={`${button} w-full text-accent hover:bg-surface-2`}>Sign in with Google</button> : <>
        {user && <p className="truncate px-2.5 text-sm phone:px-3" title={user.email}>{user.email}</p>}
        <p role="status" className="px-2.5 text-xs text-muted phone:px-3">{user === null && save.at !== 'signed-out' ? 'Signed out' : words(save)}</p>
        {expired && <button onClick={() => void signIn()} className={link}>Sign in again</button>}
        {theirs && <button onClick={() => putOff(0)} className={link}>Choose a week</button>}
      </>}
      {first && createPortal(<>
        {message && (
          <dialog ref={open} onClose={clearAuthError} aria-labelledby={`${id}m`} className={narrow}>
            <p id={`${id}m`}>{message}</p>
            <form method="dialog" className="mt-6 flex justify-end"><button className={button}>OK</button></form>
          </dialog>
        )}
        {theirs && putAway !== theirs.getTime() && (
          <dialog ref={open} onClose={() => putOff(theirs.getTime())} aria-labelledby={`${id}c`} className={narrow}>
            <p id={`${id}c`} className="font-display text-2xl font-medium">Which week do you want to keep?</p>
            <p className="mt-1 text-sm text-muted">Another device saved a different week on {theirs.toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. The one you don’t keep is downloaded as a file first.</p>
            {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button onClick={() => keep('this device')} className={button}>Keep this device’s</button>
              <button onClick={() => keep('other device')} className={button}>Keep the other one</button>
            </div>
          </dialog>
        )}
      </>, document.body)}
    </div>
  )
}
