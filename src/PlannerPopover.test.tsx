import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { setCourses } from './data'
import { PlannerPopover } from './PlannerPopover'

const mode = vi.hoisted(() => ({ real: true }))
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, get REAL() { return mode.real }, SIGN_IN: true }))

const draft = () => renderToStaticMarkup(<PlannerPopover slot={{ day: 0, start: 960, dur: 30 }} blocked={[]} place="" onSave={() => undefined} onClose={() => {}} />)

test('a new session with no courses asks for one instead of showing an empty list', () => {
  setCourses([])
  expect(draft()).toContain('href="#connections"')
  expect(draft()).not.toMatch(/<select|<input|Save/)
  setCourses([{ id: 'c1', name: 'Ceramics' }])
  expect(draft()).toContain('Ceramics</option>')
})

const info = {
  kind: 'Homework' as const, by: 'Added by Semita' as const, movedFrom: 'Moved from Thu 4:00 PM', why: 'It is due Friday.',
  videos: '#classes/Statistics/1', practice: '#practice/x', link: 'https://classroom.example/a1', inClass: ['Read fable 1', 'Quiz on fables'],
}
type Props = Parameters<typeof PlannerPopover>[0]
const open = (more: Partial<Props> = {}) => renderToStaticMarkup(<PlannerPopover session={{ title: 'Essay', course: 'stats' }} about={info} slot={{ day: 0, start: 960, dur: 30 }} blocked={[]} place="" onSave={() => undefined} onClose={() => {}} onLock={() => {}} {...more} />)

test('the details say what it is, why it is here and where to go', () => {
  const html = open()
  for (const text of ['Homework', 'Added by Semita', 'Moved from Thu 4:00 PM', 'Why this time', 'It is due Friday.',
    'href="#classes/Statistics/1"', 'Videos and notes', 'href="#practice/x"', '>Practice<', 'href="https://classroom.example/a1"', 'In class that day', 'Quiz on fables']) expect(html).toContain(text)
})

test('a session Semita moved keeps the heading the demo shows', () => {
  expect(open({ session: { title: 'Essay', course: 'stats', why: 'Moved for your busy day.' } })).toContain('Why here?')
})

test('what is not known is left out, and a link that is no web address is not offered', () => {
  const html = open({ about: { kind: 'Self-study', by: 'Added by you', why: 'You chose this time.', inClass: [], link: 'javascript:alert(1)' } })
  for (const text of ['Videos and notes', '>Practice<', 'In class that day', 'Moved from', 'javascript:']) expect(html).not.toContain(text)
  expect(html).toContain('Added by you')
})

test('one lock row says whether the time is locked, and finished work has none', () => {
  expect(open()).toMatch(/aria-pressed="false"[^]*Lock this time/)
  expect(open({ locked: true })).toMatch(/aria-pressed="true"[^]*Lock this time/)
  expect(open({ done: true })).not.toContain('Lock this time')
  expect(open({ done: true })).toContain('Added by Semita') // a record still says what it was
  expect(open({ onLock: undefined })).not.toContain('Lock this time')
})

test('a tall panel scrolls instead of leaving the screen', () => {
  expect(open()).toMatch(/class="[^"]* max-h-\[min\([^"]*overflow-y-auto/)
})

test('while a squeeze can be undone only Before is shown, else only Moved from', () => {
  const was = { day: 3, start: 960, dur: 30 }
  expect(open({ was })).toContain('Before: ')
  expect(open({ was })).not.toContain('Moved from')
  expect(open()).toContain('Moved from')
  expect(open()).not.toContain('Before: ')
  expect(open({ was, done: true })).toContain('Moved from') // finished work has no Before line
  mode.real = false // the demo keeps both, as filmed
  expect(open({ was })).toMatch(/Moved from[^]*Before: /)
  mode.real = true
})
