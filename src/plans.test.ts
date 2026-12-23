import { expect, test } from 'vitest'
import answers from '../ai/eval/plan-answers.json'
// @ts-expect-error a plain script
import { plans } from '../ai/eval/plans.mjs'
import { isoOf } from './data'
import { PLAN_INPUT } from './planPrompt'
import { alike, brief, lessonOf, readPlan, takeLabels } from './plans'

type Made = { id: string; text: string; block?: string; expect: [string, string, string][] }
const cut = (text: string, block?: string) => brief(readPlan(text, block)!, 0, PLAN_INPUT)
const found = (text: string, answer: string, block?: string) => takeLabels(answer, cut(text, block)).map((x) => [x.kind, isoOf(x.day), x.title])

// The model's own answers, saved while it was scored. Only the reading of them is tested here.
test.each(plans as Made[])('every test and piece of work in the plan "$id" is read from the saved answer', ({ id, text, block, expect: wanted }) => {
  const items = takeLabels((answers as Record<string, string>)[id], cut(text, block)), used = new Set()
  for (const [kinds, date, word] of wanted) {
    const hit = items.find((x) => !used.has(x) && kinds.includes(x.kind === 'test' ? 'T' : 'W') && isoOf(x.day).slice(5) === date && new RegExp(word, 'i').test(x.title + ' ' + x.quote))
    expect(hit, `${kinds} ${date} ${word}`).toBeDefined()
    used.add(hit)
  }
})

test.each(['Tue 12 Jan', 'Jan 12', 'January 12, 2027', '1/12', '1/12/2027', '2027-01-12', 'Weds 12th January', '12 of January', 'Tuesday, Jan. 12:'])('"%s" opens January 12', (head) => {
  expect(readPlan(`${head}\nRates\n`)!.days.map((d) => isoOf(d.day))).toEqual(['2027-01-12'])
})
test('a lesson with two dates gives each block its own, also over a month end', () => {
  const text = 'Jan 28/29\nOne\nJan 30/Feb 1\nTwo\n'
  expect(readPlan(text)!.two).toBe(true)
  expect(readPlan(text, '1')!.days.map((d) => isoOf(d.day))).toEqual(['2027-01-28', '2027-01-30'])
  expect(readPlan(text, '2')!.days.map((d) => isoOf(d.day))).toEqual(['2027-01-29', '2027-02-01'])
})
test('text without class dates is not a plan', () => {
  for (const text of ['', 'Hello', 'The test on Jan 12 is hard, and so is the next.', 'a,b,c\n1,2,3\n4,5,6\n']) expect(readPlan(text), text).toBeNull()
})
test('no email address, link or titled name is sent, and a day shown twice is sent once', () => {
  const { text } = cut('Jan 12\nRates\nAsk Ms. Marlow or write to a.b@school.example\nhttps://x.example/secret\nJan 14\nLab\nJan 12\nRates\n')
  expect(text).toBe('# Tue 1/12\n1 Rates\n2 Ask the teacher or write to\n# Thu 1/14\n3 Lab')
})
test('only last class to three weeks ahead is sent, never more than the server takes', () => {
  const days = Array.from({ length: 28 }, (_, i) => `Jan ${i + 1}\nTopic ${i + 1} ${'x'.repeat(90)}\n`).join('')
  expect(cut(days).days.map((d) => d.day)).toEqual(Array.from({ length: 19 }, (_, i) => i - 1))
  const small = brief(readPlan(days)!, 0, 500)
  expect(small.text.length).toBeLessThanOrEqual(500)
  expect(small.cut).toBe(true)
})
test('the date comes from the teacher’s line, whatever the model adds', () => {
  const text = 'Jan 12\nRates\nPaper due Friday\nQuiz next class\nEssay due Jan 19, notes by Jan 14\nJan 14\nLab\nJan 19\nMore\n'
  expect(found(text, 'P|2|Paper|1/30\nT|3|Quiz\nP|4|Essay\nH|4|notes')).toEqual([
    ['test', '2027-01-14', 'Quiz'], ['homework', '2027-01-14', 'notes'], ['project', '2027-01-15', 'Paper'], ['project', '2027-01-19', 'Essay']])
})
test('of two dates without "due", the one after the title counts', () => {
  expect(found('Jan 12\nNotes Jan 14, poster Jan 19\n', 'H|1|Notes\nP|1|poster')).toEqual([['homework', '2027-01-14', 'Notes'], ['project', '2027-01-19', 'poster']])
})
test('rows that name no line, or say what the line does not, invent nothing', () => {
  const text = 'Jan 12\nRates\nRead page 4\n'
  expect(found(text, 'NONE')).toEqual([])
  expect(found(text, 'H|99|Read\nX|1|Read\nhello\nH|0|Read')).toEqual([])
  expect(found(text, 'H|2|Buy a gift card')).toEqual([['homework', '2027-01-12', 'Read page 4']])
})
test('a test the model leaves out is still shown, to check', () => {
  const items = takeLabels('NONE', cut('Jan 12\nQuiz: chapter 3\nJan 14\nNo quiz today\nJan 15\nReview for the test\n'))
  expect(items).toEqual([{ kind: 'test', title: 'Quiz: chapter 3', day: 1, quote: 'Quiz: chapter 3', check: true }])
})
test('test corrections are homework', () => {
  expect(found('Jan 12\nTest corrections due Jan 14\n', 'T|1|Test corrections')).toEqual([['homework', '2027-01-14', 'Test corrections']])
})
test('homework due "Lesson 40" gets the date of that row', () => {
  const sheet = 'HW,Lesson,Date,Topic,HW,HW Due\nA,38,Jan 8,One,Read 1,Lesson 39\nB,39,Jan 12,Two,Read 2,Lesson 40\nC,40,Jan 14,Three,,\n'
  expect(cut(sheet).text).toContain('HW: Read 2 (due 1/14)')
  expect(found(sheet, 'H|4|Read 2')).toEqual([['homework', '2027-01-14', 'Read 2']])
  expect(lessonOf(readPlan(sheet)!, 1)).toBe('Two')
})
test('a row between the column names and the first date keeps the names, and its homework goes to the lesson it is due in', () => {
  const sheet = [['Lesson', 'D Block', 'F Block', 'Topics', 'Homework Prep', 'Homework Due'], ['', '', '', '', 'KM 16, 17', 'Lesson 40'], ['40', 'Jan 5', 'Jan 6', 'Demand', 'KM 20', 'Lesson 41'], ['41', 'Jan 7', 'Jan 8', 'Supply', 'KM 21', 'Lesson 42'],
    ['Week Without Walls'], ['42', 'Jan 13', 'Jan 14', 'Unit 3 Test', '', '']].map((r) => r.join('\t')).join('\n')
  expect(readPlan(sheet)!.blocks).toEqual(['D Block', 'F Block'])
  const of = (block: string) => readPlan(sheet, block)!.days.map((d) => [isoOf(d.day).slice(5), d.lines])
  expect(of('D Block')).toEqual([['01-05', ['HW: KM 16, 17 (due 1/5)', 'Topics: Demand', 'HW: KM 20 (due 1/7)']], ['01-07', ['Topics: Supply', 'HW: KM 21 (due 1/13)']], ['01-13', ['Topics: Unit 3 Test']]])
  expect(of('F Block')[0]).toEqual(['01-06', ['HW: KM 16, 17 (due 1/6)', 'Topics: Demand', 'HW: KM 20 (due 1/8)']])
})
test('two names for one piece of work match, and two pieces with different numbers do not', () => {
  expect(alike('Vocab quiz', 'Quiz: vocab 5')).toBe(true)
  expect(alike('Lab 3 report', 'Lab 3 report due')).toBe(true)
  expect(alike('Read chapter 4', 'Read chapter 5')).toBe(false)
  expect(alike('Essay outline', 'Unit test')).toBe(false)
})
