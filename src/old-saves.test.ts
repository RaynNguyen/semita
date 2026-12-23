import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import saves from './old-saves.fixture.json'

// One made-up save in the shape each version of Semita wrote. Only ever add to the file: a student may still have any of these.
type Old = { name: string; commit: string; refused?: boolean; save: Record<string, unknown> }
const box = new Map<string, string>()
const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>
beforeEach(() => {
  box.clear(); vi.resetModules(); vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) })
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('./mode') })

describe.each([['demo', false, 'semita.study'], ['account', true, 'semita.account']])('in the %s', (_, ACCOUNT, key) => {
  test.each(saves as Old[])('a save like $name ($commit)', async ({ name, refused, save: old }) => {
    vi.doMock('./mode', () => ({ ME: null, ACCOUNT, REAL: ACCOUNT, SIGN_IN: true }))
    const raw = JSON.stringify(old)
    box.set(key, raw)
    const store = await import('./store')
    if (refused) {
      expect(() => store.load()).toThrow('Corrupt Semita save')
      expect(box.get(key)).toBe(raw)
      return
    }
    const { version: _v, zz: _z, ...typed } = old
    const first = store.load()!
    expect(plain(first)).toEqual({ startPlan: false, explain: 'diagram', ...typed })
    expect(first.cards['Standard error'].due).toBeInstanceOf(Date)
    expect((await import('./progress')).isDone(first, first.plan[0]), 'finished work is still finished').toBe(true)

    store.save(first)
    expect(store.load()).toEqual(first)
    // A field from a newer Semita is dropped by the first save: written down as what happens, not as wanted.
    if (name === 'from-the-future') expect([raw.includes('"zz"'), box.get(key)!.includes('"zz"')]).toEqual([true, false])

    const file = store.exportAll()
    box.clear()
    ;(await import('./state')).restore(file)
    const { courses, weekStart, ...back } = plain(store.load()), { courses: had, weekStart: week, ...same } = plain(first)
    expect(back).toEqual(same)
    if (had) expect(courses).toEqual(had)
    if (week) expect(weekStart).toBe(week)
    expect([...box.keys()]).toEqual([key])
  })
})
