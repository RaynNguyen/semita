import { expect, test, vi } from 'vitest'
import { courseId, dayOf } from './data'

test('changes survive a reload, and a corrupt save is reported and never overwritten', async () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k),
  })
  const first = await import('./state')
  first.update({ blocked: [0, 1] })
  const { load } = await import('./store')
  expect(load()?.blocked).toEqual([0, 1])
  const [key] = data.keys()
  data.set(key, '{')
  first.update({ blocked: [] })
  expect(data.get(key)).toBe('{')
  vi.unstubAllGlobals()
})

test('dates and course names map to the demo week', () => {
  expect([dayOf('2027-01-11'), dayOf('2027-01-15'), dayOf('2027-01-18')]).toEqual([0, 4, 7])
  expect([courseId('Chemistry'), courseId('Literature, AP'), courseId('Art'), courseId('Statistics for Chemistry')]).toEqual(['chem', 'lit', null, null])
})

test('a student’s backup opened in the demo keeps its dates: the demo’s clock is not real', async () => {
  const data = new Map<string, string>()
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
  const { getState, roll, update } = await import('./state')
  update({ weekStart: '2026-12-21', deadlines: [{ day: 4, title: 'Lab', course: 'chem' }] })
  roll()
  expect([getState().weekStart, getState().deadlines[0].day]).toEqual(['2026-12-21', 4])
  vi.unstubAllGlobals()
})
