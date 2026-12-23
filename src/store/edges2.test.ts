import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { exportAll, key, load } from './index'

const base = { version: 1, plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text' }
const session = { id: 'a', title: 'Read', course: 'chem', day: 1, start: 960, dur: 30 }
const school = { who: {}, at: {}, from: {}, courses: [], work: [], history: [] }
const work = { id: 's1', title: 't', course: 'c', link: 'https://school.test/x', flags: ['late'] }
const event = { title: 'x', day: 0, start: 0, dur: 1 }
const question = (correct: string) => ({ topics: { t: { questions: [{ prompt: 'p', quote: 'q', correct, choices: [{ k: 'A', text: 'a', mistake: '' }] }] } } })

const data = new Map<string, string>()
beforeEach(() => {
  data.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())
const put = (change: object) => { const raw = JSON.stringify({ ...base, ...change }); data.set(key, raw); return raw }

test.each<[string, object]>([
  ['an event at the very end of a day', { events: [{ title: '', day: 9, start: 1439, dur: 1440 }] }],
  ['an event the student typed', { events: [{ ...event, own: true }] }],
  ['course choices', { picks: { a: 'skip', b: 'c12' } }],
  ['courses named like date fields', { picks: { at: 'skip', due: 'c1', last_review: 'skip' } }],
  ['a week date and topics for later', { weekStart: '2027-01-11', later: ['Chemistry 6.4'] }],
  ['mastery of 0 and of exactly 1', { mastery: { a: 0, b: 1 }, plan: [{ ...session, mastery: 1 }] }],
  ['a session with no time yet', { plan: [{ ...session, day: -1, start: -1 }] }],
  ['a session starting at 1439', { plan: [{ ...session, day: 6, start: 1439 }] }],
  ['what was read from school', { school }],
  ['school work with a web link', { school: { ...school, work: [work] } }],
])('opens: %s', (_, change) => {
  put(change)
  expect(load()).toMatchObject(change)
})

// Today's choice, and the known risk that an older tab drops a newer field.
test('opens: a field this version does not know, and drops it', () => {
  put({ future: 1 })
  expect(load()).not.toHaveProperty('future')
})

test.each<[string, object]>([
  ['event on day -1', { events: [{ ...event, day: -1 }] }],
  ['event starting at 1440', { events: [{ ...event, start: 1440 }] }],
  ['event of 0 minutes', { events: [{ ...event, dur: 0 }] }],
  ['event longer than a day', { events: [{ ...event, dur: 1441 }] }],
  ['event marked not own', { events: [{ ...event, own: false }] }],
  ['session starting at 1440', { plan: [{ ...session, start: 1440 }] }],
  ['session of 0 minutes', { plan: [{ ...session, dur: 0 }] }],
  ['session of 1.5 minutes', { plan: [{ ...session, dur: 1.5 }] }],
  ['session with no day but a time', { plan: [{ ...session, day: -1, start: 0 }] }],
  ['session on day 7', { plan: [{ ...session, day: 7 }] }],
  ['blocked day 7', { blocked: [7] }],
  ['blocked day -1', { blocked: [-1] }],
  ['blocked day 1.5', { blocked: [1.5] }],
  ['choice of a course that does not exist', { picks: { a: 'art' } }],
  ['grade for a course that does not exist', { grades: { art: 'A' } }],
  ['grade that is a number', { grades: { chem: 95 } }],
  ['week date in words', { weekStart: 'soon' }],
  ['later topic that is not text', { later: [1] }],
  ['mastery just over 1', { mastery: { a: 1.01 } }],
  ['school link without https', { school: { ...school, work: [{ ...work, link: 'http://school.test/x' }] } }],
  ['school read time that is text', { school: { ...school, at: { schoology: '1' } } }],
  ['school flag that is not text', { school: { ...school, work: [{ ...work, flags: [1] }] } }],
  ['school history with no grade', { school: { ...school, history: [{ course: 'x' }] } }],
  ['question whose answer is not a choice', question('B')],
])('refused, and left as it was: %s', (_, change) => {
  const raw = put(change)
  expect(() => load()).toThrow('Corrupt')
  expect(data.get(key)).toBe(raw)
})

test('with nothing saved the export is the word null, which the online save looks for', () => {
  expect(exportAll()).toBe('null')
})

test('exporting a damaged save throws and leaves it', () => {
  const raw = put({ blocked: [9] })
  expect(() => exportAll()).toThrow('Corrupt')
  expect(data.get(key)).toBe(raw)
})
