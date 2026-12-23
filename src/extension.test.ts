import { afterEach, expect, test, vi } from 'vitest'
import parse from '../extension/parse.js?raw'
import reader from '../extension/read.js?raw'
import { ask } from './extension'

// The page readers are plain scripts for the extension, so they are loaded as text. Only the helpers that need no page are tested here; e2e/school.mjs reads whole pages.
type Found = { due?: string; time?: string }
type Helpers = {
  dates(list: string[], before?: boolean): { dayFirst: boolean; list: Found[] }
  longDate(s: string): Found
  clock(h: number, m: string, half: string): string
  grade(s: string): string
  schoologyName(doc: object): string
  powerSchoolIds(html: string, href: string): { student: number; section: number } | null
  powerSchoolWork(json: unknown, course: string): { id: string; title: string; score: string; flags?: string[]; due?: string }[] | null
}
const opened = parse.replace('return { kind,', 'return { dates, longDate, clock, grade, schoologyName, kind,')
if (opened === parse) throw new Error('parse.js no longer ends the way this test opens it')
;(0, eval)(opened)
const P = (globalThis as unknown as { SemitaParse: Helpers }).SemitaParse
type Old = { who: string; courses: { name: string }[]; work: object[] }
const emptied = (0, eval)(`(${/const emptied = (.*)$/m.exec(reader)![1]})`) as (old: Old | undefined, who: string, courses: { name: string }[], work: object[]) => unknown
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('short dates follow the way the school writes them', () => {
  expect(P.dates(['9/10/26 11:59pm'])).toEqual({ dayFirst: false, list: [{ due: '2026-09-10', time: '23:59' }] })
  expect(P.dates(['9/10/26'], true).list).toEqual([{ due: '2026-10-09' }])
  expect(P.dates(['13/9/26', '2/3/26'])).toEqual({ dayFirst: true, list: [{ due: '2026-09-13' }, { due: '2026-03-02' }] })
  // A page that says both keeps what an earlier read found, and gives no date that cannot exist.
  expect(P.dates(['13/9/26', '9/13/26']).list).toEqual([{}, { due: '2026-09-13' }])
  expect(P.dates(['13/9/26', '9/13/26'], true).list).toEqual([{ due: '2026-09-13' }, {}])
  expect(P.dates(['2/29/27', '2/29/28', 'no date']).list).toEqual([{}, { due: '2028-02-29' }, {}])
})
test('written dates, midnight and noon', () => {
  expect([P.clock(12, '05', 'am'), P.clock(12, '30', 'pm'), P.clock(1, '00', 'pm')]).toEqual(['00:05', '12:30', '13:00'])
  expect(P.longDate('Monday, September 14, 2026 at 11:59 pm')).toEqual({ due: '2026-09-14', time: '23:59' })
  expect(P.longDate('14 Sep 2026')).toEqual({ due: '2026-09-14' })
  expect(P.longDate('September 2026')).toEqual({})
})
test('an empty mark is no grade, and a zero is one', () => {
  expect(['—', '--', 'N/A', '[ i ]', '', '0', 'B-'].map(P.grade)).toEqual(['', '', '', '', '', '0', 'B-'])
})
test('PowerSchool numbers come from the page first, then its address', () => {
  expect(P.powerSchoolIds('studentFRN = "001123"', '/x?frn=004789')).toEqual({ student: 123, section: 789 })
  expect(P.powerSchoolIds('studentFRN = "001123" data-sectionid="55"', '/x?frn=004789')).toEqual({ student: 123, section: 55 })
  expect(P.powerSchoolIds('', '/x?frn=004789')).toBeNull()
})
test('PowerSchool scores: a zero counts, a blank does not', () => {
  const work = (score: object | null, more = {}) => P.powerSchoolWork([{ assignmentid: 7, _assignmentsections: [{ name: ' Quiz 1 ', duedate: '2027-01-14', totalpointvalue: 20, ...(score && { _assignmentscores: [score] }), ...more }] }], 'Course A')!
  expect(work({ scorepoints: 0 })[0]).toMatchObject({ id: 'p7', title: 'Quiz 1', due: '2027-01-14', score: '0/20' })
  expect([work({ actualscoreentered: '' })[0].score, work(null)[0].score]).toEqual(['', ''])
  expect(work({ isexempt: true, ismissing: true })[0].flags).toEqual(['missing', 'exempt'])
  expect(work({ scorepoints: 0 }, { totalpointvalue: null })[0].score).toBe('0/?')
  expect(work(null, { name: ' ' })).toEqual([])
  expect([P.powerSchoolWork({}, 'x'), P.powerSchoolWork([], 'x')]).toEqual([null, []])
})
test('the name for “Is this you?” is the signed-in student’s, never a classmate’s', () => {
  const page = (name: string) => ({ documentElement: { innerHTML: `"user":{"uid":"101"} x("{\\"uid\\":202,\\"name\\":\\"Classmate\\"},{\\"uid\\":101,\\"name\\":\\"${name}\\"}")` } })
  expect(P.schoologyName(page('Ann B\\\\u1ea3o'))).toBe('Ann Bảo')
  expect(P.schoologyName({ documentElement: { innerHTML: '"user":{"uid":"101"}' } })).toBe('')
  expect(P.schoologyName({ documentElement: { innerHTML: '\\"uid\\":202,\\"name\\":\\"Classmate\\"' } })).toBe('')
})
test('a page that lost everything is a changed page, not an empty one', () => {
  const X = [{ name: 'X' }], old = { who: 'a', courses: X, work: [{}] }
  expect([emptied(old, 'a', [], []), emptied(old, 'a', X, [])].map(Boolean)).toEqual([true, true])
  // Another student, a new term, work that is still there, a first read.
  expect([emptied(old, 'b', [], []), emptied(old, 'a', [{ name: 'Y' }], []), emptied(old, 'a', X, [{}]), emptied(undefined, 'a', [], [])].map(Boolean)).toEqual([false, false, false, false])
})
test('an extension that is missing, broken or silent never leaves the page waiting', async () => {
  vi.useFakeTimers()
  const with_ = (sendMessage: (id: string, m: unknown, reply: (a: unknown) => void) => void) => vi.stubGlobal('chrome', { runtime: { sendMessage } })
  expect(await ask('get')).toBeNull()
  with_(() => { throw new Error('gone') }); expect(await ask('get')).toBeNull()
  with_((_, m, reply) => reply(m)); expect(await ask('get')).toEqual({ type: 'get' })
  with_((_, __, reply) => reply(undefined)); expect(await ask('get')).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
  let late = (_: unknown) => {}, answer: unknown = 'waiting'
  with_((_, __, reply) => { late = reply })
  void ask('get').then((a) => { answer = a })
  await vi.advanceTimersByTimeAsync(4999); expect(answer).toBe('waiting')
  await vi.advanceTimersByTimeAsync(1); expect(answer).toBeNull()
  late({ a: 1 }); await vi.advanceTimersByTimeAsync(1); expect(answer).toBeNull()
})
