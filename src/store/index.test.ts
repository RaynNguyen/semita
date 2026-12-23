import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { deadlines, demoWeek } from '../data'
import { nextReview } from '../engine/learning'
import { deleteAll, exportAll, load, save } from './index'

const at = new Date('2027-01-11T16:00:00Z')
const answer = { correct: true, sure: true, skill: 'SE', at }
const snapshot = {
  plan: demoWeek, answers: [answer], cards: { SE: nextReview(answer, at) },
  history: [{ day: 0, start: 960, done: true }],
  topics: { 'Chemistry 6.4': { known: false, notes: 'q = mcΔT', card: nextReview(answer, at), questions: [{ prompt: 'p', quote: 'q', correct: 'A' as const, choices: [{ k: 'A' as const, text: 'a', mistake: '' }], right: true, at }] } },
  markers: { Chemistry: '5.8' },
  blocked: [0], deadlines, mastery: { SE: 0.41 }, testDay: 7, ready: true, startPlan: false, explain: 'diagram' as const,
}
const data = new Map<string, string>()
beforeEach(() => {
  data.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

test('version 1 restores plan, answers, FSRS dates and history and exports JSON', () => {
  expect(load()).toBeNull()
  save(snapshot)
  const restored = load()
  expect(restored).toEqual(snapshot)
  expect(restored?.cards.SE.due).toEqual(new Date('2027-01-14T16:00:00Z'))
  expect(restored?.cards.SE.last_review).toEqual(at)
  expect(restored?.answers[0].at).toBeInstanceOf(Date)
  expect(JSON.parse(exportAll())).toEqual({ version: 1, ...JSON.parse(JSON.stringify(snapshot)) })
})

test('corrupt or unsupported snapshots survive both load and attempted save', () => {
  save(snapshot)
  const [key] = data.keys()
  const json = exportAll()
  for (const raw of ['{', '{}', json.replace('"version":1', '"version":2'),
    json.replace('2027-01-14T16:00:00.000Z', 'bad date'), json.replace('"dur":40', '"dur":-1'),
    json.replace('"done":true', '"done":12'), json.replace('"right":true', '"right":1'), json.replace('"5.8"', '5.8'), json.replace('"known":false', '"known":0'), json.replace('"sure":true', '"sure":null')]) {
    data.set(key, raw)
    expect(() => load()).toThrow(/Semita/)
    expect(() => save(snapshot)).toThrow(/Semita/)
    expect(data.get(key)).toBe(raw)
  }
})

test('invalid replacements preserve the last good save and deletion is scoped', () => {
  save(snapshot)
  const raw = exportAll()
  expect(() => save({ ...snapshot, answers: [{ ...answer, at: new Date(NaN) }] })).toThrow(/Semita/)
  expect(exportAll()).toBe(raw)
  data.set('other', 'keep')
  deleteAll()
  expect(load()).toBeNull()
  expect(data).toEqual(new Map([['other', 'keep']]))
})

test('a damaged course, card or answer cannot replace a valid snapshot', () => {
  save(snapshot)
  const raw = exportAll()
  for (const change of [
    { plan: [{ ...snapshot.plan[0], course: ['stats'] }] },
    { cards: { SE: { ...snapshot.cards.SE, stability: -1 } } },
    { answers: [{ ...answer, skill: 42 }] },
    { blocked: [9] }, { mastery: { SE: 2 } }, { deadlines: [{ day: 3, title: 'Lab', course: 'art' }] }, { testDay: 'Fri' }, { ready: 1 },
    { courses: [{ id: 'art', name: 'Art' }] }, { courses: [{ id: 'c1', name: ' ' }] }, { courses: [{ id: 'c1', name: 'Art' }, { id: 'c1', name: 'PE' }] },
  ]) {
    const invalid = JSON.parse(JSON.stringify({ ...snapshot, ...change }))
    expect(() => save(invalid)).toThrow(/Semita/)
    expect(exportAll()).toBe(raw)
  }
})

test('a save from before the help choices still opens, and a broken choice is refused', () => {
  save(snapshot)
  const raw = JSON.parse(localStorage.getItem('semita.study')!)
  delete raw.startPlan; delete raw.explain
  localStorage.setItem('semita.study', JSON.stringify(raw))
  expect(load()).toMatchObject({ startPlan: false, explain: 'diagram' })
  localStorage.setItem('semita.study', JSON.stringify({ ...raw, explain: 'song' }))
  expect(() => load()).toThrow('Corrupt')
})

test('typed-in courses and their sessions are kept', () => {
  save({ ...snapshot, courses: [{ id: 'c1', name: 'AP Biology' }], plan: [{ ...snapshot.plan[0], course: 'c1' }] })
  expect(load()).toMatchObject({ courses: [{ id: 'c1', name: 'AP Biology' }], plan: [{ course: 'c1' }] })
})

test('a backup with a school link that is not a web page is refused', () => {
  const school = (link: string) => ({ ...snapshot, school: { who: {}, at: {}, from: {}, courses: [], work: [{ id: 's1', title: 'Lab', course: 'AP Chemistry', link }], history: [] } })
  save(school('https://school.test/1'))
  expect(() => save(school('javascript:alert(1)'))).toThrow('Corrupt')
  expect(load()!.school!.work[0].link).toBe('https://school.test/1')
})
