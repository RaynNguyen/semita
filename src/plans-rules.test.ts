import { expect, test } from 'vitest'
import { isoOf } from './data'
import { brief, readPlan, takeLabels, upTo } from './plans'

const days = (text: string) => readPlan(text)!.days.map((d) => isoOf(d.day).slice(5))
const sheet = (rows: string[][]) => rows.map((r) => r.map((c) => `"${c}"`).join('\t')).join('\n')
const table = [['Jan 12', 'Rent'], ['Jan 14', 'Wages'], ['Jan 15', 'Trade']]

test('a weekday with a dot in brackets behind a date is stepped over', () => {
  expect(days('Jan 13 (Wed.): Review\nJan 14\nLab\n')).toEqual(['01-13', '01-14'])
})
test('one number over 12 on each side does not turn the dates round', () => {
  expect(days('1/12/27\nRates\n1/14/27\nRubric 15/10/25 points\n')).toEqual(['01-12', '01-14'])
})
test('the rows above a table are passed on line by line, without the column names', () => {
  expect(readPlan(sheet([['Poster due Jan 27\nLab due Jan 28'], ['Date', 'Topics since Jan 5'], ...table]))!.top).toEqual(['Poster due Jan 27', 'Lab due Jan 28'])
})
test('a line for another block above a table is left out', () => {
  const text = sheet([['B Block: fair Jan 20'], ['D Block: fair Jan 21'], ['Date', 'Topics'], ...table])
  expect(readPlan(text, '', 'D')!.top.filter(Boolean)).toEqual(['fair Jan 21'])
})
test('a quiz about something that starts like "n/a" or with a dash is still a test', () => {
  const items = takeLabels('NONE', brief(readPlan('Jan 12\nQuiz: Nationalism\nJan 14\nQuiz: - chapter 5\n')!, 0, 9000))
  expect(items.map((x) => x.title)).toEqual(['Quiz: Nationalism', 'Quiz: - chapter 5'])
})

const items = (text: string, answer = 'NONE') => takeLabels(answer, brief(readPlan(text)!, 0, 9000)).map((x) => [isoOf(x.day).slice(5), x.title, ...(x.check ? [x.check === 'date' ? 'date' : 'check'] : [])])
test('a table with no column names has nothing above it', () => {
  expect(readPlan(sheet([['Jan 12', 'Rent', 'Essay due Jan 19'], ['Jan 14', 'Wages', ''], ['Jan 15', 'Trade', '']]))!.top).toEqual([])
})
test('a line that names two blocks stays for both of them and goes for the others', () => {
  const text = 'Jan 12\nC Block & D Block: Unit quiz\nG Block exam 9:00, H Block exam 10:00\nJan 14\nD Block, F Block: Lab\n', own = (block: string) => readPlan(text, '', block)!.days.map((d) => d.lines)
  expect(own('D')).toEqual([['C Block & D Block: Unit quiz'], ['D Block, F Block: Lab']])
  expect(own('H')).toEqual([['G Block exam 9:00, H Block exam 10:00'], []])
  expect(own('F')).toEqual([[], ['D Block, F Block: Lab']])
})
test('a test is not lost to an empty label behind it', () => {
  for (const line of ['Unit 2 Test - HW: none', 'Quiz on ch 4. Materials: none', 'Test on ch 3/4, topics:', 'Quiz:']) expect(items(`Jan 12\n${line}\nJan 14\nLab\n`), line).toHaveLength(1)
  expect(items('Jan 12\nTest / Due: NA\nTest / Quiz:\nTest: -\nExams: none.\nJan 14\nLab\n')).toEqual([])
})
test('a test named in the cell of the date keeps its class, a note does not become one', () => {
  expect(days(sheet([['Date', 'Topics'], ...table, ['Jan 19 - Midterm Exam', ''], ['Jan 21 Chapter 5 quiz', 'Maps'], ['Jan 22: bring the list of exam rooms', 'x']]))).toEqual(['01-12', '01-14', '01-15', '01-19', '01-21'])
})
test('a list of tests above the table keeps each name with its date', () => {
  const text = sheet([['Assessments', ''], ['Unit 1 Test', 'Jan 20'], ['Listening check', 'Feb 3'], ['Date', 'Topics'], ...table])
  expect(readPlan(text)!.top).toEqual(['Assessments', 'Unit 1 Test Jan 20', 'Listening check Feb 3'])
  expect(items(text)).toEqual([['01-20', 'Unit 1 Test Jan 20', 'check']])
})
test('"Jan 16 SAT" is the exam, not a class on a Saturday', () => {
  expect(days('Jan 12\nRent\nHomework: read 4\nJan 16 SAT\nJan 19\nLab\n')).toEqual(['01-12', '01-19'])
  expect(days('Jan 12\nRent\nJan 16 Sat\nFair\n')).toEqual(['01-12', '01-16'])
})
test('homework due at a class more than four weeks away is a guess', () => {
  expect(items('Jan 12\nRent\nHomework: read chapter 9\nMay 20\nFinal talks\n', 'H|2|Read chapter 9')).toEqual([['05-20', 'Read chapter 9', 'date']])
  expect(items('Jan 12\nRent\nHomework: read chapter 9\nFeb 2\nLab\n', 'H|2|Read chapter 9')).toEqual([['02-02', 'Read chapter 9']])
})
test('three numbers that are no date stay as they are', () => {
  expect(readPlan('Jan 12\nProblems 13/14/15\n')!.days[0].lines).toEqual(['Problems 13/14/15'])
})
test.each([
  ['12-Jan', '14-Jan', '15-Jan'], ['12-Jan-27', '14-Jan-27', '15-Jan-27'], ['12-Jan-2027', '14-Jan-2027', '15-Jan-2027'], ['Tue 12-Jan', 'Thu 14-Jan', 'Fri 15-Jan'], ['Tuesday, January 12, 2027', 'Thursday, January 14, 2027', 'Friday, January 15, 2027'],
  ['2027-01-12', '2027-01-14', '2027-01-15'], ['2027/1/12', '2027/01/14', '2027/01/15'], ['01/12/2027', '01/14/2027', '01/15/2027'], ['1-12-2027', '1-14-2027', '1-15-2027'], ['12.1.2027', '14.1.2027', '15.1.2027'], ['12.01.27', '14.01.27', '15.01.27'], ['12-01-27', '14-01-27', '15-01-27'],
])('dates written as %s', (a, b, c) => {
  for (const text of [sheet([['Date', 'Topics'], [a, 'Rent'], [b, 'Wages'], [c, 'Trade']]), `${a}\nRent\n${b}\nWages\n${c}\nTrade\n`, `${a}: Rent\n${b}: Wages\n${c}: Trade\n`]) expect(days(text), text).toEqual(['01-12', '01-14', '01-15'])
})
test('page ranges and section numbers are no dates', () => {
  for (const line of ['Read pp. 12-14', 'Sections 3.1.4 and 3.2', 'Problems 1-12, 14-27', 'Lesson 4-1-2', 'Read 12-14 by Jan 20', 'May-June review']) expect(readPlan(`Jan 12\nRent\n${line}\nJan 14\nLab\n`)!.days[0].lines, line).toEqual(['Rent', line])
})
// Every second Tuesday or so of a school year that is read near its end, or at its start: today is Jan 11, 2027.
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const year = (from: string, to: string) => { const out: string[] = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 14 * 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out }
test.each([['read near its end', '2026-04-14', '2027-02-23'], ['read in its first weeks', '2026-12-29', '2027-10-19'], ['over', '2026-04-07', '2026-12-15'], ['still to come', '2027-01-19', '2027-10-26']])('a plan of a whole school year, %s, is one year in its order', (_, from, to) => {
  const isos = year(from, to), name = (iso: string) => `${M[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`
  const doc = isos.map((iso, i) => `${name(iso)}\nTopic ${i}\nHomework: set ${i}, due ${name(new Date(Date.parse(iso) + 3 * 864e5).toISOString())}\n`).join(''), table = sheet([['Date', 'Topics', 'Homework'], ...isos.map((iso, i) => [name(iso), `Topic ${i}`, `Set ${i}`])])
  for (const text of [doc, table, `${name(isos.at(-3)!)}\nThis week\n${doc}`, sheet([['Date', 'Topics'], ...isos.map((iso) => [name(iso), 'x']).reverse()])]) expect(readPlan(text)!.days.map((d) => isoOf(d.day)), text.slice(0, 40)).toEqual(isos)
  const plan = readPlan(doc)!, all = brief(plan, plan.days[0].day, 1e6), found = takeLabels(all.lines.map((l, i) => (l.text.startsWith('Homework') ? `H|${i + 1}|${l.text.slice(10, 17)}` : '')).join('\n'), all)
  expect(found.map((x) => isoOf(x.day))).toEqual(isos.map((iso) => new Date(Date.parse(iso) + 3 * 864e5).toISOString().slice(0, 10)))
})
test('the years a plan writes decide which school year it is, and one old year typed in January does not', () => {
  const plan = (from: string, to: string, name: (y: string, m: string, d: string) => string, slip = -1) => { const isos = year(from, to); return { isos, text: isos.map((iso, i) => { const [y, m, d] = iso.split('-'); return `${name(i === slip ? String(+y - 1) : y, String(+m), String(+d))}\nTopic ${i}\n` }).join('') } }
  for (const name of [(y: string, m: string, d: string) => `${m}/${d}/${y}`, (y: string, m: string, d: string) => `${M[+m - 1]} ${d}, ${y}`, (y: string, m: string, d: string) => `${d}-${M[+m - 1]}-${y.slice(2)}`, (y: string, m: string, d: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`]) {
    // Last year's plan is still on the teacher's page: all of it is over.
    for (const [from, to] of [['2025-08-18', '2026-06-01'], ['2026-08-17', '2027-05-31'], ['2027-08-16', '2028-05-29']]) { const { isos, text } = plan(from, to, name); expect(readPlan(text)!.days.map((d) => isoOf(d.day)), text.slice(0, 12)).toEqual(isos) }
    const { isos, text } = plan('2027-01-05', '2027-06-01', name, 1); expect(readPlan(text)!.days.map((d) => isoOf(d.day)), text.slice(0, 12)).toEqual(isos)
  }
})
test('a day that is headed with the date and another block is left out too', () => {
  const text = 'Jan 11 (F Block)\nFilm\nJan 12 - D Block\nRates\nJan 13 (F Block)\nRates quiz today\nJan 14 - D Block: Supply\n'
  expect(readPlan(text, '', 'D')!.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-12', '01-14'])
  expect(readPlan(text)!.days.map((d) => d.lines[0])).toEqual(['(F Block)', 'D Block', '(F Block)', 'D Block: Supply'])
  // Two dates on top of each other share what stands below them.
  expect(readPlan('Jan 11 (F Block)\nJan 12 (D Block)\nSonnets\nJan 13 (F Block)\nEssay\n', '', 'D')!.days.map((d) => d.lines)).toEqual([['Sonnets']])
})
test('one day longer than the AI takes is read as far as it goes', () => {
  const text = `Jan 12\n${Array.from({ length: 150 }, (_, i) => `Question ${i} of the long list that the teacher pasted under one day`).join('\n')}\nJan 14\nHomework: read\n`, part = brief(readPlan(text)!, 0, 9000)
  expect(part.cut).toBe(true)
  expect(part.text.length).toBeGreaterThan(8800); expect(part.text.length).toBeLessThanOrEqual(9000)
  expect(part.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-12'])
})
test('the second date of a cell counts in a sheet too', () => {
  const text = sheet([['Date', 'Topics', 'Homework'], ['Jan 11/12', 'Rent', 'Set 1'], ['Jan 13/14', 'Wages', 'Set 2'], ['Jan 15/19', 'Trade', '']])
  expect(readPlan(text)!.two).toBe(true)
  expect(readPlan(text, '2')!.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-12', '01-14', '01-19'])
})
test('a day of another block is left out with everything under it', () => {
  const text = 'F Block Mon Jan 11\nFilm\nD Block Tue Jan 12\nRates\nF Block Wed Jan 13\nRates quiz today\nD Block Thu Jan 14\nSupply\n', of = (block: string) => { const p = readPlan(text, '', block)!; return [p.top, ...p.days.map((d) => [isoOf(d.day).slice(5), ...d.lines])] }
  expect(of('D')).toEqual([[], ['01-12', 'Rates'], ['01-14', 'Supply']])
  expect(of('F')).toEqual([[], ['01-11', 'Film'], ['01-13', 'Rates quiz today']])
})
test('a column or an exam of another block is left out', () => {
  const text = sheet([['Date', 'D Block', 'F Block'], ['Jan 12', 'Rent quiz', 'Film test'], ['Jan 14', 'Wages', 'Stage'], ['Jan 15', 'Trade', 'Light'], ['Mar 8-12 Exams\nF Block: exam on Mar 9\nD Block: exam on Mar 10', '', '']])
  expect(readPlan(text, '', 'D')!.days.map((d) => d.lines)).toEqual([['D Block: Rent quiz'], ['D Block: Wages'], ['D Block: Trade'], ['Mar 8-12 Exams', 'exam on Mar 10']])
  expect(readPlan(text)!.days[0].lines).toEqual(['D Block: Rent quiz', 'F Block: Film test'])
})
test('when the AI stopped in the middle of its answer, the days from there on count as not read', () => {
  const part = brief(readPlan('Room 4, model due Jan 20\nJan 11\nRent\nHomework: set 1\nJan 13\nWages\nHomework: set 2\nJan 15\nHomework: set 3\nHomework: set 4\nJan 18\nQuiz\n')!, 0, 9000), left = upTo(part, 'P|1|Model\nH|3|Set 1\nH|5|Set 2\nH|6|Set 3')
  expect(part.cut).toBe(false); expect(left.cut).toBe(true); expect(left.text).toBe(part.text)
  expect(left.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-11', '01-13'])
  expect(takeLabels('P|1|Model\nH|3|Set 1\nH|5|Set 2\nH|6|Set 3', left).map((x) => [isoOf(x.day).slice(5), x.title])).toEqual([['01-13', 'Set 1'], ['01-15', 'Set 2'], ['01-20', 'Model']])
})
test.each(['Monday, January 11', 'Monday, January 11th', 'January 11, 2027', 'Monday, January 11, 2027', 'Mon, Jan 11', 'Mon, 1/11', 'Mon, 11 Jan', '11 January, 2027', 'Mon., Jan. 11:', 'Monday, Jan 11: Rent'])('a document headed "%s" is no spreadsheet file', (style) => {
  const dates = [['Mon', 11], ['Wed', 13], ['Fri', 15], ['Mon', 18]] as const, full = { Mon: 'Monday', Wed: 'Wednesday', Fri: 'Friday' }
  const text = dates.map(([w, d], i) => `${style.replace('Monday', full[w]).replace('Mon', w).replace('11', String(d))}\n- notes ${i}, maps\nHomework: read page ${i + 10}\n`).join('\n')
  expect(readPlan(text)!.days.map((d) => [isoOf(d.day).slice(5), d.lines.slice(-2)])).toEqual(dates.map(([, d], i) => [`01-${d}`, [`notes ${i}, maps`, `Homework: read page ${i + 10}`]]))
})
const five = ['2027-01-05', '2027-01-08', '2027-01-12', '2027-01-15', '2027-02-02', '2027-02-05', '2027-03-09']
test.each<[string, (d: number, m: number) => string]>([['5/1', (d, m) => `${d}/${m}`], ['Tue 5/1', (d, m) => `Tue ${d}/${m}`], ['5/1:', (d, m) => `${d}/${m}: maps ${d}${m}`], ['5/1/27', (d, m) => `${d}/${m}/27`], ['05/01', (d, m) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`]])('a plan that writes the day first ("%s") is read that way', (_, write) => {
  const isos = five.map((iso) => [Number(iso.slice(8)), Number(iso.slice(5, 7))] as const), doc = isos.map(([d, m], i) => `${write(d, m)}\nTopic ${i}\nHomework: set ${i}\n`).join('')
  expect(readPlan(doc)!.days.map((d) => isoOf(d.day))).toEqual(five)
  expect(readPlan(sheet([['Date', 'Topics'], ...isos.map(([d, m], i) => [write(d, m).replace(/: .*/, ''), `Topic ${i}`])]))!.days.map((d) => isoOf(d.day))).toEqual(five)
})
test('a short date in a line follows the dates of the classes', () => {
  const due = (text: string, row: string) => { const b = brief(readPlan(text)!, 0, 9000); return takeLabels(row, b).map((x) => isoOf(x.day).slice(5)) }
  expect(due('12 Jan: maps. Ex 5E for 9/3\n15 Jan: rivers\n', 'H|1|Ex 5E')).toEqual(['03-09'])
  expect(due('Jan 12: maps. Ex 5E for 3/9\nJan 15: rivers\n', 'H|1|Ex 5E')).toEqual(['03-09'])
  // A mark such as 24/7 or 15/20 does not turn an American plan round.
  expect(due('1/12: maps, open 24/7. Ex 5E for 3/9\n1/15: rivers\n1/20: seas, 15/20 to pass\n', 'H|1|Ex 5E')).toEqual(['03-09'])
})
test('work due at the first class back is due at the next class', () => {
  const on = (line: string, row: string) => takeLabels(row, brief(readPlan(`Feb 4\n${line}\nFeb 15\nMaps\n`)!, 0, 9000)).map((x) => isoOf(x.day).slice(5))
  expect(on('We break for the holiday. Draft 1 of your story is due the first class back.', 'P|1|Draft 1')).toEqual(['02-15'])
  expect(on('Bring your model when we come back', 'P|1|Bring your model')).toEqual(['02-15'])
  expect(on('regression. hwk over the break: collect data for your project', 'P|1|Collect data for your project')).toEqual(['02-15'])
  expect(on('Project presentations, homework check', 'P|1|Project presentations')).toEqual(['02-04'])
})
test('a line of a homework cell that only says when it is due belongs to the line above', () => {
  const plan = readPlan(sheet([['Date', 'Theory / Practical', 'Homework'], ['Jan 12', 'Quiz', 'Muscle map\nF due 29 Jan / B due 27 Jan'], ['Jan 14', 'Lab', 'Read p. 4\nDue: Friday'], ['Jan 18', 'Bones', 'Read p. 5\ndue diligence notes']]))!
  expect(plan.days.map((d) => d.lines)).toEqual([['Theory: Quiz', 'HW: Muscle map F due 29 Jan / B due 27 Jan'], ['Theory: Lab', 'HW: Read p. 4 Due: Friday'], ['Theory: Bones', 'HW: Read p. 5', 'HW: due diligence notes']])
})
test('in a plan that writes the day first, both lines of a homework cell keep the date of "Lesson 3"', () => {
  const text = sheet([['Lesson', 'Date', 'Topics', 'Homework', 'Homework Due'], ['1', '12/1', 'Rent', 'Read 1\nSet 2', 'Lesson 3'], ['2', '15/1', 'Wages', '', ''], ['3', '9/2', 'Trade', '', '']]), b = brief(readPlan(text)!, 0, 9000)
  expect(b.lines.map((l) => l.text)).toEqual(['Topics: Rent', 'HW: Read 1 (due 9/2)', 'HW: Set 2 (due 9/2)', 'Topics: Wages', 'Topics: Trade'])
  expect(takeLabels('H|2|Read 1\nH|3|Set 2', b).map((x) => isoOf(x.day).slice(5))).toEqual(['02-09', '02-09'])
})
test('work for the holiday is due at the class after it', () => {
  const on = (line: string, row: string) => takeLabels(row, brief(readPlan(`Feb 3\n${line}\nFeb 17\nMaps\n`)!, 0, 9000)).map((x) => isoOf(x.day).slice(5))
  for (const when of ['Over the holiday', 'Over the winter break', 'over Lunar New Year', 'Over the long weekend']) expect(on(`${when}: watch a play and write a review`, 'P|1|Write a review'), when).toEqual(['02-17'])
  expect(on('Debate over the break clause', 'P|1|Debate over the break clause')).toEqual(['02-17'])
  expect(on('We go over the essay plans', 'P|1|Essay plans')).toEqual(['02-03'])
})
test('a line of a homework cell that goes on from the line above is one with it', () => {
  const plan = readPlan(sheet([['Date', 'Topics', 'Homework'], ['Jan 12', 'Rent', 'Build the circuit\nand send a picture'], ['Jan 14', 'Wages', 'Worksheet 3\n(both sides)'], ['Jan 18', 'Trade', 'Read 1\nAndean maps']]))!
  expect(plan.days.map((d) => d.lines.slice(1))).toEqual([['HW: Build the circuit and send a picture'], ['HW: Worksheet 3 (both sides)'], ['HW: Read 1', 'HW: Andean maps']])
})
const dayList = (text: string, block = '') => readPlan(text, '', block)?.days.map((d) => isoOf(d.day))
const dueOn = (text: string, answer: string, block = '') => takeLabels(answer, brief(readPlan(text, '', block)!, 0, 9000)).map((x) => [isoOf(x.day).slice(5), x.title])
test('a year inside a line, like that of an old exam, does not move the plan', () => {
  expect(dayList('Jan 11\nWarm up\nJan 13\nDo the released exam from May 5, 2026\nJan 15\nQuiz 2\n')).toEqual(['2027-01-11', '2027-01-13', '2027-01-15'])
  expect(dayList('We use the released exam from May 5, 2026.\nJan 11\nWarm up\nJan 13\nRates\n')).toEqual(['2027-01-11', '2027-01-13'])
  expect(dayList('Jan 11, 2026\nWarm up\nJan 13\nRates\nJan 15\nQuiz 2\n')).toEqual(['2026-01-11', '2026-01-13', '2026-01-15'])
})
test('a quiz on what was read over the holiday is on its own day', () => {
  expect(dueOn('Jan 11\nQuiz on what you read over the holiday\nJan 13\nRates\n', 'T|1|Quiz')).toEqual([['01-11', 'Quiz']])
  expect(dueOn('Jan 11\nRates\nQuiz next class\nJan 13\nLab\n', 'T|2|Quiz')).toEqual([['01-13', 'Quiz']])
})
test('one due date at the end of a line is for all the work in it', () => {
  const on = (line: string, ...words: string[]) => dueOn(`Jan 11\n${line}\nJan 13\nRates\nJan 20\nLab\n`, words.map((w) => `H|1|${w}`).join('\n')).map(([d]) => d)
  expect(on('Finish the lab; study vocab. Both due Jan 20', 'Finish the lab', 'Study vocab')).toEqual(['01-20', '01-20'])
  expect(on('Worksheet 4; reading log; due Jan 20', 'Worksheet 4', 'Reading log')).toEqual(['01-20', '01-20'])
  expect(on('Worksheet 4; essay due Jan 20', 'Worksheet 4', 'Essay')).toEqual(['01-13', '01-20'])
  expect(on('Read ch. 3 (due 1/14), quiz Fri. 1/15; bring calculator', 'Read ch. 3', 'Bring calculator')).toEqual(['01-13', '01-14'])
})
test('the order of day and month comes from the class dates, which are days apart', () => {
  const us = ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11']
  expect(dayList('1/4\nIntro\n1/6\nGroups of 2 may share\n1/8\nOnly 1 may use the scale\n1/11\nQuiz\n')).toEqual(us)
  expect(dayList('1/4\nIntro\n1/6\n15/10 bonus points\n1/8\nCells\n1/11\nQuiz\n')).toEqual(us)
  expect(dayList('Mon 4/1\nIntro\nWed 6/1\nPairs\nFri 8/1\nCells\nMon 11/1\nQuiz\n')).toEqual(us)
  expect(dayList('4 January\nIntro\n6 January\nEssay due 3/2\n8 January\nCells\n11 January\nQuiz\n')).toEqual(us)
  expect(dueOn('8 January\nCells\n11 January\nIntro\n13 January\nEssay due 3/2\n15 January\nLab\n', 'P|3|Essay')).toEqual([['02-03', 'Essay']])
})
test('one line for the spring in a plan for the autumn is the spring after it', () => {
  const autumn = Array.from({ length: 17 }, (_, i) => `${['Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Math.floor((i * 7 + 23) / 30.5)]} ${Math.floor((i * 7 + 23) % 30.5) + 1}\nTopic ${i}`)
  const all = dayList([...autumn, 'May 10\nAP Exam'].join('\n'))!
  expect(all.at(-1)).toBe('2027-05-10'); expect(all[0]).toBe('2026-08-24')
  expect(dayList([...autumn, 'May 10\nAP Exam'].reverse().map((d) => d).join('\n'))!.at(-1)).toBe('2027-05-10')
})
test('a block written in front of the date, or around it', () => {
  for (const text of ['Block D Mon Jan 11\nRent\nBlock F Tue Jan 12\nTax\nBlock D Wed Jan 13\nWages\n', 'D Block (Jan 11)\nRent\nF Block (Jan 12)\nTax\nD Block (Jan 13)\nWages\n', 'D Block: Jan 11\nRent\nF Block: Jan 12\nTax\nD Block: Jan 13\nWages\n']) {
    expect(readPlan(text, '', 'D')?.days.map((d) => [isoOf(d.day).slice(5), ...d.lines]), text).toEqual([['01-11', 'Rent'], ['01-13', 'Wages']])
    expect(dayList(text)?.length, text).toBe(3)
  }
})
test('in a plan with dates like 12.01. a page or a section is no date', () => {
  const plan = readPlan('12.01.\nHW: page 3.5.\n14.01.\nRead 4.2. and stop\nHW: plot the numbers, until 19.01.\n15.01.\nDNA\n')!
  expect(plan.days.map((d) => d.lines)).toEqual([['HW: page 3.5.'], ['Read 4.2. and stop', 'HW: plot the numbers, until 19 jan'], ['DNA']])
  expect(dueOn('Tue 5.1.\nA\nThu 7.1.\nRead\nTue 12.1.\nHW: poster, until 19.1.\nThu 14.1.\nB\n', 'H|2|Poster')).toEqual([['01-19', 'Poster']])
})
test('more days without school', () => {
  for (const off of ['Snow Day', 'February Break', 'Schools closed', 'Teacher Workday']) expect(dueOn(`Jan 14\nHW: read 4\nJan 18\n${off}\nJan 19\nIce\n`, 'H|1|Read 4'), off).toEqual([['01-19', 'Read 4']])
})
test('a week with one holiday in it is still a week of class, a break is not', () => {
  const weeks = (off: string) => readPlan(sheet([['Week of', 'Topic', 'Homework'], ['1/11', 'Ice', 'p. 4'], ['1/18', off, ''], ['1/25', 'Rain', 'p. 6'], ['2/1', 'Snow', 'p. 8']]))!.days[0].next
  expect(weeks('MLK Day')).toBe(7); expect(weeks('Winter Break')).toBe(14)
})
test('a column of what is done in class and at home is not a homework column', () => {
  const names = (name: string) => readPlan(sheet([['Date', name], ['Jan 12', 'Rent'], ['Jan 14', 'Wages'], ['Jan 15', 'Trade']]))!.days[0].lines[0]
  for (const name of ['Homework', 'HW due next class', 'Homework & Assignments', 'Homework/Due dates', 'Homework (Read for Next Class, and bring questions)']) expect(names(name), name).toBe('HW: Rent')
  for (const name of ['Lesson work / Homework', 'Topic and Homework', 'Classwork & HW']) expect(names(name), name).not.toMatch(/^HW/)
})
test('a page that mentions some dates is not a list of work, and a due date under its title belongs to it', () => {
  const page = Array.from({ length: 12 }, (_, i) => `Rule ${i}: be kind`).join('\n')
  expect(readPlan(`${page}\nThe fair is on Jan 20\nThe trip is on Jan 21\nThe play is on Jan 22\n`)).toBe(null)
  expect(dueOn('Lab report\nDue Jan 14 by 11:59pm\n20 pts\nCell poster\nDue Jan 19 at 11:59pm\n30 pts\nUnit 2 test\nDue Jan 20\n50 pts\n', 'P|1|Lab report\nP|2|Cell poster\nT|3|Unit 2 test')).toEqual([['01-14', 'Lab report'], ['01-19', 'Cell poster'], ['01-20', 'Unit 2 test']])
})
test('a quiz is not lost to a sheet about the same thing that is due that day', () => {
  const text = 'Jan 11\nColour code sheet, due Jan 13\nJan 13\nQuiz: Colour codes\n'
  expect(dueOn(text, 'P|1|Colour code sheet\nT|2|Quiz: Colour codes')).toEqual([['01-13', 'Colour code sheet'], ['01-13', 'Quiz: Colour codes']])
  // Named twice, once as a project and once as a test, it is one thing.
  expect(dueOn('Jan 11\nPoetry presentation, graded\nPresent your poetry\n', 'P|1|Poetry presentation\nT|2|Poetry presentation')).toEqual([['01-11', 'Poetry presentation']])
})
test('a section number is no date, a date with dots is', () => {
  for (const line of ['Read 2.3.26', 'Exercises 1.2.27', 'Do 3.4.27 problems']) {
    const plan = readPlan(`Jan 11\n${line}\nJan 13\nB\nJan 15\nC\nJan 20\nD\n`)!
    expect(plan.days[0].lines, line).toEqual([line])
    expect(takeLabels(`H|1|${line}`, brief(plan, 0, 9000)).map((x) => isoOf(x.day).slice(5)), line).toEqual(['01-13'])
  }
  for (const line of ['Essay due 20.1.27', 'Essay, due on 20.1.2027', 'Essay 20.01.27']) expect(dueOn(`Jan 11\n${line}\nJan 13\nB\n`, 'H|1|Essay'), line).toEqual([['01-20', 'Essay']])
  expect(readPlan('11.1.27\nA\n13.1.27\nQuiz 20.1.27\n15.1.27\nC\n')!.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-11', '01-13', '01-15'])
})
test('a class that only starts like a day off is a class', () => {
  const next = (line: string) => isoOf(readPlan(`Jan 11\nRead ch 1\nJan 13\n${line}\nJan 15\nC\n`)!.days[0].next!).slice(5)
  for (const line of ['No class discussion today', 'No class quiz today, essay workshop', 'No school supplies needed, just bring pencils', 'No class notes allowed on the test', 'No class, only lab', 'Holiday recipes presentation']) expect(next(line), line).toBe('01-13')
  for (const line of ['No class', 'No School - MLK Day', 'No school for students', 'No class (field trip)', 'No classes today', 'No school, teacher workday', 'Holiday', 'Holiday: Diwali', 'Holiday break', 'HOLIDAYS']) expect(next(line), line).toBe('01-15')
})
test('work for a whole week is due at its last class, a test at its first, both to be checked', () => {
  const text = 'Jan 11\nRates\nWorksheet seven (this week)\nUnit test (this week)\nEssay, due Jan 13 (this week)\nJan 13\nB\nJan 15\nC\nJan 18\nD\n'
  expect(takeLabels('H|2|Worksheet seven (this week)\nT|3|Unit test\nH|4|Essay', brief(readPlan(text)!, 0, 9000)).map((x) => [isoOf(x.day).slice(5), x.title, x.check])).toEqual([['01-11', 'Unit test', 'date'], ['01-13', 'Essay', undefined], ['01-15', 'Worksheet seven', 'date']])
})
test('homework due tomorrow is due at the next class, and "no homework" is none', () => {
  expect(dueOn('Jan 13\nReminder: proof packet due tomorrow\nJan 14\nLines\n', 'P|1|proof packet')).toEqual([['01-14', 'proof packet']])
  expect(dueOn('Jan 13\nQuiz tomorrow\nJan 14\nQuiz\n', 'T|1|Quiz\nT|2|Quiz')).toEqual([['01-14', 'Quiz']])
  expect(dueOn('Jan 13\nSafety for tomorrow’s lab, report\nJan 14\nLab\n', 'P|1|report')).toEqual([['01-13', 'report']])
  for (const none of ['No homework', 'none', 'No new homework.']) {
    const b = brief(readPlan(sheet([['Date', 'Topic', 'Homework'], ['Jan 13', 'Lines', none], ['Jan 14', 'Curves', 'p. 4'], ['Jan 15', 'Areas', '']]))!, 0, 9000), rows = b.lines.flatMap((l, i) => (l.text.includes(none) || l.text.includes('p. 4') ? [`H|${i + 1}|${l.text.replace('HW: ', '')}`] : []))
    // Named by the model or not, it is never offered.
    for (const answer of [rows.join('\n'), rows.at(-1)!]) expect(takeLabels(answer, b).map((x) => x.title), none).toEqual(['p. 4'])
  }
})
test('"Tarea:" is homework, due at the next class', () => {
  expect(dueOn('Jan 13\nVerbos\nTarea: conjugation sheet\nJan 15\nExamen\n', 'P|2|conjugation sheet')).toEqual([['01-15', 'conjugation sheet']])
})
test('"No homework, quiz Friday" still has the quiz', () => {
  const from = (line: string, answer: string) => dueOn(`Jan 11\n${line}\nJan 13\nB\nJan 15\nC\nJan 20\nD\n`, answer)
  expect(from('No homework, quiz Friday', 'T|1|quiz')).toEqual([['01-15', 'quiz']])
  expect(from('No homework - test next class', 'T|1|test next class')).toEqual([['01-13', 'test next class']])
  expect(from('HW: No homework but essay due Jan 20', 'P|1|essay').map((x) => x[0])).toEqual(['01-20'])
  expect(from('No homework this weekend; project due Jan 20', 'P|1|project').map((x) => x[0])).toEqual(['01-20'])
})
test('a school year written further in the line counts when it is there again and again', () => {
  const weeks = 'Term A, part 01: 9/10/2025 to 9/12/2025\nWednesday, September 10 – Intro\nFriday, September 12 – Lines\nTerm A, part 02: 9/15/2025 to 9/19/2025\nMonday, September 15 – Curves\nTerm A, part 03: 9/22/2025 to 9/26/2025\nMonday, September 22 – Areas\n'
  expect(readPlan(weeks)!.days.map((d) => isoOf(d.day))).toEqual(['2025-09-10', '2025-09-12', '2025-09-15', '2025-09-22'])
  // One old exam in a plan of this year says nothing.
  expect(readPlan('Jan 11\nFrom the exam of May 8, 2026\nJan 13\nB\nJan 15\nC\n')!.days.map((d) => isoOf(d.day))).toEqual(['2027-01-11', '2027-01-13', '2027-01-15'])
})
