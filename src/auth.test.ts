import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  exchangeCodeForSession: vi.fn(), getSession: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}
const rpc = vi.fn()
const createClient = vi.fn(() => ({ auth, rpc }))
const flush = vi.fn()
vi.mock('@supabase/supabase-js', () => ({ createClient }))
vi.mock('./cloud', () => ({ flush }))
vi.mock('./me', () => ({ ME: null }))

let store: Map<string, string>
const reload = vi.fn()
const replaceState = vi.fn()
let listening: ((event: string) => void)[] = []
/** What the library does first on sign-out: drop the session and say so. */
const dropped = () => listening.forEach((f) => f('SIGNED_OUT'))
const session = (id: string) => ({ data: { session: { user: { id, email: `${id}@example.com` } } }, error: null })

/** Loads auth.ts as a page at this address would. */
async function page(search = '', hash = '') {
  vi.resetModules()
  vi.stubGlobal('location', { search, hash, pathname: '/', origin: 'https://site.test', reload })
  const mod = await import('./auth')
  await new Promise((r) => setTimeout(r, 20))
  return mod
}

beforeEach(() => {
  vi.clearAllMocks()
  store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) },
    key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size },
  })
  vi.stubGlobal('history', { replaceState })
  auth.exchangeCodeForSession.mockResolvedValue(session('a'))
  auth.getSession.mockResolvedValue(session('a'))
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  listening = []
  auth.onAuthStateChange.mockImplementation((f) => { listening.push(f) })
  auth.signOut.mockImplementation(async () => { dropped(); return { error: null } })
  rpc.mockResolvedValue({ error: null })
  flush.mockResolvedValue(undefined)
})

describe('sign in', () => {
  it('does not load Supabase for the demo', async () => {
    await page()
    expect(createClient).not.toHaveBeenCalled()
  })
  it('exchanges the code once, cleans the address, sets the flag and reloads', async () => {
    const { client } = await page('?code=abc', '#plan')
    await client()
    expect(auth.exchangeCodeForSession.mock.calls).toEqual([['abc']])
    expect(replaceState).toHaveBeenCalledWith(null, '', '/#plan')
    expect(store.get('semita.signedIn')).toBe('1')
    expect(store.get('semita.owner')).toBe('a')
    expect(reload).toHaveBeenCalledOnce()
    expect(createClient).toHaveBeenCalledOnce()
  })
  it('gives nobody the client before the returning sign-in is checked', async () => {
    let answer = (_: unknown) => {}
    auth.exchangeCodeForSession.mockReturnValue(new Promise((r) => { answer = r }))
    const { client } = await page('?code=abc')
    let got = false
    const waiting = client().then(() => { got = true })
    await new Promise((r) => setTimeout(r, 20))
    expect(got).toBe(false)
    answer(session('a'))
    await waiting
    expect(got).toBe(true)
  })
  it('leaves the demo alone when the exchange fails', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: new Error('no verifier') })
    await page('?code=stray')
    expect(store.size).toBe(0)
    expect(reload).not.toHaveBeenCalled()
  })
  it('leaves the demo alone on a refused login, and drops the error from the address', async () => {
    await page('?error=access_denied&error_description=x', '#error=access_denied')
    expect(replaceState).toHaveBeenCalledWith(null, '', '/')
    expect(createClient).not.toHaveBeenCalled()
    expect(store.size).toBe(0)
  })
  it('refuses another student while a week is still on the device', async () => {
    store.set('semita.owner', 'a').set('semita.account', 'week of a').set('semita.signedIn', '1')
    auth.exchangeCodeForSession.mockResolvedValue(session('b'))
    await page('?code=abc')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(store.get('semita.owner')).toBe('a')
    expect(store.get('semita.account')).toBe('week of a')
    expect(reload).not.toHaveBeenCalled()
  })
  it('asks Google with PKCE and returns to this site', async () => {
    const { signIn } = await page()
    await signIn()
    expect(createClient).toHaveBeenCalledWith(expect.any(String), expect.any(String), { auth: { flowType: 'pkce', detectSessionInUrl: false } })
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'https://site.test', queryParams: { prompt: 'select_account' } } })
  })
  it('does not throw when Google cannot be reached', async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: new Error('down') })
    const { signIn } = await page()
    await expect(signIn()).resolves.toBeUndefined()
  })
  it('keeps the week when the flag is set and there is no session', async () => {
    store.set('semita.signedIn', '1').set('semita.account', 'week')
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await page()
    expect(store.get('semita.account')).toBe('week')
    expect(store.get('semita.signedIn')).toBe('1')
  })
})

const theirs = () => {
  for (const k of ['semita.signedIn', 'semita.owner', 'semita.account', 'semita.sync', 'sb-x-auth-token', 'sb-x-auth-token-code-verifier']) store.set(k, '1')
  store.set('semita.study', 'demo').set('semita.theme', 'dark')
}

describe('leaving', () => {
  it('stays signed in and keeps everything when the last changes cannot be saved', async () => {
    const { signOut } = await page()
    theirs()
    flush.mockRejectedValue(new Error('offline'))
    await expect(signOut()).rejects.toThrow('offline')
    expect(store.has('semita.account')).toBe(true)
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })
  it.each([false, true])('leaves nothing of theirs behind (anyway: %s)', async (anyway) => {
    const { signOut } = await page()
    theirs()
    if (anyway) flush.mockRejectedValue(new Error('offline'))
    await signOut(anyway)
    expect([...store.keys()].sort()).toEqual(['semita.study', 'semita.theme'])
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(reload).toHaveBeenCalledOnce()
  })
  it('cleans the device even when the server cannot be reached', async () => {
    const { signOut } = await page()
    theirs()
    auth.signOut.mockRejectedValue(new Error('offline'))
    await signOut(true)
    expect([...store.keys()].sort()).toEqual(['semita.study', 'semita.theme'])
  })
  it('clears the week at once when the server never answers, then reloads', async () => {
    const { signOut } = await page()
    theirs()
    let atSignOut: boolean | undefined
    auth.signOut.mockImplementation(() => { atSignOut = store.has('semita.account'); dropped(); return new Promise(() => {}) })
    const done = signOut(true)
    await new Promise((r) => setTimeout(r, 50))
    expect(store.has('semita.account')).toBe(false)
    expect(store.has('semita.signedIn')).toBe(false)
    await done
    expect(atSignOut).toBe(true) // the session is dropped before the week is removed
    expect([...store.keys()].sort()).toEqual(['semita.study', 'semita.theme'])
    expect(reload).toHaveBeenCalledOnce()
  })
  it('deletes the account, then cleans the device', async () => {
    const { deleteAccount } = await page()
    theirs(); auth.getSession.mockResolvedValue(session('1'))
    await deleteAccount()
    expect(rpc).toHaveBeenCalledWith('delete_my_account')
    expect([...store.keys()].sort()).toEqual(['semita.study', 'semita.theme'])
  })
  it('never deletes the account of someone whose week is not here', async () => {
    const { deleteAccount } = await page()
    theirs(); auth.getSession.mockResolvedValue(session('2'))
    await expect(deleteAccount()).rejects.toThrow('ran out')
    expect(rpc).not.toHaveBeenCalled()
  })
  it('removes nothing when the account was not deleted', async () => {
    const { deleteAccount } = await page()
    theirs(); auth.getSession.mockResolvedValue(session('1'))
    rpc.mockResolvedValue({ error: new Error('no') })
    await expect(deleteAccount()).rejects.toThrow('not deleted')
    expect(store.has('semita.account')).toBe(true)
    expect(reload).not.toHaveBeenCalled()
  })
})
