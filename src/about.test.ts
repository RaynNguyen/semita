import { beforeEach, expect, test, vi } from 'vitest'
import { about } from './about'
import { isoOf, setCourses } from './data'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

const mode = vi.hoisted(() => ({ account: true }))
vi.mock('./mode', () => ({ ME: null, get ACCOUNT() { return mode.account }, REAL: true, SIGN_IN: true }))
// Every real topic has questions by now, so one is made bare here.
vi.mock('./questions', async (original) => {
  const real = await original<typeof import('./questions')>()
  return { ...real, hasQuestions: (key: string) => key !== 'Chemistry 2.3' && real.hasQuestions(key) }
})

beforeEach(() => { mode.account = true; setCourses([{ id: 'stats', name: 'AP Statistics' }, { id: 'chem', name: 'AP Chemistry' }]) })

const id = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'
const session = (more: Partial<Study> = {}): Study => ({ id, title: 'Poster', course: 'chem', day: 1, start: 960, dur: 30, ...more })
const week = (more: Partial<Snapshot> = {}) => ({ plan: [], deadlines: [], markers: {}, ...more }) as unknown as Snapshot
const kind = (s: Study, state = week()) => about(state, s).kind

test('work with a due date is homework, even when its title says Review', () => {
  const state = week({ deadlines: [{ title: 'Review sheet', course: 'chem', day: 3 }] })
  expect(kind(session({ title: 'Review sheet' }), state)).toBe('Homework')
  expect(kind(session({ title: 'Review sheet', beforeDay: 3 }), state)).toBe('Homework')
  expect(kind(session({ title: 'Review sheet', beforeDay: 4 }), state)).toBe('Review') // another day's work
})

test('where the class is places a topic, and a review stays a review', () => {
  const state = week({ markers: { Statistics: '2.4' } })
  const at = (topic: string, more: Partial<Study> = {}) => kind(session({ course: 'stats', topic, ...more }), state)
  expect(at('Statistics 1.11')).toBe('Catching up')
  expect(at('Statistics 2.12')).toBe('Getting ahead')
  expect(at('Statistics 2.4')).toBe('Self-study') // the class is on it now
  expect(at('Statistics 1.11', { title: 'Review · 1.11', id: 'review-Statistics 1.11-1' })).toBe('Review')
  expect(at('Chemistry 6.4')).toBe('Self-study') // no marker
  expect(kind(session())).toBe('Self-study')
})

test('a first session that has only a skill is placed by the class, in an account', () => {
  const state = week({ markers: { Statistics: '2.4' } })
  const first = session({ id: 'first-Collecting data', title: 'Collecting data', skill: 'Collecting data', course: 'stats' })
  expect(about(state, first)).toMatchObject({ kind: 'Catching up', by: 'Added by Semita', videos: '#classes/Statistics/1.11' })
  expect(about(week(), session({ skill: 'constructor' })).videos).toBeUndefined()
  mode.account = false
  expect(about(state, first).videos).toBeUndefined()
})

test('practice only where there are questions, in a class of theirs', () => {
  const s = session({ course: 'stats', topic: 'Statistics 2.4' })
  const asked = { 'Statistics 2.4': { questions: [{}] } } as unknown as Snapshot['topics']
  expect(about(week({ topics: asked }), s).practice).toBe('#practice/Statistics/2.4')
  expect(about(week(), session({ topic: 'Chemistry 2.3' })).practice).toBeUndefined()
  const theirs = 'Microeconomics 1.1' // saved questions, but not a class of theirs
  expect(about(week({ topics: { [theirs]: { questions: [{}] } } as unknown as Snapshot['topics'] }), session({ topic: theirs })).practice).toBeUndefined()
})

test('who added it', () => {
  const by = (more: Partial<Study>) => about(week(), session(more)).by
  expect(by({ moved: true, why: 'Tue is the lightest available day.' })).toBe('Added by you') // Semita moved a hand-made one
  for (const more of [{ topic: 'Chemistry 6.4' }, { skill: 'Probability' }, { beforeDay: 4 }, { id: 'lab' }]) expect(by(more)).toBe('Added by Semita')
})

test('why: the saved reason, else the rule', () => {
  const why = (more: Partial<Study>) => about(week(), session(more)).why
  expect(why({ why: 'Tue is the lightest available day.' })).toBe('Tue is the lightest available day.')
  expect(why({})).toBe('You added this session, and it keeps its time unless your week changes.')
  expect(why({ title: 'Review · x', topic: 'Chemistry 6.4' })).toBe('Semita plans a review for when it is due, so you see it again before you forget.')
  expect(why({ title: 'Review notes' })).toMatch(/^You added/)
  expect(why({ beforeDay: 4 })).toBe('Semita looks for free time before the day it is due.')
  expect(why({ topic: 'Chemistry 6.4' })).toBe('Semita puts study sessions in free time, spread across your week.')
})

test('where it moved from, the homework link and the lessons that day', () => {
  const work = (link: string) => week({
    deadlines: [{ title: 'Poster', course: 'chem', day: 3, src: 's1' }],
    school: { work: [{ id: 's1', title: 'Poster', course: 'AP Chemistry', link }] } as unknown as Snapshot['school'],
    plans: { chem: { read: 0, work: [], lessons: [{ on: isoOf(1), title: 'Enthalpy' }, { on: isoOf(-1), title: 'Last week' }] }, stats: { read: 0, work: [], lessons: [{ on: isoOf(1), title: 'Dice' }] } },
  })
  const a = about(work('https://example.com/a'), session({ from: { day: 3, start: 960 } }))
  expect(a).toMatchObject({ movedFrom: 'Moved from Thu 4:00 PM', link: 'https://example.com/a', inClass: ['Enthalpy'] })
  expect(about(work('javascript:alert(1)'), session()).link).toBeUndefined()
  expect(about(week(), session({ from: { day: 0, start: 540 } })).movedFrom).toBe('Moved from Mon 9:00 AM')
  expect(about(work(''), session({ day: -1 })).inClass).toEqual([])
})
