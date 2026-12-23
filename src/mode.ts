import { ME } from './me'

// Read once, when the page loads: the dates and the first week depend on it before any login check can finish.
// auth.ts sets it after sign-in and clears it on sign-out, then reloads the page.
const flag = 'semita.signedIn'
const stored = () => { try { return globalThis.localStorage?.getItem(flag) === '1' } catch { return false } }
/** A signed-in student on the website, with real dates and their own empty week. Never true in the private copy. */
export const ACCOUNT = !ME && stored()
/** Real dates: the private copy or a signed-in student. False only for Linh's demo. */
export const REAL = !!ME || ACCOUNT
export const setSignedIn = (on: boolean) => { if (on) localStorage.setItem(flag, '1'); else localStorage.removeItem(flag) }
/** Every student on the website can sign in. The private copy has no accounts, and neither has a copy built without the database key. */
export const SIGN_IN = !ME && !!import.meta.env.VITE_SUPABASE_KEY
