import { beforeEach, expect, test, vi } from 'vitest'
import type { Course } from './data'
import type { SchoolCourse } from './school'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { subjectOf } = await import('./data')
const { columnOf } = await import('./planWork')
const { getState, reset, update } = await import('./state')
const { blockOf, merge, readMessage } = await import('./school')

beforeEach(() => { box.clear(); reset() })
const ps = (name: string, period?: string): SchoolCourse => ({ name, from: 'powerschool', ...(period !== undefined && { period }) })
/** A week with these courses (id to name), these school rows and these answers to "where does this class go?". */
const week = (mine: Record<string, string>, courses?: SchoolCourse[], picks?: Record<string, string>) => {
  update({ courses: Object.entries(mine).map(([id, name]) => ({ id: id as Course, name })), deadlines: [], ready: true, ...(picks && { picks: picks as never }), ...(courses && { school: { who: {}, at: {}, from: {}, courses, work: [], history: [] } }) })
  return getState()
}
const of = (id: string, ...args: Parameters<typeof week>) => blockOf(week(...args), id as Course)
const chem = { chem: 'AP Chemistry' }, econ = { econ: 'AP Economics', c1: 'AP Macroeconomics', c2: 'AP Microeconomics' }

test.each([
  ['D(A)', 'D'], ['d(a)', 'D'], ['1(A)', '1'], ['3(M-F)', '3'], ['12(A,C)', '12'], ['E', 'E'],
  ['1(A) 3(B)', ''], ['1(A),3(B)', ''], ['3-4(A,C)', ''], ['HR(A-E)', ''], ['Adv(A)', ''], ['P10(A)', ''], ['A-B(A)', ''], ['', ''], ['   ', ''], ['x'.repeat(5000), ''],
])('the PowerSchool expression "%s" is block "%s"', (period, block) => {
  expect(of('chem', chem, [ps('AP Chemistry', period)])).toBe(block)
})
test('nothing from school, or no row for the course, gives no block', () => {
  expect(of('chem', chem)).toBe('')
  expect(of('chem', chem, [])).toBe('')
  expect(of('chem', chem, [ps('World History', 'B(A)')])).toBe('')
  expect(of('chem', chem, [ps('AP Chemistry')])).toBe('')
})
test('a Schoology row with the same name is not read', () => {
  const row: SchoolCourse = { name: 'AP Chemistry', from: 'schoology', period: 'A(A)' }
  expect(of('chem', chem, [row])).toBe('')
  expect(of('chem', chem, [row, ps('AP Chemistry', 'D(A)')])).toBe('D')
})
test.each([
  ['the same block twice', 'D(A)', 'D(B)', 'D'], ['two blocks', 'D(A)', 'E(A)', ''], ['one row without a period', 'D(A)', '', 'D'], ['one row with two expressions', 'D(A)', '1(A) 3(B)', ''],
])('one class listed twice: %s', (_, a, b, block) => {
  expect(of('chem', chem, [ps('AP Chemistry', a), ps('AP Chemistry', b)])).toBe(block)
})
test('a course the student named, and a section after a colon, are found', () => {
  expect(of('c1', { c1: 'Ceramics' }, [ps('Ceramics: Section 2', 'F(A)')])).toBe('F')
  expect(of('c1', { c1: 'Ceramics' }, [ps('Ceramic Engineering', 'F(A)')])).toBe('')
})
test('a class sent to a course through picks belongs to that course', () => {
  const rows = [ps('Science 11', 'C(A)')]
  expect(of('chem', chem, rows, { 'Science 11': 'chem' })).toBe('C')
  expect(of('c1', { ...chem, c1: 'Ceramics' }, [ps('Ceramics', 'F(A)')], { Ceramics: 'chem' })).toBe('')
})

test('one Economics at school gives its block to Micro and Macro kept apart', () => {
  for (const id of ['econ', 'c1', 'c2']) expect(of(id, econ, [ps('AP Economics', 'D(A)')])).toBe('D')
  expect(of('c1', econ, [ps('AP Economics', 'D(A)')], { 'AP Economics': 'econ' })).toBe('D')
})
test('a course with its own row does not borrow the block of the general one', () => {
  for (const period of ['1(A) 3(B)', 'Adv(A)', '', undefined]) expect(of('c1', econ, [ps('AP Economics', 'D(A)'), ps('AP Macroeconomics', period)])).toBe('')
  expect(of('c1', econ, [ps('AP Economics', 'D(A)'), ps('AP Macroeconomics', 'B(A)')])).toBe('B')
})
test('Micro’s own row is not lent to Macro', () => {
  expect(of('c1', econ, [ps('AP Microeconomics', 'B(A)')])).toBe('')
  expect(of('econ', econ, [ps('AP Macroeconomics', 'B(A)')])).toBe('')
})
test('an expression the reader may have cut short is not one block', () => {
  const read = readMessage({ version: 1, powerschool: { site: 'https://school.example', who: 'aa11', at: 1000, state: 'ok', missed: [], courses: [{ name: 'AP Chemistry', period: '3(M,T,W,R,F,S,U) 4(A)' }] } })!
  const state = week(chem)
  update(merge(state, read))
  expect(getState().school!.courses[0].period).toBe('3(M,T,W,R,F,S,U)')
  expect(blockOf(getState(), 'chem')).toBe('')
})
test('two classes of one subject in two blocks are not guessed between', () => {
  expect(of('c1', { c1: 'AP Macroeconomics', c2: 'Economics Seminar' }, [ps('Economics 1', 'A(A)'), ps('Economics 2', 'B(A)')])).toBe('')
})
test('a class the student left out lends no block', () => {
  expect(of('c1', econ, [ps('AP Economics', 'D(A)')], { 'AP Economics': 'skip' })).toBe('')
  expect(of('chem', chem, [ps('AP Chemistry', 'D(A)')], { 'AP Chemistry': 'skip' })).toBe('')
})
test('an Economics row the student put under a course of another subject lends no block', () => {
  expect(of('c1', { ...econ, c3: 'Debate' }, [ps('AP Economics', 'D(A)')], { 'AP Economics': 'c3' })).toBe('')
})
test.each([
  ['AP Calculus BC', 'Pre-Calculus'], ['Organic Chemistry', 'AP Chemistry'], ['AP English Language', 'World Literature'],
  ['Spanish Literature and Culture', 'Spanish 2'], ['Statistics in Sport', 'AP Statistics'],
])('%s does not take the block of %s', (kept, listed) => {
  // The other course is on the list too, or the school's row would simply be the first one's.
  expect(of('c1', { c1: kept, c2: listed }, [ps(listed, 'B(A)')])).toBe('')
})
test('a course of another subject does not borrow the Economics block', () => {
  expect(of('chem', chem, [ps('AP Economics', 'D(A)')])).toBe('')
})
test.each(['Home Economics', 'Macro Photography', 'Micro Biology'])('%s is not Economics', (name) => {
  expect(subjectOf(name)).toBeNull()
  expect(of('c1', { c1: name, econ: 'AP Economics' }, [ps('AP Economics', 'D(A)')])).toBe('')
})
test('a subject is one subject or none', () => {
  expect(['AP Macroeconomics', 'Micro', 'Econ', 'Honors Chem'].map(subjectOf)).toEqual(['econ', 'econ', 'econ', 'chem'])
  expect(['Statistics for Economics', 'Ceramics', 'Chemical Engineering', ''].map(subjectOf)).toEqual([null, null, null, null])
})

test.each([
  ['D', 'D Block'], ['D', 'Block D'], ['D', 'd block'], ['D', 'D'], ['D', 'D-Block'], ['D', 'D Block Dates'], ['D', 'Blk D'], ['D', 'Class D Block'], ['I', 'Block I'],
  ['A', 'A/D Block'], ['D', 'A/D Block'], ['A', 'A & C'], ['1', 'Periods 1 and 3'],
  ['3', 'Period 3'], ['3', 'P3'], ['3', '3rd Period'], ['1', '1st period'], ['3', 'Per 3'], ['3', 'Pd. 3'], ['3', 'Block 3'],
])('block %s is the column "%s"', (block, name) => {
  expect(columnOf(['Z Block', name], block)).toBe(name)
})
test.each([
  ['D', 'AD Block'], ['D', 'E Block'], ['A', 'A Day'], ['A', 'Date (A week)'], ['A', 'Wk A'], ['D', 'Due date'], ['D', 'Dia D'], ['A', 'Día A'], ['A', 'Di\u0301a A'], ['D', ''],
  ['1', 'Date 1'], ['1', 'date 1'], ['1', 'DATE 1:'], ['1', 'Date #1'], ['1', 'Date (1)'], ['1', 'Day 1'], ['1', 'Class 1'], ['1', 'Section 1'], ['1', '1'], ['1', '1st Date'], ['2', '2nd date'],
  ['1', 'Wk 1'], ['3', 'Lesson 3'], ['3', 'Jan 3'], ['1', '1/5'], ['3', 'HW 3'], ['1', 'Period 10'], ['A', 'Section A'], ['A', 'Class A'], ['A', 'Date A'], ['D', 'Date (D)'], ['I', 'Part I'], ['1', 'Period 3 1/12'], ['2', 'Periods 1-3 2.5'], ['1', 'P10'], ['3', 'Room 3'],
])('block %s is not the column "%s"', (block, name) => {
  expect(columnOf([name], block)).toBeUndefined()
})
test('a column is chosen only when exactly one fits', () => {
  expect(columnOf(['D Block', 'D Block'], 'D')).toBeUndefined()
  expect(columnOf(['D Block', 'A/D'], 'D')).toBeUndefined()
  expect(columnOf(['Period 3', 'P3'], '3')).toBeUndefined()
  expect(columnOf(['Date 1', 'Date 3'], '3')).toBeUndefined()
  expect(columnOf(['Date 1', 'D Block'], 'D')).toBe('D Block')
  expect(columnOf([], 'D')).toBeUndefined()
  expect(columnOf(['Date', 'D Block'], '')).toBeUndefined()
})
