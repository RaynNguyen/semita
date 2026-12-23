import { ask } from './extension'
import { useSyncExternalStore } from 'react'
import type { SupabaseClient, Session } from '@supabase/supabase-js'
import { flush } from './cloud'
import { ACCOUNT, setSignedIn } from './mode'
import { ME } from './me'

// CONTRACT, owned by db-login. Names and types are fixed.
export type User = { email: string }
/** The project's address is public: the site's security header names it. */
export const URL = 'https://neggevksaqqfakwhtrcd.supabase.co'
// The project's public key. Every visitor's browser holds it once the site is built, and the table's rules protect the data,
// but it is kept out of the repository: it comes from VITE_SUPABASE_KEY in .env.local, which git ignores.
const KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? ''

const owner = 'semita.owner' // whose week is on this device
const failed = 'Sign-in did not finish. Try again.'
const taken = 'Another student’s week is still on this computer. Sign out in Settings first.'

const listeners = new Set<() => void>()
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
let user: User | null | undefined = ACCOUNT ? undefined : null
let message: string | null = null
const emit = () => listeners.forEach((f) => f())
const fail = (text: string | null) => { message = text; emit() }
const become = (session: Session | null) => {
  const email = session?.user.email ?? ''
  if (session ? user?.email !== email : user !== null) { user = session ? { email } : null; emit() }
}
/** null: signed out. undefined: not known yet. */
export const useUser = (): User | null | undefined => useSyncExternalStore(subscribe, () => user)
/** A short reason the last sign-in did not work. */
export const useAuthError = () => useSyncExternalStore(subscribe, () => message)
export const clearAuthError = () => fail(null)

// What Google sent back. Taken out of the address at once, so a reload cannot use it twice.
const back = !ME && globalThis.location ? new URLSearchParams(location.search) : null
const code = back?.get('code')
if (code || back?.has('error')) {
  history.replaceState(null, '', location.pathname + (location.hash.startsWith('#error') ? '' : location.hash))
  if (!code) message = failed // never show the text from the address: anyone can write that link
}

/** Ends this device's session. The library drops it before asking the server, so a slow network is not waited for. */
const revoke = (db: Promise<SupabaseClient>) => Promise.race([
  db.then((d) => d.auth.signOut({ scope: 'local' })).catch(() => {}),
  new Promise((done) => setTimeout(done, 2000)),
])

async function enter(db: SupabaseClient, once: string) {
  try {
    const { data, error } = await db.auth.exchangeCodeForSession(once)
    if (error || !data.session) return fail(failed)
    const before = localStorage.getItem(owner)
    if (before && before !== data.session.user.id) {
      fail(taken)
      return void await revoke(Promise.resolve(db))
    }
    localStorage.setItem(owner, data.session.user.id)
    setSignedIn(true)
    location.reload()
  } catch { fail(failed) }
}

async function create() {
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(URL, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: false } })
  // Nobody gets the client before the returning sign-in is checked, or one student's week could be sent as another's.
  if (code) await enter(db, code)
  return db
}

let made: Promise<SupabaseClient> | undefined
/** The one Supabase client. Loaded only when needed, so Linh's demo never downloads or contacts it. */
export function client(): Promise<SupabaseClient> {
  return made ??= create().catch((e) => { made = undefined; throw e })
}

async function watch() {
  const db = await client()
  const { data, error } = await db.auth.getSession()
  // Offline with an old token is not signed out: the session is still on the device.
  if (data.session || error?.name !== 'AuthRetryableFetchError') become(data.session)
  db.auth.onAuthStateChange((event, session) => { if (event !== 'INITIAL_SESSION') become(session) })
}
if (code) void client().catch(() => fail(failed))
if (ACCOUNT) void watch().catch(() => {})
// Back after signing out: never show the old week from the browser's memory.
globalThis.addEventListener?.('pageshow', (e) => { if (e.persisted && ACCOUNT && !localStorage.getItem('semita.signedIn')) location.reload() })
// Signed in or out in another tab: start again, so this one cannot keep showing or saving the old week.
globalThis.addEventListener?.('storage', (e) => { if (e.key === 'semita.signedIn' && e.oldValue !== e.newValue) location.reload() })

export async function signIn(): Promise<void> {
  fail(null)
  try {
    const db = await client()
    // Google always asks which account, or the next student at this computer could land in the last one's.
    const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin, queryParams: { prompt: 'select_account' } } })
    if (error) fail(failed)
  } catch { fail(failed) }
}

/** Removes everything of this student's from the device and starts the page again. The demo and the colors stay. */
async function leave() {
  void ask('forget') // or the next student at this computer is offered this one's grades
  // The session goes first: while it lives, a pending save here or in another tab could still be sent.
  await revoke(client().then((db) => {
    // Fires once the session is dropped, before the server answers: closing the page then leaves nothing behind.
    db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') wipe(/^semita\./) })
    return db
  }))
  // No await from here on, so nothing can write the week back.
  wipe(/^(semita\.|sb-)/)
  location.reload()
}
function wipe(theirs: RegExp) {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)!
    if (theirs.test(k) && k !== 'semita.study' && k !== 'semita.theme') localStorage.removeItem(k)
  }
}

/** Saves first; if that fails it throws and stays signed in, unless `anyway`. Then removes this student's week from the device and reloads. */
export async function signOut(anyway = false): Promise<void> {
  if (!anyway) await flush()
  await leave()
}

export async function deleteAccount(): Promise<void> {
  const db = await client()
  const { data } = await db.auth.getSession()
  if (data.session?.user.id !== localStorage.getItem(owner)) throw new Error('Your sign-in ran out. Sign in again to delete your account.')
  const { error } = await db.rpc('delete_my_account')
  if (error) throw new Error('Your account was not deleted. Check your connection and try again.')
  await leave()
}
