import { expect, test } from 'vitest'
import answers from '../ai/eval/plan-answers.json'
// @ts-expect-error a plain script
import { plans } from '../ai/eval/plans.mjs'
import { dayOf, isoOf } from './data'
import { PLAN_INPUT } from './planPrompt'
import { alike, brief, lessonOf, readPlan, takeLabels } from './plans'

type Made = { id: string; text: string; block?: string; letter?: string; expect: [string, string, string][] }
const cut = (text: string, block?: string, letter?: string) => brief(readPlan(text, block, letter)!, 0, PLAN_INPUT)
const found = (text: string, answer: string, block?: string) => takeLabels(answer, cut(text, block)).map((x) => [x.kind, isoOf(x.day), x.title])

// The model's own answers, saved while it was scored. Only the reading of them is tested here, so what it did not name, or named for another group, is listed.
const MISSED: Record<string, string[]> = {
  'term-health': ['food label'],
  'term4-biology': ['ecology quiz', 'method and results'],
  'term4-history': ['learn your timeline'],
  'term4-maths': ['revising', 'revise', 'graph sketches'],
  'term5-history': ['progress check'],
}
test.each(plans as Made[])('every test and piece of work in the plan "$id" is read from the saved answer', ({ id, text, block, letter, expect: wanted }) => {
  const items = takeLabels((answers as Record<string, string>)[id], cut(text, block, letter)), used = new Set()
  for (const [kinds, date, word] of wanted) {
    const hit = items.find((x) => !used.has(x) && kinds.includes(x.kind === 'test' ? 'T' : 'W') && isoOf(x.day).slice(5) === date && new RegExp(word, 'i').test(x.title + ' ' + x.quote))
    if (hit) used.add(hit); else expect(MISSED[id] ?? [], `${kinds} ${date} ${word}`).toContain(word)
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
test('everything from the last class to the end of the plan is sent, never more than the server takes', () => {
  const days = Array.from({ length: 28 }, (_, i) => `Jan ${i + 1}\nTopic ${i + 1} ${'x'.repeat(90)}\n`).join('')
  expect(cut(days + 'May 20\nLast class\n').days.map((d) => isoOf(d.day).slice(5))).toEqual([...Array.from({ length: 19 }, (_, i) => `01-${10 + i}`), '05-20'])
  const small = brief(readPlan(days)!, 0, 500)
  expect(small.text.length).toBeLessThanOrEqual(500)
  expect(small.cut).toBe(true)
})
test('a plan that is too long stops at the first day that does not fit, so no day in the middle is missing', () => {
  const part = brief(readPlan(`Jan 12\nRates\nJan 14\n${'Long notes. '.repeat(9)}\n${'More notes. '.repeat(9)}\nJan 15\nLab\n`)!, 0, 60)
  expect([part.text, part.cut]).toEqual(['# Tue 1/12\n1 Rates', true])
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
test('"Mock Exams" on a class day is a test to check too, and a review for exams is not', () => {
  expect(takeLabels('NONE', cut('Jan 12\nMock Exams\nJan 14\nReview for exams\n')).map((x) => [x.title, x.day, x.check])).toEqual([['Mock Exams', 1, true]])
})
test('test corrections are homework', () => {
  expect(found('Jan 12\nTest corrections due Jan 14\n', 'T|1|Test corrections')).toEqual([['homework', '2027-01-14', 'Test corrections']])
})
test('homework due "Lesson 40" gets the date of that row', () => {
  const sheet = 'HW,Lesson,Date,Topic,HW,HW Due\nA,38,Jan 8,One,Read 1,Lesson 39\nB,39,Jan 12,Two,Read 2,Lesson 40\nC,40,Jan 14,Three,,\n'
  expect(cut(sheet).text).toContain('HW: Read 2 (due 1/14)')
  expect(found(sheet, 'H|4|Read 2')).toEqual([['homework', '2027-01-12', 'Read 1'], ['homework', '2027-01-14', 'Read 2']])
  expect(lessonOf(readPlan(sheet)!, 1)).toBe('Two')
})
test('a row between the column names and the first date keeps the names, and its homework goes to the lesson it is due in', () => {
  const sheet = [['Lesson', 'A Block', 'C Block', 'Theme', 'Homework to do', 'Homework due'], ['', '', '', '', 'Set 16, 17', 'Lesson 40'], ['40', 'Jan 6', 'Jan 7', 'Rivers', 'Set 20', 'Lesson 41'], ['41', 'Jan 8', 'Jan 11', 'Lakes', 'Set 21', 'Lesson 42'],
    ['House games'], ['42', 'Jan 14', 'Jan 15', 'Unit 9 Test', '', '']].map((r) => r.join('\t')).join('\n')
  expect(readPlan(sheet)!.blocks).toEqual(['A Block', 'C Block'])
  const of = (block: string) => readPlan(sheet, block)!.days.map((d) => [isoOf(d.day).slice(5), d.lines])
  expect(of('A Block')).toEqual([['01-06', ['HW: Set 16, 17 (due 1/6)', 'Theme: Rivers', 'HW: Set 20 (due 1/8)']], ['01-08', ['Theme: Lakes', 'HW: Set 21 (due 1/14)']], ['01-14', ['Theme: Unit 9 Test']]])
  expect(of('C Block')[0]).toEqual(['01-07', ['HW: Set 16, 17 (due 1/7)', 'Theme: Rivers', 'HW: Set 20 (due 1/11)']])
})
const lines = (text: string, column = '', block = '') => readPlan(text, column, block)?.days.map((d) => [isoOf(d.day).slice(5), ...d.lines])
test('a weekday after the date still opens a class day', () => {
  expect(lines('Jan 12\nRates\nJan 14 Thu\nLab\n18 Jan, Monday\nKites\nJan 20 (Wed)\nReview\nJan 22 Fri: Unit test\n')).toEqual([['01-12', 'Rates'], ['01-14', 'Lab'], ['01-18', 'Kites'], ['01-20', 'Review'], ['01-22', 'Unit test']])
  expect(lines('Jan 12\nRates\nJan 14 Thu we have a test\n')).toEqual([['01-12', 'Rates', 'Jan 14 Thu we have a test']])
})
test('full dates are read the way round that the whole plan writes them, and a short year is no second date', () => {
  expect(lines('12/1/27\nMaps\n14/1/27\nQuiz\n4/2/27\nEssay\n')).toEqual([['01-12', 'Maps'], ['01-14', 'Quiz'], ['02-04', 'Essay']])
  expect(lines('1/12/27\nMaps\n1/14/27\nQuiz\n2/4/27\nEssay\n')).toEqual([['01-12', 'Maps'], ['01-14', 'Quiz'], ['02-04', 'Essay']])
  expect(readPlan('12/1/2027\nMaps\n14/1/2027\nQuiz\n')!.two).toBe(false)
  // Both ways round in one plan says nothing, and a date without a year is left alone.
  expect(lines('1/14/27\nMaps\n18/1/27\nQuiz\n2/4\nEssay\n')).toEqual([['01-14', 'Maps'], ['01-18', 'Quiz'], ['02-04', 'Essay']])
})
test('of lines written for one block each, a student gets the lines of their own block', () => {
  const doc = 'Jan 12\nReview\nG Block exam: 9:00\nH Block exam: 10:15\nJan 14\nA block of ice melts\nBlock 3.1: Rates\n'
  expect(lines(doc, '', 'G')).toEqual([['01-12', 'Review', 'exam: 9:00'], ['01-14', 'A block of ice melts', 'Block 3.1: Rates']])
  expect(lines(doc, '', 'H')![0]).toEqual(['01-12', 'Review', 'exam: 10:15'])
  // Not one of the blocks it names, no block known, or only one block named: nothing is left out.
  for (const other of ['B', '', '3']) expect(lines(doc, '', other)).toEqual(lines(doc))
  expect(lines('Jan 12\nG Block exam: 9:00\nJan 14\nLab\n', '', 'G')![0]).toEqual(['01-12', 'G Block exam: 9:00'])
})
test('a day whose date stands behind the name of the block', () => {
  const deck = 'AD Block: Jan 12\nE Blocks: Jan 13\nSonnets\nA/D Blocks: Jan 14\nE Block: Jan 15\nEssay draft\n'
  expect(lines(deck, '', 'E')).toEqual([['01-13', 'Sonnets'], ['01-15', 'Essay draft']])
  expect(lines(deck, '', 'D')).toEqual([['01-12', 'Sonnets'], ['01-14', 'Essay draft']])
})
test.each([['\t'], [',']])('lines for one block in the cells of a table (%j)', (mark) => {
  const sheet = [['Date', 'Class', 'Homework'], ['Jan 12', '"G Block exam: 9:00\nH Block exam: 10:15"', 'Read 1'], ['Jan 14', 'H Block presents', 'Read 2'], ['Jan 18', 'Lab', 'Read 3']].map((r) => r.join(mark)).join('\n')
  expect(lines(sheet, '', 'G')).toEqual([['01-12', 'Class: exam: 9:00', 'HW: Read 1'], ['01-14', 'HW: Read 2'], ['01-18', 'Class: Lab', 'HW: Read 3']])
  expect(lines(sheet)![0]).toEqual(['01-12', 'Class: G Block exam: 9:00', 'H Block exam: 10:15', 'HW: Read 1'])
})
test('dates written above a table reach the model too, and the names of its columns do not', () => {
  const sheet = ['Room 4, office hours on request', 'Coming up: model due Jan 20, poster on Feb 3', 'Key\tTest\tNo school', 'Date\tClass\tHomework', 'Jan 12\tRates\tRead 1', 'Jan 14\tLab\tRead 2', 'Jan 18\tKites\tRead 3'].join('\n')
  expect(cut(sheet).text.split('\n').slice(0, 5)).toEqual(['# Top of the plan', '1 Coming up: model due Jan 20', '2 poster on Feb 3', '# Tue 1/12', '3 Class: Rates'])
})
test('a test named in the date cell is not lost', () => {
  expect(lines('Date\tClass\nJan 12\tRates\nJan 14 Test\tUnit 3\nJan 18 (A)\tKites')).toEqual([['01-12', 'Class: Rates'], ['01-14', 'Test', 'Class: Unit 3'], ['01-18', 'Class: Kites']])
})
test('homework from the last class before a holiday is sent however long the holiday is', () => {
  const plan = readPlan('Dec 11\nReview\nDec 18\nRead poem 1 for next class\nJan 14\nRates\n')!
  expect(brief(plan, 0, 9000).days.map((d) => isoOf(d.day).slice(5))).toEqual(['12-18', '01-14'])
  expect(brief(readPlan('Dec 11\nReview\nDec 18\nRead poem 1\n')!, 0, 9000).days).toEqual([])
})
test('a short homework line is work, and "Homework:" alone starts the list under it', () => {
  expect(lines('Jan 12\nRates\nHomework: Study.\nJan 14\nLab\nHomework: WS 12\nJan 18\nKites\nHomework: none\nJan 20\nReview\nHomework:\nRead pp. 4-9\nJan 22\nTest\nHomework: No homework\nJan 25\nMaps\nHW - n/a\n'))
    .toEqual([['01-12', 'Rates', 'Homework: Study.'], ['01-14', 'Lab', 'Homework: WS 12'], ['01-18', 'Kites'], ['01-20', 'Review', '--', 'Read pp. 4-9'], ['01-22', 'Test'], ['01-25', 'Maps']])
})
test('an essay or a recording given as homework is due at the next class, not on the day it is given', () => {
  const found = (text: string, answer: string) => takeLabels(answer, cut(text)).map((x) => [isoOf(x.day).slice(5), x.title])
  expect(found('Jan 12\nTreaties\nHomework: write your opening statement.\nJan 14\nDebate day, posters on show\nJan 18\nVotes\n', 'P|2|Write opening statement\nP|3|Posters on show')).toEqual([['01-14', 'Write opening statement'], ['01-14', 'Posters on show']])
  expect(found('Date\tClass\tHomework (for next lesson)\nJan 12\tVowels\tRecord dialogue 2\nJan 14\tTones\tDiary, due Jan 25\nJan 18\tDrills\tStudy\nJan 20\tPlay', 'P|2|Record dialogue 2\nP|4|Diary\nH|6|Study')).toEqual([['01-14', 'Record dialogue 2'], ['01-20', 'Study'], ['01-25', 'Diary']])
})
test('homework the model did not name is shown to check', () => {
  const sheet = 'Date\tClass\tHomework\nJan 12\tRates\tRead p. 4\nJan 14\tLab\tSet 3 (graphs)\nJan 18\tKites\tPractice set:\nJan 20\tReview\tStudy for the quiz\nJan 22\tQuiz 1\tQuiz 2 is on Jan 27\nJan 27\tQuiz 2'
  const found = (answer: string) => takeLabels(answer, cut(sheet)).map((x) => [isoOf(x.day).slice(5), x.kind, x.title, !!x.check])
  expect(found('H|2|Read p. 4\nH|8|Study for the quiz\nT|9|Quiz 1\nT|10|Quiz 2\nT|11|Quiz 2')).toEqual([['01-14', 'homework', 'Read p. 4', false], ['01-18', 'homework', 'Set 3 (graphs)', true], ['01-22', 'homework', 'Study for the quiz', false], ['01-22', 'test', 'Quiz 1', false], ['01-27', 'test', 'Quiz 2', false]])
  // A model that says nothing still loses nothing the plan calls homework.
  expect(found('NONE').map(([day, kind]) => `${day} ${kind}`)).toEqual(['01-14 homework', '01-18 homework', '01-22 test', '01-22 homework', '01-27 test'])
})
test('each piece of work on a line gets the date of its own part', () => {
  const on = (line: string, answer: string) => takeLabels(answer, cut(`Jan 12\nRates\nHomework: ${line}\nJan 14\nLab\nJan 18\nMaps\n`)).map((x) => [isoOf(x.day).slice(5), x.title])
  expect(on('Problem set 3; lab report due Jan 20', 'H|2|Problem set 3\nP|2|Lab report')).toEqual([['01-14', 'Problem set 3'], ['01-20', 'Lab report']])
  expect(on('Read ch. 3. Essay due Friday', 'H|2|Read ch. 3\nP|2|Essay')).toEqual([['01-14', 'Read ch. 3'], ['01-15', 'Essay']])
  expect(on('Quiz on Friday. Read ch. 4', 'T|2|Quiz\nH|2|Read ch. 4')).toEqual([['01-14', 'Read ch. 4'], ['01-15', 'Quiz']])
  expect(on('read ch. 3; read ch. 4 by Friday', 'H|2|Read ch. 3\nH|2|Read ch. 4')).toEqual([['01-14', 'Read ch. 3'], ['01-15', 'Read ch. 4']])
  // One date for the whole line, in front of it or behind it.
  expect(on('due Friday: read ch. 4; worksheet 5', 'H|2|Read ch. 4\nH|2|Worksheet 5')).toEqual([['01-15', 'Read ch. 4'], ['01-15', 'Worksheet 5']])
  expect(on('read ch. 3 and write a summary, due Jan 20', 'H|2|Read ch. 3\nH|2|Write a summary')).toEqual([['01-20', 'Read ch. 3'], ['01-20', 'Write a summary']])
  expect(on('Essay on Hamlet. Due Friday.', 'P|2|Essay on Hamlet')).toEqual([['01-15', 'Essay on Hamlet']])
  expect(on('Vocab test on U.S. History Friday', 'T|2|Vocab test')).toEqual([['01-15', 'Vocab test']])
  const sheet = 'Lesson\tDate\tClass\tHomework\tHomework Due\n1\tJan 12\tRates\tRead 1; Set 2\tLesson 3\n2\tJan 14\tLab\t\t\n3\tJan 18\tMaps\t\t'
  expect(takeLabels('H|2|Read 1\nH|2|Set 2', cut(sheet)).map((x) => [isoOf(x.day).slice(5), x.title])).toEqual([['01-18', 'Read 1'], ['01-18', 'Set 2']])
})
test('homework written for one block', () => {
  const doc = 'Jan 12\nTreaties\nHomework G Block: write a speech\nHomework (H Block): write notes\nJan 14\nDebate\n'
  expect(lines(doc, '', 'G')).toEqual([['01-12', 'Treaties', 'Homework: write a speech'], ['01-14', 'Debate']])
  expect(lines(doc, '', 'H')![0]).toEqual(['01-12', 'Treaties', 'Homework: write notes'])
  expect(lines(doc)![0]).toHaveLength(4)
})
test('a paste with a very long word in it does not freeze the page, and addresses still go', () => {
  const start = performance.now()
  for (const word of ['@'.repeat(3000), 'a'.repeat(60_000), '1/'.repeat(30_000)]) readPlan(`Jan 12\nRates\n${word}\n`)
  expect(performance.now() - start).toBeLessThan(3_000) // about 0.4 s alone, many seconds when a pattern freezes
  expect(lines('Jan 12\nAsk a.lee+help@mail.school.example, or (b_2@x.org) first\n')).toEqual([['01-12', 'Ask , or ) first']])
})
test('a label with nothing behind it is no test', () => {
  const found = (text: string) => takeLabels('NONE', cut(text)).map((x) => x.title)
  expect(found('Jan 12\nTest / Due: NA\nJan 14\nQuiz / Deadline: none\nJan 15\nQuiz / Test:\nJan 18\nTest: -\n')).toEqual([])
  expect(found('Jan 12\nQuiz / Deadline: Quiz 3.1\nJan 14\nUnit 4 Test:\nChapters 3 and 4\n')).toEqual(['Quiz / Deadline: Quiz 3.1', 'Unit 4 Test:'])
})
test('homework due "Lesson 51" is due after the class that gives it, also when the teacher used the number twice', () => {
  const rows = [['50', 'Jan 5', 'Rent', 'Read 1', 'Lesson 51'], ['51', 'Jan 7', 'Wages', 'Read 2', 'Lesson 52'], ['52', 'Jan 11', 'Review', 'Read 3', 'Lesson 50'], ['50', 'Jan 13', 'Trade', 'Read 4', 'Lesson 51'], ['51', 'Jan 15', 'Tariffs', 'Read 5', 'Lesson 51'], ['52', 'Jan 19', 'Quotas', '', '']]
  const lines = (list: string[][]) => readPlan([['Lesson', 'Date', 'Topics', 'Homework', 'Homework Due'], ...list].map((r) => r.join('\t')).join('\n'))!.days.flatMap((d) => d.lines.filter((l) => l.startsWith('HW')))
  // Read 5 is due at a lesson that never comes, so the reader falls back to the next class.
  expect(lines(rows)).toEqual(['HW: Read 1 (due 1/7)', 'HW: Read 2 (due 1/11)', 'HW: Read 3 (due 1/13)', 'HW: Read 4 (due 1/15)', 'HW: Read 5'])
  expect(lines([...rows].reverse()).sort()).toEqual(lines(rows).sort())
})
test('a lesson with a row for each block is due on the date of this block', () => {
  const sheet = [['Lesson', 'B Block', 'E Block', 'Topics', 'Homework', 'Homework Due'], ['6', 'Jan 5', 'Jan 6', 'Rent', 'Read 1', 'Lesson 7'], ['7B', 'Jan 8', '', 'Wages', 'Read 2', 'Lesson 8'], ['7E', '', 'Jan 12', 'Wages', 'Read 2', 'Lesson 8'], ['8', 'Jan 13', 'Jan 14', 'Trade', '', '']].map((r) => r.join('\t')).join('\n')
  const of = (block: string) => readPlan(sheet, block)!.days.map((d) => [isoOf(d.day).slice(5), ...d.lines])
  expect(of('B Block')).toEqual([['01-05', 'Topics: Rent', 'HW: Read 1 (due 1/8)'], ['01-08', 'Topics: Wages', 'HW: Read 2 (due 1/13)'], ['01-13', 'Topics: Trade']])
  expect(of('E Block')).toEqual([['01-06', 'Topics: Rent', 'HW: Read 1 (due 1/12)'], ['01-12', 'Topics: Wages', 'HW: Read 2 (due 1/14)'], ['01-14', 'Topics: Trade']])
})
test('homework that comes back before every test is kept, and a line most classes have is not', () => {
  const text = Array.from({ length: 28 }, (_, i) => `Jan ${i + 1}\nTopic ${i + 1}\n${i % 5 ? '' : 'Study\n'}${i % 3 ? '' : 'Quiet reading\n'}`).join(''), lines = readPlan(text)!.days.flatMap((d) => d.lines)
  expect([lines.filter((l) => l === 'Study').length, lines.filter((l) => l === 'Quiet reading').length]).toEqual([6, 0])
})
test('a class is named by every line of its topic cell, and never by its homework', () => {
  const sheet = [['Date', 'Links', 'Topics and Work', 'Homework', 'Extra Help'], ['Jan 12', 'Page 9', '"No Quiz\n2.1 Rent\nQuiz (S): wages\n2.2 Prices: floors"', 'Read 1', 'Room 5: noon'], ['Jan 14', 'Mock trial', '', 'Read 2', ''], ['Jan 15', '', '', 'Read 3', '']].map((r) => r.join('\t')).join('\n'), plan = readPlan(sheet)!
  expect([1, 3, 4].map((day) => lessonOf(plan, day))).toEqual(['2.1 Rent · 2.2 Prices: floors', 'Mock trial', null])
})
test('a description under a topic is left out of the class name, and only numbered topics join it', () => {
  const sheet = [['Date', 'Topics', 'Homework'], ['Jan 12', 'No Quiz\n3.3 Rent\nWe look at who pays.\n4.5 Rates', 'Read 1'], ['Jan 14', 'Mock trial\nBring the roles.', 'Read 2'], ['Jan 15', 'Trade', 'Read 3']].map((r) => r.map((c) => `"${c}"`).join('\t')).join('\n'), plan = readPlan(sheet)!
  expect([1, 3].map((day) => lessonOf(plan, day))).toEqual(['3.3 Rent · 4.5 Rates', 'Mock trial'])
})
test('in a pasted document a class is named by one line, so homework is not in its name', () => {
  expect(lessonOf(readPlan('Jan 12\nTopic: Quiz 3.1\nHW: WS 12\n')!, 1)).toBe('Quiz 3.1')
})
const exams = (cell: string) => [['Date', 'Topics', 'Homework'], ['Mar 1', 'Rent', 'Read 1'], ['Mar 3', 'Wages', 'Read 2'], ['Mar 5', 'Trade', 'Read 3'], [cell, '', ''], ['Mar 22', 'Quotas', 'Read 4']].map((r) => r.map((c) => `"${c}"`).join('\t')).join('\n')
test('an exam period written in the date column is sent, and each named exam is offered on its date', () => {
  const text = exams('Mar 8-12 Mock exams\nMusic theory on Tue Mar 9\nLatin on Fri Mar 12\nThe others read in the library')
  expect(cut(text).text).toContain('The others read in the library')
  const tests = (plan: string) => takeLabels('NONE', cut(plan)).filter((x) => x.kind === 'test').map((x) => [isoOf(x.day).slice(5), x.title])
  expect(tests(text)).toEqual([['03-08', 'Mar 8-12 Mock exams'], ['03-09', 'Exam: Music theory on Tue Mar 9'], ['03-12', 'Exam: Latin on Fri Mar 12']])
  expect(tests(exams('Mar 15 - 19 Second exam sitting')).map(([day]) => day)).toEqual(['03-15'])
})
test('a note that only mentions a date is not a class day', () => {
  for (const note of ['Mar 10: the blue rows are review for exams', 'Mar 8-12 spirit week, wear your house colour', 'Exams are Mar 8-12', '2027-03-10: the list of exams is posted']) expect(readPlan(exams(note))!.days.map((d) => isoOf(d.day).slice(5)), note).toEqual(['03-01', '03-03', '03-05', '03-22'])
})
test('"Sun" and "Sat" are weekdays only where a date is announced', () => {
  const day = (line: string) => takeLabels('H|1|work', cut(`Jan 12\n${line}\nJan 14\nLab\n`))[0].day
  expect(['work on The Sun', 'SAT practice work', 'work, we sat down'].map(day)).toEqual([3, 3, 3])
  expect(['work due Sun', 'work by Sat', 'work (Sun)', 'work, Sat', 'work due: Sun', 'work Sunday', 'work Fri'].map(day)).toEqual([6, 5, 6, 5, 6, 6, 4])
})
test('a project named in one class after another is one item, on the first of them', () => {
  const text = 'Jan 12\nPoster talks\nJan 14\nPoster talks\nJan 15\nPoster talks\nJan 19\nLab report\nJan 21\nRates\nJan 22\nLab report\n'
  expect(found(text, 'P|1|Poster talks\nP|2|Poster talks\nP|3|Poster talks\nP|4|Lab report\nP|6|Lab report')).toEqual([['project', '2027-01-12', 'Poster talks'], ['project', '2027-01-19', 'Lab report'], ['project', '2027-01-22', 'Lab report']])
  expect(found('Jan 12\nRead on\nJan 14\nRead on\nJan 15\nLab\n', 'H|1|Read on\nH|2|Read on')).toHaveLength(2)
})
test('homework given before a day without school is due at the next class with school', () => {
  for (const off of ['No School', 'No class today', 'No classes', 'Holiday', 'Founders Day - No School']) {
    const text = `Jan 12\nRead page 4\nJan 14\n${off}\nJan 15\nLab\n`
    expect(found(text, 'H|1|Read page 4'), off).toEqual([['homework', '2027-01-15', 'Read page 4']])
    expect(cut(text).text, off).toContain(off)
  }
  expect(found('Jan 12\nRead page 4\nJan 14\nQuiz, no class on Friday\nJan 19\nLab\n', 'H|1|Read page 4')[0][1]).toBe('2027-01-14')
  const sheet = [['Date', 'Topics', 'Homework'], ['Jan 12', 'Rent', 'Read 1'], ['Jan 14', 'No School', ''], ['Jan 15', 'Trade', 'Read 3']].map((r) => r.join('\t')).join('\n')
  expect(readPlan(sheet)!.days[0].next).toBe(4)
})
const typo = (cell: string, before = 'Oct 8', after = 'Oct 14') => readPlan([['Date', 'Topics'], ['Oct 4', 'Rent'], ['Oct 6', 'Wages'], [before, 'Trade'], [cell, 'Tariffs'], [after, 'Quotas']].map((r) => r.join('\t')).join('\n'))!.days.map((d) => isoOf(d.day).slice(5))
test('a misspelt month between two readable dates is read', () => {
  for (const cell of ['Ovt 12', 'Ocr 12', 'Octo 12', 'Ot 12', 'Octobr 12']) expect(typo(cell), cell).toEqual(cell === 'Ot 12' ? ['10-04', '10-06', '10-08', '10-14'] : ['10-04', '10-06', '10-08', '10-12', '10-14'])
})
test('a word that is not a misspelt month, or a date outside its neighbours, is no class day', () => {
  for (const cell of ['Day 12', 'Week 12', 'Lab 3', 'Act 12', 'Ovt 20', 'Ovt 8']) expect(typo(cell), cell).toHaveLength(4)
  for (const [cell, a, b] of [['Day 12', 'May 10', 'May 14'], ['Set 12', 'Sep 10', 'Sep 14'], ['Map 12', 'Mar 10', 'Mar 14']]) expect(readPlan(`Date\tTopics\n${a}\tRent\n${a}\tWages\n${cell}\tTrade\n${b}\tQuotas\n`)!.days, cell).toHaveLength(2)
})
test('two names for one piece of work match, and two pieces with different numbers do not', () => {
  expect(alike('Vocab quiz', 'Quiz: vocab 5')).toBe(true)
  expect(alike('Lab 3 report', 'Lab 3 report due')).toBe(true)
  expect(alike('Read chapter 4', 'Read chapter 5')).toBe(false)
  expect(alike('Essay outline', 'Unit test')).toBe(false)
})

// A date and a note under it share one cell.
const noted = (...cells: string[]) => [['Date', 'Topics', 'Homework'], ...cells.map((c, i) => [c, `Pond ${i}`, `Page ${i}`])].map((r) => r.map((c) => `"${c}"`).join('\t')).join('\n')
const notedDays = (text: string) => readPlan(text)!.days.map((d) => isoOf(d.day).slice(5))
const under = 'Bring your lantern and the green folder'
test('a date cell with a note under the date is a class day, the first one too', () => {
  expect(notedDays(noted(`Jan 12\n${under}`, 'Jan 14', 'Jan 15', `Tue Jan 19\n${under}`, 'Jan 21'))).toEqual(['01-12', '01-14', '01-15', '01-19', '01-21'])
})
test('a note with a no-school word leaves the cell as it was read before', () => {
  expect(notedDays(noted('Jan 12', 'Jan 14', 'Jan 15', 'Jan 19\nNo school, the whole building rests', 'Jan 21'))).toEqual(['01-12', '01-14', '01-15', '01-21'])
})
test('a test named under the date is offered, and a test schedule under a date is not', () => {
  const tests = (note: string) => takeLabels('NONE', cut(noted('Jan 12', 'Jan 14', 'Jan 15', `Jan 19\n${note}`, 'Jan 21'))).filter((x) => x.kind === 'test').map((x) => [isoOf(x.day).slice(5), x.title])
  expect(tests('Kite quiz in the long hall after lunch')).toEqual([['01-19', 'Kite quiz in the long hall after lunch']])
  expect(tests('Quiz Schedule for every table is posted')).toEqual([])
  expect(notedDays(noted('Jan 12', 'Jan 14', 'Jan 15', 'Jan 19\nQuiz Schedule for every table is posted', 'Jan 21'))).toContain('01-19')
})
test('a row with only a unit title is not taken as the column names', () => {
  const text = ['Date | Lesson | Home', 'Rivers | | ', 'Jan 12 | Deltas | page 1', 'Jan 14 | Floods | page 2', 'Jan 15 | Dams | page 3'].map((r) => r.split('|').map((c) => c.trim()).join('\t')).join('\n')
  expect(readPlan(text)!.days[0].lines).toContain('Home: page 1')
})
test('a plan that has ended sends none of its old top lines', () => {
  const text = ['Garden quiz: Tuesday 1 December', ...[['Date', 'Topics'], ['Nov 12', 'Seeds'], ['Nov 17', 'Soil'], ['Nov 19', 'Rain']].map((r) => r.join('\t'))].join('\n')
  const sent = (today: string) => brief(readPlan(text)!, dayOf(today), PLAN_INPUT).text
  expect(sent('2026-12-05')).toContain('Garden quiz')
  expect(sent('2026-12-25')).toBe('')
})
test('going over an exam is no test', () => {
  const offered = (line: string) => takeLabels('NONE', cut(`Jan 12\n${line}\nJan 14\nLab\n`)).map((x) => x.kind)
  for (const verb of ['Go over', 'Going over', 'Go through', 'Going through']) expect(offered(`${verb} the exam booklets`), verb).toEqual([])
  expect(offered('Hand in the exam booklets')).toEqual(['test'])
})

const table = (...rows: string[]) => ['Date\tLesson', ...rows].join('\n')
const RIVERS = ['Jan 11\tRivers', 'Jan 13\tLakes', 'Jan 15\tHills']
const unreadOf = (text: string) => readPlan(text)!.unread.map((d) => isoOf(d))

test('a row whose date was not taken as a class is listed, once and in order', () => {
  const text = table(...RIVERS, 'Jan 20 walk along the harbour wall\tBoats', 'Jan 18 visit to the pottery studio\tClay', 'Jan 20 packing up the pottery wheels\tNets')
  expect(readPlan(text)!.days).toHaveLength(3)
  expect(unreadOf(text)).toEqual(['2027-01-18', '2027-01-20'])
})

test('a day off, a row with nothing else and a date that is a class anyway are not listed', () => {
  expect(unreadOf(table(...RIVERS, 'Jan 18 no school while the roof is repaired\tStay home', 'Jan 19 walk along the harbour wall\t', 'Jan 13 visit to the pottery studio\tClay'))).toEqual([])
})

test('only tables list unread dates', () => {
  expect(unreadOf('Jan 11\nRivers\nJan 13\nLakes\nJan 15 walk along the harbour wall\nBoats')).toEqual([])
})
