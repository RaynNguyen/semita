import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
// useSchool() is a hook. Outside a browser, its value is read directly.
vi.mock('react', async (load) => ({ ...await load<typeof import('react')>(), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }))
const { isoOf, TODAY } = await import('./data')
const { getState, reset, update } = await import('./state')
const { accept, adopt, check, merge, readMessage } = await import('./school')
const { SchoolSync, stillMine } = await import('./SchoolPage')

const soon = isoOf(TODAY + 2), MINE = Date.UTC(2026, 0, 5, 12), LATER = Date.UTC(2026, 1, 20, 12)
const message = (more: object = {}) => ({ version: 1, powerschool: {
  site: 'https://school.example', who: 'aa11', name: 'Linh', at: MINE, state: 'ok', missed: [],
  courses: [{ name: 'AP Chemistry' }], work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon }], history: [{ course: 'Geometry', grade: 'A-' }], ...more,
} })
const other = (more: object = {}) => message({ who: 'cc33', name: 'Someone Else', at: LATER, courses: [{ name: 'Pottery', grade: 'A' }], work: [{ id: 'p7', title: 'Theirs', course: 'AP Chemistry', due: soon }], history: [], missed: ['Pottery'], ...more })
const hear = async (m: unknown) => {
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_: string, __: object, reply: (a: unknown) => void) => reply(m) } })
  await check()
  vi.stubGlobal('chrome', undefined)
}
const page = () => renderToStaticMarkup(createElement(SchoolSync))
const saved = () => update(merge(getState(), readMessage(message())!))
beforeEach(() => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true }) })

test('another sign-in that was read just now is named, with both answers', async () => {
  saved()
  await hear(other())
  expect(page()).toContain('PowerSchool on this computer is signed in as Someone Else. Your week came from a different sign-in.')
  expect(page()).toContain('>This is me</button>')
  expect(page()).toContain('>Not me</button>')
  await hear(other({ name: '' }))
  expect(page()).toContain('is signed in as someone else.')
})
test.each(['signedOut', 'error'])('a %s page with another sign-in: no warning, and still nothing of theirs', async (state) => {
  saved()
  const before = getState()
  await hear(other({ state }))
  accept({})
  expect(getState()).toBe(before)
  expect(page()).not.toContain('Your week came from a different sign-in')
  expect(page()).not.toContain('This is me')
  expect(page()).not.toContain('Pottery')
})
test('"Last read" is the time of the read that was saved', async () => {
  saved()
  await hear(other())
  expect(page()).toContain('Last read Jan 5')
  expect(page()).not.toContain('Feb 20')
})
test('a first read that waits for an answer has no "Last read"', async () => {
  await hear(message())
  expect(page()).toContain('Not added yet.')
  expect(page()).not.toContain('Last read')
})
test('"This is me" takes the read as the student’s own, and nothing before it', async () => {
  saved()
  await hear(other())
  expect(getState().school!.who.powerschool).toBe('aa11')
  expect(getState().deadlines.map((d) => d.title)).toEqual(['Lab report'])
  adopt('powerschool')
  expect(getState().school!.who.powerschool).toBe('cc33')
  expect(getState().school!.at.powerschool).toBe(LATER)
  expect(getState().deadlines.map((d) => d.title)).toContain('Theirs')
  expect(getState().school!.history).toHaveLength(1)
  expect(box.get('semita.account')).not.toContain('Someone Else')
})
test('"This is me" does nothing for a page that has signed out', async () => {
  saved()
  await hear(other({ state: 'signedOut' }))
  const before = getState()
  adopt('powerschool')
  expect(getState()).toBe(before)
})
test('a PowerSchool read without a history keeps the saved one, and one with a history replaces it', () => {
  saved()
  update(merge(getState(), readMessage(message({ at: LATER, history: [] }))!))
  expect(getState().school!.history.map((h) => h.course)).toEqual(['Geometry'])
  update(merge(getState(), readMessage(message({ at: LATER, history: [{ course: 'Biology', grade: 'B' }] }))!))
  expect(getState().school!.history.map((h) => h.course)).toEqual(['Biology'])
})
test.each([['signedOut', 'You are signed out of PowerSchool.'], ['error', 'PowerSchool could not be read this time.']])('a %s page says what stays and what to do', async (state, happened) => {
  saved()
  await hear(message({ state }))
  expect(page()).toContain(happened)
  expect(page()).toContain('What you saved stays.')
  expect(page()).toContain('Why this happens')
  expect(page()).toContain('Last read Jan 5')
  expect(page()).not.toContain('role="alert"')
})
test('"This is me" is confirmed only while that sign-in is the one in use and signed in', async () => {
  saved()
  await hear(other())
  adopt('powerschool')
  const read = readMessage(other())!
  expect(stillMine(getState(), read, 'powerschool', 'cc33')).toBe(true)
  expect(stillMine(getState(), readMessage(other({ state: 'signedOut' }))!, 'powerschool', 'cc33')).toBe(false)
  update({ school: undefined })
  expect(stillMine(getState(), read, 'powerschool', 'cc33')).toBe(false)
})
