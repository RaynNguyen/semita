import { beforeEach, expect, test, vi } from 'vitest'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { isoOf, TODAY } = await import('./data')
const { getState, reset, update } = await import('./state')
const { merge, readMessage, unplaced } = await import('./school')

// Found by trying invented school setups. e2e/odd-school.mjs has the two that need a real page.
beforeEach(() => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true }) })
const site = (at: number, course: string, work: object[]) => ({ site: 'https://school.test', who: 'aa', at, state: 'ok', courses: [{ name: course, grade: 'A' }], work })

test('work the teacher renames is listed once, also before PowerSchool is opened again', () => {
  const lab = (id: string, title: string) => [{ id, title, course: 'AP Chemistry', due: isoOf(TODAY + 3) }]
  update(merge(getState(), readMessage({ version: 1, schoology: site(1, 'AP Chemistry', lab('s1', 'Lab report')), powerschool: site(1, 'AP Chemistry', lab('p1', 'Lab report')) })!))
  update(merge(getState(), readMessage({ version: 1, schoology: site(2, 'AP Chemistry', lab('s1', 'Lab report: buffers')) })!))
  expect(getState().deadlines.map((d) => d.title)).toEqual(['Lab report: buffers'])
})

test('with "Art" and "Art History" typed in, the school’s "Art History: P2" finds its course', () => {
  update({ courses: [{ id: 'c1', name: 'Art' }, { id: 'c2', name: 'Art History' }] })
  const read = readMessage({ version: 1, schoology: site(1, 'Art History: P2', []) })!
  expect(unplaced(getState(), read)).toEqual([])
})
