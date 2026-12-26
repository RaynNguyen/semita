import { expect, test, vi } from 'vitest'
import aiIndex from './aiIndex.json'
import bankIndex from './bankIndex.json'
import { deadlines, demoWeek } from './data'
import { drillTopics } from './drills'
import { bankTopics, creditOf, hasQuestions, loadBank, placeOf } from './questions'
import { load, save, type Snapshot } from './store'
import { addToTopic, askable, newNumbers, topicOfSkill, type Asked } from './topics'

type Item = { topic: string; ask: string; choices?: string[]; right?: number; answer?: string; why?: string; src: string; ref: string; url?: string }
const files = import.meta.glob<Item[]>('./questions/*.json', { eager: true, import: 'default' })
const items = Object.values(files).flat()
const topics = [...new Set(items.map((q) => q.topic))].sort()
const units = Object.keys(files).map((path) => /\/(\w+)-(\d+)\.json$/.exec(path)!).map(([, ap, n]) => [ap[0].toUpperCase() + ap.slice(1), +n] as const)
const start: Snapshot = { plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'diagram' }
const loaded = async () => (await Promise.all(units.map(([ap, n]) => loadBank(ap, n)))).flatMap((bank) => Object.entries(bank))

test('the AI index lists exactly the topics that have AI-written questions', () => {
  expect(aiIndex).toEqual(topics.filter((t) => items.some((q) => q.topic === t && q.src === 'ai')))
})

test('the index lists exactly the topics that have questions in a file', () => {
  expect(bankIndex).toEqual(topics)
  expect([...bankTopics]).toEqual(topics)
})

test('a topic has questions from a drill or from a file', () => {
  expect(hasQuestions(drillTopics[0])).toBe(true)
  expect(hasQuestions(topics[0])).toBe(true)
  expect(hasQuestions('Chemistry 0.0')).toBe(false)
})

test('every item loads under its topic in the saved shape', async () => {
  const saved = new Map((await loaded()).flatMap(([key, list]) => list.map((q) => [`${key} ${q.src} ${q.ref} ${q.prompt}`, q] as const)))
  expect((await loaded()).reduce((n, [, list]) => n + list.length, 0)).toBe(items.length)
  for (const item of items) {
    const q = saved.get(`${item.topic} ${item.src} ${item.ref} ${item.ask}`)!
    const texts = item.choices ?? [item.answer!]
    expect(q).toEqual({ prompt: item.ask, quote: item.why ?? '', choices: texts.map((text, i) => ({ k: 'ABCDE'[i], text, mistake: '' })),
      correct: 'ABCDE'[item.right ?? 0], bank: true, src: item.src, ref: item.ref, ...(!item.choices && { open: true }) })
  }
})

test('a unit without a file has no questions', async () => {
  expect(await loadBank('Chemistry', 99)).toEqual({})
})

test('every question credits its source from src and ref alone', () => {
  for (const item of items) {
    const credit = creditOf({ src: item.src, ref: item.ref } as Asked)
    expect(credit.text, item.ref).not.toBe('')
    if (item.src === 'ai') continue
    expect(credit.url).toMatch(/^https:/)
    expect(credit.licenceUrl).toMatch(/^https:/)
    if (['nysed', 'uwg', 'ontario'].includes(item.src)) expect(credit.url).toBe(item.url)
  }
  expect(creditOf({ src: 'nysed', ref: 'June 2026, question 2' } as Asked).text).toBe('From the New York State Education Department. Regents Examination in Physical Setting/Chemistry – June 2026. Internet. Available from https://www.nysedregents.org/chemistry/; accessed 25, December, 2026.')
  expect(creditOf({ src: 'nysed', ref: 'Algebra II, June 2025, question 3' } as Asked).text).toContain('Regents Examination in Algebra II – June 2025. Internet. Available from https://www.nysedregents.org/algebratwo/;')
  expect(creditOf({ src: 'nysed', ref: 'Algebra I, June 2026, question 3' } as Asked).url).toBe('https://www.nysedregents.org/algebraone/')
})

test('each source is credited in the words it asks for', () => {
  const credit = (src: string) => creditOf({ src } as Asked)
  expect(credit('uwg')).toMatchObject({ text: 'Logan Leslie, Farooq Khan, Martin McPhail, Spencer Slattery, University of West Georgia, University System of Georgia. Changes: text extracted by script; sub/superscripts written as Unicode characters', licence: 'CC BY 4.0' })
  expect(credit('ontario').text).toContain('McKeown, Seury, Ahasan and Bernhardt-Walther')
  expect(credit('ontario').text).toContain('Changes: typos corrected and "R.O.W." written out in some questions')
  expect(credit('ontario').licence).toBe('CC BY-NC-SA 4.0')
  expect(credit('uvic')).toMatchObject({ text: 'Dr. Emma Hutchinson, University of Victoria, Principles of Microeconomics', licence: 'CC BY 4.0' })
  expect(credit('openintro')).toMatchObject({ text: 'Derivative of Advanced High School Statistics (OpenIntro), by Leah Dorazio, David Diez, Mine Çetinkaya-Rundel and Christopher D. Barr', licence: 'CC BY-SA 3.0' })
})

test('an AI-written question says so, with nothing to link to', () => {
  const q = { src: 'ai', ref: '' } as Asked
  expect(placeOf(q)).toBe('Written by AI')
  expect(creditOf(q)).toEqual({ text: 'Written by AI (Claude) and checked by a second AI. It can still be wrong.', url: '', licence: '', licenceUrl: '' })
})

test('a copied question is named by its source and place', () => {
  for (const [src, ref, label] of [
    ['nysed', 'June 2025, question 14', 'New York State, June 2025, question 14'],
    ['nysed', 'Algebra II, June 2025, question 17', 'New York State, Algebra II, June 2025, question 17'],
    ['uwg', 'CHEM 1211, question 157', 'University System of Georgia, CHEM 1211, question 157'],
    ['ontario', 'Chapter 10, question 2', 'York University, chapter 10, question 2'],
    ['ontario', 'Chapter 03, question 9', 'York University, chapter 3, question 9'],
    ['uvic', 'Section 3.3, question 3', 'University of Victoria, section 3.3, question 3'],
    ['openintro', 'Exercise 1.59', 'OpenIntro, exercise 1.59'],
  ]) expect(placeOf({ src, ref } as Asked)).toBe(label)
  for (const item of items) expect(placeOf(item as unknown as Asked), item.ref).not.toBe('')
  for (const src of ['constructor', 'qcaa', undefined]) expect(placeOf({ src, ref: 'x' } as Asked)).toBe('')
})

test('an unknown source gets no credit and no crash', () => {
  for (const src of ['constructor', 'qcaa', undefined]) expect(creditOf({ src } as Asked)).toEqual({ text: '', url: '', licence: '', licenceUrl: '' })
})

test('a save keeps a copied question with a choice E and an open one', async () => {
  const all = (await loaded()).flatMap(([, list]) => list)
  const five = all.find((q) => q.choices.length === 5)!, open = all.find((q) => q.open)!
  const questions = [{ ...five, correct: 'E' as const, right: true, at: new Date('2026-12-25T00:00:00.000Z') }, open]
  const box = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } })
  save({ ...start, topics: { [topics[0]]: { questions } } })
  expect(load()!.topics![topics[0]].questions).toEqual(questions)
  vi.unstubAllGlobals()
})

test('Practice lists a topic with copied questions, and new numbers keep them', async () => {
  const [key, list] = (await loaded()).find(([k]) => k.startsWith('Chemistry '))!
  const base: Snapshot = { ...start, topics: {} }
  expect(askable(base, 'Chemistry').map((t) => `Chemistry ${t.n}`)).toContain(key)
  const s = { ...base, ...addToTopic(base, key, 'page', list) }
  expect(newNumbers(s, key).topics[key].questions).toEqual(list)
})

test('a skill named like a built-in leads to no topic', () => {
  expect(topicOfSkill('constructor')).toBeFalsy()
})
