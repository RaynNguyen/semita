import { expect, test, vi } from 'vitest'
import { isoOf } from './data'
import { brief, dayFirst, plainDates, readPlan, takeLabels } from './plans'
import { spellWeeks as spell } from './planWeeks'
import { samplePlan } from './samplePlan'
// The tests of the reader run here too, and every plan text they give it is kept. The scoring set is replaced, so it is never read.
import './plans.test'
import './plans-rules.test'

const seen = vi.hoisted(() => new Set<string>())
vi.mock('./plans', async (load) => {
  const real = await load<typeof import('./plans')>()
  return { ...real, readPlan: (...a: Parameters<typeof real.readPlan>) => { seen.add(a[0]); return real.readPlan(...a) } }
})
vi.mock('../ai/eval/plans.mjs', () => ({ plans: [] }))
vi.mock('../ai/eval/plan-answers.json', () => ({ default: {} }))

/** The text as it came when nothing was spelled out. */
const spellWeeks = (text: string) => { const plain = plainDates(text), out = spell(plain, dayFirst(text)); return out === plain ? text : out }
const days = (text: string) => readPlan(text)?.days.map((d) => [isoOf(d.day).slice(5), ...d.lines])
const same = (...texts: string[]) => { for (const t of texts) expect(spellWeeks(t), t.slice(0, 200)).toBe(t) }
const tsv = (rows: string[][]) => rows.map((r) => r.map((c) => (c.includes('\n') ? `"${c}"` : c)).join('\t')).join('\n')
const csv = (rows: string[][]) => rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\r\n')

// First of this file's own tests: the ones brought in have run, and nothing below has added to the set.
let brought: string[] = []
test('the reader’s own tests gave it their plans', () => {
  brought = [...seen]
  expect(brought.length).toBeGreaterThan(60)
})

test.each(['Week of January 11', 'Week 3: Jan 11-15', 'Jan 11 - 15', 'Jan 11 - Jan 15', '11-15 January', '1/11 - 1/15', 'Week of Jan 13', 'Week of 13/1/27', 'Week 3 (Jan 11–15)', 'Jan 10-15', 'WEEK OF MONDAY, JANUARY 11, 2027'])('weekday lines under "%s"', (head) => {
  expect(days(`Biology\n${head}\nMonday\nCells\nTue: Osmosis\nWednesday - 3 problems\nThurs. Lab\nFRIDAY\n• Quiz 2\n`)).toEqual([['01-11', 'Cells'], ['01-12', 'Osmosis'], ['01-13', '3 problems'], ['01-14', 'Lab'], ['01-15', 'Quiz 2']])
})
test('two weeks, only two classes a week, and no empty class for the heading', () => {
  const plan = readPlan(('Jan 11 - 15\nTuesday\nRates\nThursday\nLab\nJan 18 - 22\nTuesday - Quiz 3\n'))!
  expect(plan.days.map((d) => [isoOf(d.day).slice(5), d.next === null ? null : isoOf(d.next).slice(5)])).toEqual([['01-12', '01-14'], ['01-14', '01-19'], ['01-19', null]])
})
test('a topic in the week heading, or above the first day, joins the first day of its week', () => {
  expect(days('Week 3: Jan 11-15 - Energy\nGoals: heat\nMon:\nCups\nWeek of Jan 18\nNo school\nWeek of Jan 25\nMon\nIce\n')).toEqual([['01-11', 'Energy', 'Goals: heat', 'Cups'], ['01-25', 'Ice']])
})
test('a date in a line under a weekday does not open another day', () => {
  expect(days('Week of Jan 11\nMonday\n• Jan 20: essay due\nBring glue\nTuesday: 1/2 class trip\n')).toEqual([['01-11', 'Jan 20: essay due', 'Bring glue'], ['01-12', '1/2 class trip']])
})
const grid = [['Week', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], ['Jan 11-15', 'Cells', 'Osmosis\nessay due Friday', '', 'Jan 20: poster due\nLab', 'Quiz 2'], ['Week 4\n(Jan 18)', '', 'Genes', '', '', '']]
test.each([['tabs', tsv(grid)], ['CSV', csv(grid)], ['weekdays down the side', tsv(grid[0].map((_, i) => grid.map((r) => r[i])))]])('a grid of weeks as %s', (_, text) => {
  expect(days(text)).toEqual([['01-11', 'Cells'], ['01-12', 'Osmosis', 'essay due Friday'], ['01-14', 'Jan 20: poster due', 'Lab'], ['01-15', 'Quiz 2'], ['01-19', 'Genes']])
})
test('a title above a grid stays, and a topic column goes with the first class of its week', () => {
  expect(days(tsv([['Biology, room 4'], ['Dates', 'Unit', 'Mon', 'Wed'], ['Jan 11', 'Energy', '', 'Cups'], ['Jan 18', '', 'Ice', '']]))).toEqual([['01-13', 'Energy', 'Cups'], ['01-18', 'Ice']])
})
test('a day-first plan stays day-first in the lines under its days', () => {
  const plan = readPlan(('Week of 13/1/27\nMonday\nCells\nEssay due 5/2/27\n'))!
  expect(takeLabels('P|2|Essay', brief(plan, 0, 9000)).map((x) => isoOf(x.day))).toEqual(['2027-02-05'])
})
test('a title in the corner of a grid, and a weekday before the date of its week', () => {
  expect(days(tsv([['Biology 9', 'Monday', 'Tuesday'], ['Mon Jan 11', 'Cells', 'Genes']]))).toEqual([['01-11', 'Cells'], ['01-12', 'Genes']])
})
test('a week number beside the date, a Saturday, and a title about the week', () => {
  expect(days(tsv([['Week', 'Dates', 'Mon', 'Sat'], ['3', 'Jan 11-15', 'Cells', 'Fair']]))).toEqual([['01-11', 'Cells'], ['01-16', 'Fair']])
  expect(days('Week at a glance\nWeek of Jan 11\nMon\tcells\nSaturday: Fair\n')).toEqual([['01-11', 'cells'], ['01-16', 'Fair']])
})
test.each([
  ['two days on one line', 'Week of Jan 11\nMonday\nCells\nTuesday/Wednesday: Lab\n'],
  ['a Sunday line', 'Week of Jan 11\nSunday: Lab\nMonday\nCells\n'],
  ['a Sunday column', tsv([['Week', 'Sunday', 'Monday', 'Tuesday'], ['Jan 10-14', 'a', 'b', 'c']])],
  ['days in a sentence, with a dated line below', 'Lab is Monday, Tuesday, Friday\nJan 20, goggles, apron\n'],
  ['a dated sheet with a column of weekdays', tsv([['Date', 'Day', 'Topic'], ['Jan 11', 'Monday', 'Cells'], ['Jan 12', 'Tuesday', 'Genes'], ['Jan 13', 'Wednesday', 'Ice']])],
  ['a line that says week and holds a later date', 'Week of Jan 11\nMonday\nWeek 2 notebook check Jan 20\nTuesday\nGenes\n'],
  ['a heading whose weekday is not that date', 'Week of Tuesday, Jan 11\nMonday\nCells\n'],
  ['two days with a comma', 'Week 1: Jan 11 - 15\nOffice hours\nMon, Wed 3-4\n'],
  ['a week with no date', 'Week 3\nMonday\nCells\n'],
  ['a later week with no date', 'Week of Jan 11\nMonday\nCells\nWeek 4\nTuesday\nLab\n'],
  ['a weekend day', 'Week of Jan 10\nMonday\nCells\n'],
  ['a range over two weeks', 'Jan 8 - 12\nMonday\nCells\n'],
  ['a range too long to be a week', 'Week of Jan 11-29\nMonday\nCells\n'],
  ['a weekday that comes back without a new week', 'Week of Jan 11\nThursday\nCells\nTuesday\nLab\n'],
  ['weeks that go back', 'Week of Jan 18\nMonday\nCells\nWeek of Jan 11\nMonday\nLab\n'],
  ['weekdays before any week', 'Monday\nOffice\nWeek of Jan 11\nTuesday\nLab\n'],
  ['homework for the week above its days', 'Week of Jan 11\nHomework: read 4\nMonday\nCells\n'],
  ['a week that only names a test', 'Week of Jan 11\nMonday\nCells\nWeek of Jan 18\nUnit test\n'],
  ['another date for a weekday', 'Week of Jan 11\nMonday (Jan 18)\nCells\n'],
  ['dates already on the days', 'Week of Jan 11\nMonday, Jan 11\nCells\nTuesday, Jan 12\nLab\n'],
  ['no weekday lines', 'Week of Jan 11\nCells\nFriday we have a quiz\n'],
  ['a test under a week with no days, then another week', 'Week of Jan 11\nUnit test\nWeek of Jan 18\nMonday\nCells\n'],
  ['a later class with its own date', 'Week of Jan 11\nMonday\nCells\nJan 20: Unit test\n'],
  ['a row with no date', tsv([['Week', 'Monday', 'Tuesday'], ['1', 'a', 'b']])],
  ['a timetable', tsv([['Period', 'Monday', 'Tuesday'], ['1', 'Art', 'Gym']])],
])('%s is left alone, or gives no dates', (_, text) => expect([text, '']).toContain(spellWeeks(text)))

test('the whole way: a weekly plan gives due dates', () => {
  const plan = readPlan((tsv([['Week', 'Monday', 'Tuesday', 'Friday'], ['Jan 11-15', 'Cells\nHomework: read 4', 'Essay due Friday', 'Unit 1 test']])))!
  expect(takeLabels('H|2|Read 4\nP|3|Essay\nT|4|Unit 1 test', brief(plan, 0, 9000)).map((x) => [x.kind, isoOf(x.day).slice(5), x.title])).toEqual([['homework', '01-12', 'Read 4'], ['project', '01-15', 'Essay'], ['test', '01-15', 'Unit 1 test']])
})
test('a long weekly plan is quick, as lines and as a grid', () => {
  const mondays = Array.from({ length: 24 }, (_, i) => isoOf(i * 7)), note = 'read and take notes '.repeat(50)
  for (const text of [mondays.map((d) => `Week of ${d}\n${['Mon', 'Tue', 'Wed', 'Thu'].map((n) => `${n}\n${note}\n`).join('')}`).join(''), tsv([['Week', 'Mon', 'Tue', 'Wed', 'Thu'], ...mondays.map((d) => [d, note, note, note, note])])]) {
    const start = performance.now()
    expect(text.length).toBeGreaterThan(90_000)
    expect(spellWeeks(text)).not.toBe(text)
    expect(performance.now() - start).toBeLessThan(200)
  }
})
test('long odd lines are quick', () => {
  for (const text of ['Mon 2027-01-12\tRates\n'.repeat(5_000), 'Week 1 Jan 11\nMon\n'.repeat(5_000), 'Mon '.repeat(25_000), 'Week of '.repeat(12_500), `Monday\n${'"'.repeat(100_000)}`, `Mon\t${'""a'.repeat(33_000)}`, `Week 1-${'1/'.repeat(50_000)}\nMon\n`, `Week of Jan 11\nMonday${' '.repeat(100_000)}x`, `Week of Jan 11\nMonday\n${'a@'.repeat(50_000)}`, 'fri\n'.repeat(25_000), `Mon\t${'Tue\t'.repeat(25_000)}`]) {
    const start = performance.now()
    spellWeeks(text)
    // About 0.1 s alone. A pattern that freezes takes many seconds.
    expect(performance.now() - start, text.slice(0, 30)).toBeLessThan(1_500)
  }
})
// A whole school year by the week, from Aug 17, 2026 to Jun 4, 2027, with a winter break and no year written.
const iso = (week: number, add: number) => new Date(Date.UTC(2026, 7, 17 + week * 7 + add)).toISOString().slice(0, 10)
const named = (d: string) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(5, 7) - 1]} ${+d.slice(8)}`
const year = Array.from({ length: 42 }, (_, w) => w).filter((w) => w !== 18 && w !== 19)
const yearDays = year.flatMap((w) => [[iso(w, 0), `Topic ${w}`], [iso(w, 4), `Lab ${w}`]])
test.each(['2026-08-20', '2027-01-11', '2027-03-15', '2027-06-01'])('a whole school year keeps its dates when read on %s', async (today) => {
  const real = await vi.importActual<typeof import('./data')>('./data'), from = real.dayOf(today), shift = from - (((from % 7) + 7) % 7)
  // The wrapper above is kept over a reset and would still hold the real clock.
  vi.doUnmock('./plans')
  vi.resetModules()
  vi.doMock('./data', () => ({ ...real, isoOf: (day: number) => real.isoOf(day + shift), dayOf: (date: string) => real.dayOf(date) - shift }))
  const plans = await import('./plans')
  const doc = year.map((w) => `Week of ${named(iso(w, 0))}\nMonday\nTopic ${w}\nFriday\nLab ${w}\n`).join('')
  const table = tsv([['Week', 'Monday', 'Friday'], ...year.map((w) => [`${named(iso(w, 0))} - ${named(iso(w, 4))}`, `Topic ${w}`, `Lab ${w}`])])
  const boxed = tsv([['Week', 'Monday', 'Friday'], ...year.map((w, n) => [`Week ${n + 1}\n(${named(iso(w, 0))})`, `Topic ${w}`, `Lab ${w}`])])
  const unit = tsv([['Week', 'Monday', 'Friday'], ...year.map((w, n) => [`Unit ${n + 1}: ${named(iso(w, 0))}`, `Topic ${w}`, `Lab ${w}`])])
  const numbers = tsv([['Week', 'Monday', 'Friday'], ...year.map((w, n) => [`Unit ${n + 1}: ${+iso(w, 0).slice(5, 7)}/${+iso(w, 0).slice(8)}`, `Topic ${w}`, `Lab ${w}`])])
  const turned = tsv([['', ...year.map((w) => named(iso(w, 0)))], ['Monday', ...year.map((w) => `Topic ${w}`)], ['Friday', ...year.map((w) => `Lab ${w}`)]])
  for (const text of [doc, table, boxed, unit, numbers, turned]) expect(plans.readPlan(text)!.days.map((d) => [real.isoOf(d.day + shift), ...d.lines.filter((l) => !/^Unit \d+$/.test(l))])).toEqual(yearDays) // "Unit 3" stays, as the week's topic
  vi.doUnmock('./data')
  vi.resetModules()
})

test('a written year decides', () => {
  expect(days('Week of August 16, 2027\nMonday\nCells\n')).toEqual([['08-16', 'Cells']])
  expect(readPlan(('Week of August 16, 2027\nMonday\nCells\n'))!.days.map((d) => isoOf(d.day))).toEqual(['2027-08-16'])
})
test.each([
  ['week titles between dated classes', 'Week 3\nJan 11\nCells\nJan 13\nGenes\nWeek 4\nJan 18\nIce\n'],
  ['week titles with a range between dated classes', 'Week 3: Jan 11-15\nJan 11\nCells\nJan 13\nGenes\n'],
  ['dated classes with their weekday', 'Week 1\nMonday, Jan 11\nCells\nTuesday, Jan 12\nDue Friday: essay\n'],
  ['dated classes and due lines', 'Jan 11\nEssay\nDue Friday\nJan 13\nFriday: quiz\nWeek 4 review due Monday\n'],
  ['dates in front of the weekday', '11 Jan (Mon)\nCells\n13 Jan (Wed)\nGenes\nFriday\nbring goggles\n'],
  ['office hours', 'Syllabus\nOffice hours: Mon/Wed 3-4\nTuesday/Thursday: lab\nGrading is weekly.\n'],
  ['office hours under a week title', 'Week 1 policies\nOffice hours\nMon, Wed 3-4\n'],
  ['office hours with no week', 'Office hours\nMonday 3-4\nWednesday: by appointment\nFriday\n'],
  ['a rubric', 'Lab rubric\nCriteria\t4\t3\nSubmitted by Friday\ton time\tlate\nWeekly log\tfull\tpart\n'],
  ['a rubric in CSV', 'Criterion,Excellent,Good\n"Handed in Monday, Tuesday",yes,no\nWeek 2 check,10,8\n'],
  ['a sheet with a Day column', 'Day\tDate\tTopic\nMon\tJan 11\tCells\nTue\tJan 12\tGenes\nWed\tJan 13\tIce\n'],
  ['a sheet with the day before the topic and no date', 'Day\tTopic\nMon\tCells\nTue\tGenes\nWed\tIce\n'],
  ['a sheet with no column names', 'Mon\tJan 11\tCells\nTue\tJan 12\tGenes\nWed\tJan 13\tIce\n'],
  ['a CSV sheet with a Day column', 'Week,Day,Date,Topic\r\n3,Mon,Jan 11,Cells\r\n3,Tue,Jan 12,"Genes, part 2"\r\n4,Mon,Jan 18,Ice\r\n'],
  ['a dated sheet with a week column', 'Week\tDate\tTopic\n3\tJan 11\tDue Friday\n3\tJan 13\tQuiz\n4\tJan 18\tIce\n'],
  ['a timetable with rooms', 'Period\tMonday\tTuesday\tWednesday\n1\tArt 12\tGym\tArt 12\n2\tMath\tMusic\tMath\n'],
  ['a lunch menu', 'Week of spirit!\nMonday: pizza\nTuesday: rice\n'],
  ['a message to a class', 'Hi all, this week we have no class Friday.\nMonday we start unit 3.\nSee you next week!\n'],
  ['a schedule with no dates', 'Weekly routine\nMonday\nWarm-up\nTuesday\nLab\nFriday\nQuiz\n'],
  ['numbered weeks with weekdays and no dates', 'Week 1\nMonday\nIntro\nFriday\nQuiz\nWeek 2\nMonday\nCells\n'],
  ['office hours in a week of a syllabus', 'Week 1: Jan 11 - 15\nOffice hours\nMon: 3-4\nWed 3:00pm - 4:00pm\n'],
])('not a weekly plan: %s', (_, text) => expect([text, '']).toContain(spellWeeks(text)))

const boxes = [['Computing - one page', '', ''], ['Week', 'Monday', 'Thursday'], ['1', '11 Jan\nBinary\nHW: convert', '14 Jan\nHex'], ['2', 'NO SCHOOL', 'NO SCHOOL'], ['3', '25 Jan\nAdders', ''], ['4', '1 Feb Networks', '4 Feb\nPractical test is Mon 8/3']]
const boxDays = [['01-11', 'Binary', 'HW: convert'], ['01-14', 'Hex'], ['01-25', 'Adders'], ['02-01', 'Networks'], ['02-04', 'Practical test is Mon 8/3']]
test.each([
  ['with weekday names and a week column', tsv(boxes)],
  ['as CSV', csv(boxes)],
  ['with no weekday names', tsv(boxes.filter((_, i) => i !== 1))],
  ['with no week column', tsv(boxes.slice(1).map((r) => r.slice(1)))],
])('boxes that carry their own dates, %s', (_, text) => {
  expect(days(text)).toEqual(boxDays)
})
test('boxes with the day written first in numbers', () => {
  expect(days(tsv([['Monday', 'Friday'], ['11/1\nCells', '15/1\nGenes'], ['18/1\nIce', '22/1\nSoil']]))?.map((d) => d[0])).toEqual(['01-11', '01-15', '01-18', '01-22'])
})
const january = [['January 2027', '', '', '', ''], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], ['4', '5\nCells\nHW: read 4', '6', '7 Genes', '8'], ['11\nNO SCHOOL', '12', '13\nIce', '14', '15']]
const february = [['February', '', '', '', ''], ['1\nSoil', '2', '3', '4', '5']]
test('a month calendar, and the next month under it', () => {
  expect(days(tsv([...january, ['18', '19', '20', '21', '22'], ['25', '26', '27', '28', '29'], ...february]))).toEqual([['01-05', 'Cells', 'HW: read 4'], ['01-07', 'Genes'], ['01-11', 'NO SCHOOL'], ['01-13', 'Ice'], ['02-01', 'Soil']])
})
test('a month calendar that starts its weeks on Sunday, with no year', () => {
  expect(days(csv([['January'], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ['', '', '', '', '', '1', '2'], ['3', '4\nCells', '5', '6', '7', '8', '9'], ['10', '11', '12\nGenes', '13', '14', '15', '16']]))).toEqual([['01-04', 'Cells'], ['01-12', 'Genes']])
})
test.each([
  ['numbers that do not fit the weekdays', tsv([january[0], january[1], ['5\nCells', '6', '7', '8', '9'], ['12', '13', '14', '15', '16']])],
  ['numbers that do not run on', tsv([january[0], january[1], ['11\nCells', '12', '13', '14', '15'], ['4\nGenes', '5', '6', '7', '8']])],
  ['a calendar with no month', tsv(january.slice(1))],
  ['homework in a box with no number', tsv([...january, ['HW: essay', '', '', '', '']])],
  ['homework in a box with no date', tsv([...boxes, ['5', 'HW: essay', '']])],
  ['two date columns of blocks', tsv([['B Block', 'D Block'], ['Jan 11', 'Jan 12'], ['Jan 18', 'Jan 19']])],
  ['a date column beside dated homework', tsv([['Date', 'Homework'], ['Jan 11', 'Jan 14 sheet'], ['Jan 18', 'Jan 21 lab']])],
  ['dated columns under names that are no weekdays', tsv([['Lesson', 'Homework due'], ['Jan 11: Cells', 'Jan 14: sheet'], ['Jan 18: Ice', 'Jan 21: lab']])],
  ['dated boxes beside a topic column', tsv([['Monday', 'Thursday', 'Topic'], ['Jan 11\nA', 'Jan 14\nB', 'Cells'], ['Jan 18\nC', 'Jan 21\nD', 'Ice']])],
  ['boxes under the wrong weekday', tsv([['Tuesday', 'Friday'], ['Jan 11\nA', 'Jan 14\nB'], ['Jan 18\nC', 'Jan 21\nD']])],
])('%s is left alone, or gives no dates', (_, text) => expect([text, '']).toContain(spellWeeks(text)))

const under = [['Monday', 'Tuesday', 'Wednesday'], ['January 18', 'January 19', 'January 20'], ['Ice', 'Soil', ''], ['January 11', 'January 12', 'January 13'], ['Notes A', 'Quiz B', 'Notes C']]
const underDays = [['01-11', 'Notes A'], ['01-12', 'Quiz B'], ['01-13', 'Notes C'], ['01-18', 'Ice'], ['01-19', 'Soil']]
test.each([
  ['newest week first', tsv(under)],
  ['as CSV', csv(under)],
  ['with no weekday names', tsv(under.slice(1))],
  ['with the date in the header', tsv([['Monday 1/11', 'Tuesday 1/12', 'Wednesday 1/13'], ['Notes A', 'Quiz B', 'Notes C'], ['Monday 1/18', 'Tuesday 1/19', 'Wednesday 1/20'], ['Ice', 'Soil', '']])],
])('a row of dates with the work under it, %s', (_, text) => expect(days(text)).toEqual(underDays))
test('one week of dates, several rows under it, and a first column that names the row', () => {
  expect(days(tsv([['', 'Monday', 'Tuesday'], ['Week 3', 'Jan 11', 'Jan 12'], ['Classwork', 'Cells', 'Genes'], ['Homework', 'p. 4', 'p. 9']]))).toEqual([['01-11', 'Classwork: Cells', 'Homework: p. 4'], ['01-12', 'Classwork: Genes', 'Homework: p. 9']])
})
test('a column beside the dates is work for the week', () => {
  expect(days(tsv([['', 'Jan 11', 'Jan 12', 'Notes'], ['Math', 'Cells', 'Genes', 'bring a ruler']]))).toEqual([['01-11', 'Math: Cells', 'Notes: bring a ruler (this week)'], ['01-12', 'Math: Genes']])
})
test.each([
  ['a homework column', tsv([['Week', 'Monday', 'Tuesday', 'Homework'], ['Jan 11', '', 'Genes', 'Read 4']]), [['01-12', 'Genes', 'Homework: Read 4 (this week)']]],
  ['a notes column before the days', tsv([['Week', 'Notes', 'Monday', 'Tuesday'], ['Jan 11', 'Bring a ruler', 'Cells', '']]), [['01-11', 'Cells', 'Notes: Bring a ruler (this week)']]],
  ['a homework row under the week', tsv([['Week', 'Monday', 'Tuesday'], ['Jan 11', 'Cells', 'Genes'], ['Homework', 'Read 4', '']]), [['01-11', 'Cells', 'Homework: Read 4 (this week)'], ['01-12', 'Genes']]],
  ['a homework row with a box for each day', tsv([['Week', 'Monday', 'Tuesday'], ['Jan 11', 'Cells', 'Genes'], ['Homework', 'p. 4', 'p. 9']]), [['01-11', 'Cells', 'Homework: p. 4'], ['01-12', 'Genes', 'Homework: p. 9']]],
  ['a test named beside the week’s date', tsv([['Week', 'Monday', 'Tuesday'], ['Unit test, Jan 11', 'Cells', 'Genes']]), [['01-11', 'Cells', 'Unit test (this week)'], ['01-12', 'Genes']]],
])('work for a whole week: %s', (_, text, wanted) => expect(days(text)).toEqual(wanted))
test.each([
  ['dates with nothing under them', tsv([['B Block', 'D Block'], ['Jan 11', 'Jan 12'], ['Jan 18', 'Jan 19']])],
  ['a weekday above the wrong date', tsv([['Tuesday', 'Friday'], ['Jan 11', 'Jan 14'], ['a', 'b']])],
  ['dates of two weeks in a row', tsv([['Jan 11', 'Jan 19'], ['a', 'b']])],
  ['a row of two dates under other column names', tsv([['Assigned', 'Due'], ['Jan 11', 'Jan 14'], ['a', 'b']])],
])('%s is left alone, or gives no dates', (_, text) => expect([text, '']).toContain(spellWeeks(text)))

const around = (grid: string) => `Jan 5\nMeiosis\n${grid}\nJan 25\nReview\n`
test.each([
  ['a week grid', tsv([['Week', 'Monday', 'Thursday'], ['Jan 11', 'Cells', 'Hex'], ['Jan 18', 'Ice', 'Soil']])],
  ['a grid of dated boxes', tsv([['Monday', 'Thursday'], ['Jan 11\nCells', 'Jan 14\nHex'], ['Jan 18\nIce', 'Jan 21\nSoil']])],
  ['a row of dates', tsv([['Jan 11', 'Jan 14'], ['Cells', 'Hex'], ['Jan 18', 'Jan 21'], ['Ice', 'Soil']])],
  ['a month calendar', tsv([['January 2027', '', '', '', ''], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], ['11\nCells', '12', '13', '14\nHex', '15'], ['18\nIce', '19', '20', '21\nSoil', '22']])],
])('dated lines above and below %s stay, and the grid is read', (_, text) => {
  expect(days(around(text))).toEqual([['01-05', 'Meiosis'], ['01-11', 'Cells'], ['01-14', 'Hex'], ['01-18', 'Ice'], ['01-21', 'Soil'], ['01-25', 'Review']])
})
test('a week heading above a table of weekdays and activities', () => {
  expect(days(tsv([['Week of January 11-15, 2027'], ['Day', 'Activities'], ['Mon', 'Notes A'], ['Tue', 'Quiz']]))).toEqual([['01-11', 'Notes A'], ['01-12', 'Quiz']])
  expect(days('Week of January 11-15, 2027\nDay,Activities\nMon,Notes A\nTue,Quiz\n')).toEqual([['01-11', 'Notes A'], ['01-12', 'Quiz']])
  expect(days('Week of January 11-15, 2027\nDay\tActivities\nMonday\tNotes A\nTuesday\tQuiz\n')).toEqual([['01-11', 'Notes A'], ['01-12', 'Quiz']])
})
test.each(['11\tRead p. 4\n12\tQuiz\n18\tIce\n', '11 - Read p. 4\n12 - Quiz\n18 - Ice\n', '11: Read p. 4\n12: Quiz\n18: Ice\n'])('a month, then rows that begin with the day: %j', (rows) => {
  expect(days(`January 2027\n${rows}`)).toEqual([['01-11', 'Read p. 4'], ['01-12', 'Quiz'], ['01-18', 'Ice']])
})
test.each([
  ['a numbered list under a month', 'January 2027\n1 - Cells\n2 - Genes\n3 - Ice\n'],
  ['day numbers that go back', 'January 2027\n12\tQuiz\n11\tRead\n13\tIce\n'],
  ['day numbers on a weekend', 'January 2027\n15\tQuiz\n16\tRead\n18\tIce\n'],
])('%s is left alone, or gives no dates', (_, text) => expect([text, '']).toContain(spellWeeks(text)))
test.each([
  ['a term and week in one column', tsv([['', 'Monday', 'Tuesday'], ['Trimester 2 / Week 3\nJan 11', 'Cells', 'Genes']])],
  ['two columns before the days', tsv([['Trimester', 'Week', 'Monday', 'Tuesday'], ['Trimester 2', 'Week 3: Jan 11', 'Cells', 'Genes']])],
  ['two columns before the days, the date first', tsv([['Dates', 'Term', 'Monday', 'Tuesday'], ['Jan 11-15', 'Trimester 2 / Week 3', 'Cells', 'Genes']])],
])('%s', (_, text) => {
  expect(days(text)?.map((d) => [d[0], d.at(-1)])).toEqual([['01-11', 'Cells'], ['01-12', 'Genes']])
})

test('a grid of days that cannot be placed gives no dates, never one class for each week', () => {
  const sunday = tsv([['Week', 'Sunday', 'Monday'], ['Jan 10', 'a', 'b'], ['Jan 17', 'c', 'd'], ['Jan 24', 'e', 'f']])
  expect([spellWeeks(sunday), readPlan(sunday)]).toEqual(['', null])
})

const unplaced = [['Art', 'MONDAY', 'TUESDAY', 'WEDNESDAY'], ['A', 'x', 'y', 'z']]
test.each([
  ['weekday names and no date', tsv(unplaced)],
  ['weekday names over other lines, as CSV', csv([['Monday\nRoom 1', 'Tuesday\nRoom 2', 'Friday\nRoom 3'], ['x', 'y', 'z']])],
  ['a row of dates it cannot place', tsv([['Unit', 'Jan 11', 'Jan 12', 'Jan 13', 'and then some'], ['A', 'x', 'y', 'z', 'w']])],
])('a grid that is not placed gives no dates: %s', (_, text) => expect([spellWeeks(text), readPlan(text)]).toEqual(['', null]))
test.each([
  ['a dated plan with a timetable in it', `Jan 11\nCells\nJan 13\nGenes\nJan 15\nIce\n${tsv(unplaced)}\n`],
  ['a sheet of dates with a date for each block', tsv([['B', 'D', 'F', 'Topic'], ['Jan 11', 'Jan 12', 'Jan 13', 'Cells'], ['Jan 18', 'Jan 19', 'Jan 20', 'Genes'], ['Jan 25', 'Jan 26', 'Jan 27', 'Ice']])],
])('%s stays as it is', (_, text) => same(text))

test('a placed grid that puts a week of three columns on one day gives no dates', () => {
  expect(spellWeeks(tsv([['Week', 'Monday', 'Tuesday', 'Wednesday', 'Notes'], ['Jan 11', 'a\nb\nc', '', '', ''], ['Jan 18', '', 'd\ne\nf', '', ''], ['Jan 25', '', '', 'g\nh\ni', '']]))).toBe('')
})

// Last, so that the tests above and the ones brought in have run.
test('every plan the reader’s own tests give it, and the sample, comes out as it went in', () => {
  same(...brought, samplePlan)
  for (const t of [tsv(grid), 'Week of Jan 11\nMonday\nCells\n']) expect(spellWeeks(spellWeeks(t))).toBe(spellWeeks(t))
})
test('a weekly plan that writes the day first, with a short date in a line', () => {
  const plan = readPlan('Week of 11/1\nMonday\nCells\nEssay due 9/2\nWednesday\nGenes\nWeek of 18/1\nMonday\nIce\nWeek of 1/2\nMonday\nSoil\n')!
  expect(plan.days.map((d) => isoOf(d.day).slice(5))).toEqual(['01-11', '01-13', '01-18', '02-01'])
  expect(takeLabels('P|2|Essay', brief(plan, 0, 9000)).map((x) => isoOf(x.day).slice(5))).toEqual(['02-09'])
})
