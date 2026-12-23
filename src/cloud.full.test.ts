import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Net } from './cloud'

// The real store, week and browser device. Only the server and the browser's storage are stand-ins.
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
let full = false
let row: { rev: number; data: unknown } | null
let inserted: unknown[]
const net: Net = {
  user: async () => 'a',
  read: async () => row && { ...structuredClone(row), at: new Date(0) },
  insert: async (_, data) => { inserted.push(data); row = { rev: 1, data }; return 1 },
  update: async (_, data, from) => { if (row?.rev !== from) return null; row = { rev: from + 1, data }; return from + 1 },
}
beforeEach(() => {
  box.clear(); full = false; row = null; inserted = []
  vi.resetModules(); vi.useFakeTimers()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full && k === 'semita.account') throw new Error('QuotaExceededError'); box.set(k, v) },
    removeItem: (k: string) => { box.delete(k) },
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

async function page() {
  const cloud = await import('./cloud'), state = await import('./state')
  return { ...state, tab: cloud.createCloud(net, cloud.browser) }
}

test('a new account whose browser cannot store the week sends no empty week, and says why', async () => {
  full = true
  const { tab } = await page()
  await tab.start(() => {})
  expect(inserted).toEqual([])
  expect(tab.getState()).toMatchObject({ at: 'error' })
})

test('a change the browser could not store is sent with the next one', async () => {
  const { tab, update, getState } = await page()
  await tab.start(() => {})
  full = true
  update({ later: ['Chemistry 6.4'] })
  await tab.sync()
  expect(row!.rev).toBe(1)
  expect(getState().later).toEqual(['Chemistry 6.4'])
  full = false
  update({ blocked: [1] })
  await tab.sync()
  expect(row!.data).toMatchObject({ later: ['Chemistry 6.4'], blocked: [1] })
})
