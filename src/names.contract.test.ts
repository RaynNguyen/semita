import { afterEach, expect, test, vi } from 'vitest'

// Modules that never import each other share these names.
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./cloud.fake.ts', '!./random.steps.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const names = [...new Set(Object.values(sources).flatMap((s) => [...s.matchAll(/['"`](semita\.[\w.]+)['"`]/g)].map((m) => m[1])))].sort()

vi.mock('./me', () => ({ ME: null }))
vi.mock('./cloud', () => ({ flush: async () => {} }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { onAuthStateChange: () => {}, signOut: async () => ({}), getSession: async () => ({ data: { session: null }, error: null }) } }) }))
afterEach(() => vi.unstubAllGlobals())

const box = new Map<string, string>()
const stub = () => vi.stubGlobal('localStorage', {
  getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) },
  key: (i: number) => [...box.keys()][i] ?? null, get length() { return box.size },
})

test('signing out removes every name the app stores, except the demo and the colors', async () => {
  expect(names).toEqual(['semita.account', 'semita.owner', 'semita.signedIn', 'semita.study', 'semita.sync', 'semita.theme'])
  stub()
  vi.stubGlobal('location', { search: '', hash: '', pathname: '/', origin: 'https://site.test', reload: () => {} })
  const { signOut } = await import('./auth')
  for (const k of names) box.set(k, '1')
  await signOut(true)
  expect([...box.keys()].sort()).toEqual(['semita.study', 'semita.theme'])
})

test('school work called "due" or "at" does not make a save unreadable', async () => {
  box.clear(); stub()
  const { load, save } = await import('./store')
  const week = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text' as const, picks: { due: 'skip' as const, at: 'chem' as const, last_review: 'lit' as const } }
  save(week)
  expect(load()!.picks).toEqual(week.picks)
})
