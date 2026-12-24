import { describe, expect, test } from 'vitest'
import { isoOf } from './data'
import { brief, readPlan, takeLabels } from './plans'

// Invented plans in layouts teachers use. The clock is Monday, January 11, 2027. "|" in a row stands for a tab.
const sheet = (...rows: string[]) => rows.map((r) => r.replaceAll(' | ', '\t')).join('\n')
const md = (day: number) => isoOf(day).slice(5)
const days = (text: string) => (readPlan(text)?.days ?? []).map((d) => [md(d.day), d.lines.filter((l) => l !== '--').join(' / ')])
const dates = (text: string) => days(text).map((d) => d[0])
/** The due date of each piece of work, when the model names the line that holds it. */
function due(text: string, ...work: string[]) {
  const plan = readPlan(text)
  if (!plan) return 'no plan'
  const b = brief(plan, 0, 9000)
  const answer = work.map((w) => `H|${b.lines.findIndex((l) => l.text.includes(w)) + 1}|${w}`).join('\n')
  const items = takeLabels(answer, b)
  return work.map((w) => items.filter((x) => x.title === w).map((x) => md(x.day)).join())
}

describe('a day off is no class', () => {
  const around = (column: string, off: string) => sheet(
    `Date | ${column} | Homework`,
    'Thu Jan 14 | Rates | page 1',
    'Fri Jan 15 | Slope | worksheet three',
    `Mon Jan 18 | ${off} | `,
    'Tue Jan 19 | Lines | page 2',
    'Wed Jan 20 | Review | page 3',
  )
  test.each([
    ['Topic', 'MLK Day'],
    ['Topic', 'Staff Development Day'],
    ['Class/Lab', 'No School'],
    ['OBJECTIVE:', 'No School'],
    ['Topic', 'Winter Break'],
    ['Topic', 'Half term'],
    ['Topic', 'Non-student day'],
  ])('%s column, "%s"', (column, off) => {
    const text = around(column, off)
    expect(days(text)[2]).toEqual(['01-18', expect.stringContaining(off)])
    expect(due(text, 'worksheet three')).toEqual(['01-19'])
  })
  test('a day that also holds work is a class', () => {
    expect(due(around('Topic', 'MLK Day reading: pages 4 to 9'), 'worksheet three')).toEqual(['01-18'])
  })
  test('a day that also holds a test is a class', () => {
    expect(due(around('Topic', 'Unit test, the day after MLK Day'), 'worksheet three')).toEqual(['01-18'])
  })
  test('a blank row stays a class', () => {
    expect(due(around('Topic', ''), 'worksheet three')).toEqual(['01-18'])
  })
})

describe('a date cell with more in it', () => {
  const table = (...cells: string[]) => sheet('Date | Topic | Homework', ...cells.map((c, i) => `${c} | Topic ${'ABCD'[i]} | exercise ${'ABCD'[i]}`))
  const check = (text: string, want: string[]) => {
    expect(days(text)).toEqual(want.map((d, i) => [d, expect.stringContaining(`Topic ${'ABCD'[i]}`)]))
    // The first row's words must not become the names of the columns.
    expect(days(text)[1][1]).not.toContain('Topic A')
    expect(due(text, 'exercise A', 'exercise C')).toEqual([want[1], want[3]])
  }
  test('day number, weekday and date stacked', () => check(table('"Day 1\nMON\n1/11"', '"Day 2\nTUE\n1/12"', '"Day 3\nWED\n1/13"', '"Day 4\nTHU\n1/14"'), ['01-11', '01-12', '01-13', '01-14']))
  test('a starred first date', () => check(table('1/11**', '1/12', '1/13', '1/14'), ['01-11', '01-12', '01-13', '01-14']))
  test('a list of days in the first cell', () => check(table('"Jan 11, 12 & 13\n(Mon-Wed)"', 'Jan 14', 'Jan 15', 'Jan 19'), ['01-11', '01-14', '01-15', '01-19']))
  test('a lesson number before the date', () => check(table('Lesson 3, Jan 12', 'Lesson 4, Jan 13', 'Lesson 5, Jan 14', 'Lesson 6, Jan 15'), ['01-12', '01-13', '01-14', '01-15']))
  test('"Date:" before the date', () => check(table('Date: Jan. 11', 'Date: Jan. 12', 'Date: Jan. 13', 'Date: Jan. 14'), ['01-11', '01-12', '01-13', '01-14']))
})

describe('a line that opens with a date and goes on without a mark', () => {
  test.each([
    ['words after the date', ['Jan 11 Syllabus', 'Jan 12 Graphs', 'Jan 13 Slopes']],
    ['spaces after the date', ['1/11   Course overview', '1/12   Graphs', '1/13   Slopes']],
    ['a day letter in brackets', ['Mon 1/11 (A Day)', 'Tue 1/12 (A Day)', 'Wed 1/13 (A Day)']],
  ])('%s', (_, heads) => {
    const text = heads.map((h, i) => `${h}\nHW: exercise ${'ABC'[i]}`).join('\n')
    expect(days(text)).toEqual(['01-11', '01-12', '01-13'].map((d, i) => [d, expect.stringContaining(`exercise ${'ABC'[i]}`)]))
    expect(due(text, 'exercise A', 'exercise B')).toEqual(['01-12', '01-13'])
  })
  test('where dates stand alone, a sentence that opens with a date stays in its day', () => {
    const text = 'Jan 12\nRates\nJan 14\nRatios\nDec 3\nHistory\nDec 8 is the test\nJan 15\nSlope'
    expect(dates(text)).not.toContain('12-08')
    expect(days(text).find((d) => d[0] === '12-03')?.[1]).toContain('Dec 8 is the test')
  })
})

describe('the same line on every day', () => {
  const plan = (line: string) => ['Jan 11', 'Jan 12', 'Jan 13', 'Jan 14'].map((d, i) => `${d}\nTopic ${i}\n${line}`).join('\n') + '\nJan 15\nReview'
  test.each(['HW: read 20 minutes', 'Essay due Fri'])('"%s" stays', (line) => {
    expect(days(plan(line)).slice(0, 4).map((d) => d[1])).toEqual([0, 1, 2, 3].map((i) => `Topic ${i} / ${line}`))
  })
  test('each day’s reading is due at the next class', () => {
    const b = brief(readPlan(plan('HW: read 20 minutes'))!, 0, 9000)
    const answer = b.lines.flatMap((l, i) => (l.text.startsWith('HW') ? [`H|${i + 1}|read 20 minutes`] : [])).join('\n')
    expect(takeLabels(answer, b).map((x) => md(x.day))).toEqual(['01-12', '01-13', '01-14', '01-15'])
  })
  test('a reminder that is no work still goes', () => {
    expect(days(plan('Bring your charger')).map((d) => d[1]).join()).not.toContain('charger')
  })
})

describe('a list of work with due dates and no classes', () => {
  test('gives a plan with no days, and each piece its own date', () => {
    const text = 'Science work\nRead chapter four, due 1/12\nLab report, due 1/14\nCell poster due Jan 19'
    expect(readPlan(text)?.days).toEqual([])
    expect(due(text, 'Read chapter four', 'Lab report', 'Cell poster')).toEqual(['01-12', '01-14', '01-19'])
  })
})

describe('columns for the date a task is due', () => {
  test('"Assigned | Homework | Due": a class for each assigned date, work due on its due date', () => {
    const text = sheet('Assigned | Homework | Due', 'Jan 11 | Read chapter four | Jan 13', 'Jan 12 | Lab sheet | Jan 14', 'Jan 13 | Cell poster | Jan 19', 'Jan 14 | Vocab cards | Jan 15')
    expect(dates(text)).toEqual(['01-11', '01-12', '01-13', '01-14'])
    expect(readPlan(text)!.blocks).toEqual([])
    expect(due(text, 'Read chapter four', 'Lab sheet', 'Cell poster', 'Vocab cards')).toEqual(['01-13', '01-14', '01-19', '01-15'])
  })
  test('only a "Due Date" column: each task is due on its own row’s date', () => {
    const text = sheet('Assignment | Class | Due Date', 'Read chapter four | Bio | 1/12', 'Lab sheet | Bio | 1/14', 'Cell poster | Bio | 1/15', 'Vocab cards | Bio | 1/20')
    expect(due(text, 'Read chapter four', 'Lab sheet', 'Cell poster', 'Vocab cards')).toEqual(['01-12', '01-14', '01-15', '01-20'])
  })
})

describe('a table drawn with bars, and other names for homework', () => {
  test.each(['Homework', 'Prep', 'To do before the next class'])('"%s" column', (column) => {
    const text = `| Date | Topic | ${column} |\n|---|---|---|\n| Jan 12 | Cells | exercise A |\n| Jan 14 | Genes | exercise B |\n| Jan 15 | DNA | exercise C |`
    expect(days(text)).toEqual([['01-12', expect.stringContaining('Cells')], ['01-14', expect.stringContaining('Genes')], ['01-15', expect.stringContaining('DNA')]])
    expect(due(text, 'exercise A', 'exercise B')).toEqual(['01-14', '01-15'])
  })
})

describe('a whole lesson on one line', () => {
  test('the class is on its date, and "Prep:" is a line of its own, due at the next class', () => {
    const text = [
      'Lesson 3, Tuesday 12th January. Two sources. Prep: answer the questions.',
      'Lesson 4, Thursday 14th January. The treaty. Prep: draw a timeline.',
      'Lesson 5, Friday 15th January. The vote. Prep: learn the terms.',
    ].join('\n')
    expect(dates(text)).toEqual(['01-12', '01-14', '01-15'])
    expect(readPlan(text)!.days[0].lines).toContain('Prep: answer the questions.')
    expect(due(text, 'answer the questions', 'draw a timeline')).toEqual(['01-14', '01-15'])
  })
})

describe('day and month with dots', () => {
  test.each([
    ['11.01.', '12.01.', '13.01.'],
    ['Mon 11.1.', 'Tue 12.1.', 'Wed 13.1.'],
  ])('%s, %s, %s', (...heads) => {
    const text = heads.map((h, i) => `${h}\nHW: exercise ${'ABC'[i]}`).join('\n')
    expect(dates(text)).toEqual(['01-11', '01-12', '01-13'])
    expect(due(text, 'exercise A', 'exercise B')).toEqual(['01-12', '01-13'])
  })
})

describe('what must not change', () => {
  test('a normal sheet', () => {
    const text = sheet('Date | Topic | Homework', 'Jan 12 | Cells | exercise A', 'Jan 14 | Genes | exercise B', 'Jan 15 | DNA | exercise C')
    expect(dates(text)).toEqual(['01-12', '01-14', '01-15'])
    expect(due(text, 'exercise A', 'exercise B')).toEqual(['01-14', '01-15'])
  })
  test('a normal document', () => {
    const text = 'Jan 12\nCells\nHW: exercise A\nJan 14\nGenes\nHW: exercise B\nJan 15\nDNA'
    expect(days(text)).toEqual([['01-12', 'Cells / HW: exercise A'], ['01-14', 'Genes / HW: exercise B'], ['01-15', 'DNA']])
    expect(due(text, 'exercise A', 'exercise B')).toEqual(['01-14', '01-15'])
  })
  test('section numbers at the start of lines are not dates', () => {
    const text = 'Jan 12\n5.1 Limits\n5.2 Slopes\nCh. 3.4 review\nJan 14\n5.3 Rules\n5.4 Chains\n5.5. Products'
    expect(dates(text)).toEqual(['01-12', '01-14'])
    expect(readPlan('5.1 Limits\n5.2 Slopes\n5.3 Rules\n5.4 Chains')).toBeNull()
  })
})

/** The text of one class, or '' when there is none that day. */
const on = (text: string, date: string) => days(text).find((d) => d[0] === date)?.[1] ?? ''
/** Each date has its own words and none of another date's. */
function each(text: string, want: Record<string, string>) {
  for (const [date, word] of Object.entries(want)) {
    expect(on(text, date), date).toContain(word)
    for (const other of Object.values(want)) if (other !== word) expect(on(text, date), date).not.toContain(other)
  }
}
/** What is found with no answer from the model: only what the plan's own words say. */
const unnamedItems = (text: string) => takeLabels('', brief(readPlan(text)!, 0, 9000))

describe('A: cells under a row of dates belong to the date above them', () => {
  const week = { '01-11': 'apple', '01-12': 'birch', '01-13': 'cedar', '01-14': 'daisy', '01-15': 'elm' }
  const two = { ...week, '01-18': 'fig', '01-19': 'grape', '01-20': 'hazel', '01-21': 'iris', '01-22': 'juniper' }
  const head = 'Monday | Tuesday | Wednesday | Thursday | Friday'
  test('a titled grid: weekday names, then a row of dates and a row of work for each week', () => {
    each(sheet('Quarter calendar 2026-2027', head, 'January 11 | January 12 | January 13 | January 14 | January 15', 'apple | "birch\nsecond line" | cedar | daisy | elm', 'January 18 | January 19 | January 20 | January 21 | January 22', 'fig | grape | hazel | iris | juniper'), two)
  })
  test('the newest week first, the weekday in each date cell', () => {
    each(sheet('Monday, January 18 | Tuesday, January 19 | Wednesday, January 20 | Thursday, January 21 | Friday, January 22', '"fig\nnotes" | grape | hazel | iris | juniper', 'Monday, January 11 | Tuesday, January 12 | Wednesday, January 13 | Thursday, January 14 | Friday, January 15', '"apple\nnotes" | birch | cedar | daisy | elm'), two)
  })
  test('several rows of work under one row of dates', () => {
    const text = sheet('Monday, Jan. 11 | Tuesday,  Jan. 12 | Wednesday, Jan.13 | Thursday, Jan. 14 | Friday, Jan. 15', 'apple | birch | cedar | daisy | elm', '"Question:\nkiwi" | "Question:\nlemon" | "Question:\nmango" | "Question:\nnutmeg" | "Question:\nolive"')
    each(text, week)
    each(text, { '01-11': 'kiwi', '01-12': 'lemon', '01-13': 'mango', '01-14': 'nutmeg', '01-15': 'olive' })
  })
  test('one week, the dates only in its title', () => {
    each(sheet('WEEK 17 - Jan 11-15', head, '"Classwork\n\napple" | "Classwork\n\nbirch" | "Classwork\n\ncedar" | "Classwork\n\ndaisy" | "Classwork\n\nelm"'), week)
  })
  test('the date in the header, a first column that names the row', () => {
    const text = sheet('"Homework for the week\nRoom 6" | "Monday\n1/11/27\nDay 1" | "Tuesday\n1/12/27\nDay 2" | "Wednesday\n1/13/27\nDay 3" | "Thursday\n1/14/27\nDay 4" | "Friday\n1/15/27\nDay 5"', 'ELA | apple | birch | cedar | daisy | elm', 'Math | kiwi | lemon | mango | nutmeg | olive')
    each(text, week)
    expect(on(text, '01-12')).toContain('ELA: birch')
    expect(on(text, '01-12')).toContain('Math: lemon')
  })
  test('a row of weekday names, a row of dates, then a row for each subject', () => {
    const text = sheet('Week 3 January 11- January 15, 2027', 'TESTS | Monday | Tuesday | Wednesday | Thursday | Friday', ' | 1/11 | 1/12 | 1/13 | 1/14 | 1/15', 'Subject |  |  |  |  | ', 'Math |  | fraction quiz |  | ratio test | ', 'English |  |  | vocab quiz |  | ')
    expect(on(text, '01-12')).toContain('Math: fraction quiz')
    expect(on(text, '01-13')).toContain('English: vocab quiz')
    expect(on(text, '01-14')).toContain('Math: ratio test')
    expect(on(text, '01-15')).not.toMatch(/quiz|ratio/)
  })
  test('a month calendar with "January 11" at the top of each cell’s column', () => {
    each(sheet(head, 'January 11 | January 12 | January 13 | January 14 | January 15', '"apple\n\nchapter one" | "birch\n-Rules" | "cedar\n(novel)" | daisy | elm'), week)
  })
})

describe('B: a page that mentions a few dates is not a list of work', () => {
  test('text with dates on under a third of its lines is no plan', () => {
    const text = 'Welcome to geometry\nOffice hours are on Tuesdays\nBring a pencil\nBe on time\nPhones stay away\nAsk questions\nThe fair is Jan 14\nPictures are Jan 19\nLate work loses points\nForms were due Jan 22\nSnacks are fine\nUse a notebook\nCheck the site\nBe kind'
    expect(readPlan(text)).toBeNull()
  })
  test('a Canvas list: the name, the due line and the points make one piece of work', () => {
    const text = 'Lab report\nDue Jan 14 by 11:59pm\n20 pts\nReading notes\nDue Jan 19 by 11:59pm\n10 pts\nPoster draft\nDue Jan 21 by 11:59pm\n30 pts'
    expect(readPlan(text)?.days).toEqual([])
    expect(due(text, 'Lab report', 'Reading notes', 'Poster draft')).toEqual(['01-14', '01-19', '01-21'])
  })
})

describe('C: a week heading and weekday rows or lines', () => {
  const want = { '01-11': 'apple', '01-12': 'birch', '01-18': 'cedar', '01-19': 'daisy' }
  test('"Week of" over a Day table', () => {
    each(sheet('Week of January 11-15, 2027', 'Day | Activities', 'Mon | apple', 'Tue | birch', 'Week of January 18-22, 2027', 'Day | Activities', 'Mon | cedar', 'Tue | daisy'), want)
  })
  test('weekday lines under a week heading, newest week first', () => {
    each(sheet('Week 2 January 18-22', 'Tuesday | daisy', 'Monday | cedar', 'Week 1 January 11-15', 'Tuesday | birch', 'Monday | apple'), want)
  })
})

describe('D: one row for each week', () => {
  const head = 'Week of | Monday | Tuesday | Wednesday | Thursday | Friday'
  const text = sheet(head, 'Jan 11 | apple | birch | cedar | daisy | elm', 'Jan 18 | fig | grape | hazel | iris | juniper')
  test('each weekday is its own class', () => each(text, { '01-11': 'apple', '01-12': 'birch', '01-15': 'elm', '01-18': 'fig', '01-22': 'juniper' }))
  test('day numbers at the top of each cell', () => {
    each(sheet(head, '"Jan 11\n(1)" | "11\napple" | "12\nbirch" | "13\ncedar" | "14\ndaisy" | "15\nelm"', '"Jan 18\n(2)" | "18\nfig" | "19\ngrape" | "20\nhazel" | "21\niris" | "22\njuniper"'), { '01-11': 'apple', '01-13': 'cedar', '01-19': 'grape' })
  })
  test('homework for the whole week is on the week’s last class, to be checked', () => {
    const week = sheet(`${head} | Homework`, 'Jan 11 | apple | birch | cedar | daisy | elm | worksheet seven', 'Jan 18 | fig | grape | hazel | iris | juniper | worksheet eight')
    const b = brief(readPlan(week)!, 0, 9000), i = b.lines.findIndex((l) => l.text.includes('worksheet seven'))
    expect(takeLabels(`H|${i + 1}|worksheet seven`, b).filter((x) => x.title === 'worksheet seven').map((x) => [md(x.day), x.check])).toEqual([['01-15', 'date']])
  })
})

describe('E: the month once, then day numbers', () => {
  test('a list', () => {
    each(sheet('January 2027', '11 | apple', '12 | birch', '13 | cedar', '14 | daisy'), { '01-11': 'apple', '01-12': 'birch', '01-13': 'cedar', '01-14': 'daisy' })
  })
  test('a calendar grid', () => {
    each(sheet('Geometry - January 2027', 'Monday | Tuesday | Wednesday | Thursday | Friday', '"11\napple" | "12\nbirch" | "13\ncedar" | "14\ndaisy" | "15\nelm"', '"18\nfig" | "19\ngrape" | "20\nhazel" | "21\niris" | "22\njuniper"'), { '01-11': 'apple', '01-13': 'cedar', '01-19': 'grape', '01-22': 'juniper' })
  })
})

describe('F: what makes a column the homework column', () => {
  const table = (name: string) => sheet(`Date | ${name} | Target`, 'Jan 11 | apple | one', 'Jan 12 | birch | two', 'Jan 13 | cedar | three')
  test('"Lesson work / Homework" is not one', () => {
    expect(unnamedItems(table('Lesson work / Homework'))).toEqual([])
  })
  test.each(['Homework (due next class)', 'Homework & Assignments'])('"%s" is one', (name) => {
    expect(unnamedItems(table(name)).map((x) => [x.kind, md(x.day)]).slice(0, 2)).toEqual([['homework', '01-12'], ['homework', '01-13']])
  })
})

describe('G: a sheet for one day', () => {
  const text = sheet('Date: Jan. 11, 2027 | A Day', 'Class | Assignment | Due', 'English | read the chapter | ', 'History | finish the map | ', 'Math | worksheet seven | 1/15')
  test('the rows are that day’s lines', () => {
    expect(on(text, '01-11')).toContain('read the chapter')
    expect(on(text, '01-11')).toContain('finish the map')
  })
  test('a blank due cell is due at the next class, a date is kept', () => {
    const plan = sheet('Date: Jan. 11, 2027 | A Day', 'Class | Assignment | Due', 'English | read the chapter | ', 'Math | worksheet seven | 1/15')
    expect(due(plan, 'worksheet seven')).toEqual(['01-15'])
    expect(due(plan, 'read the chapter')).not.toEqual('no plan')
    expect(due(plan, 'read the chapter')[0]).not.toBe('')
  })
})

describe('H: a holiday named in a week’s row', () => {
  const table = (off: string) => sheet('Week of | Notes | Topic | Homework', 'Jan 11 |  | apple | worksheet one', `Jan 18 | ${off} | ${off === 'Winter Break' ? '' : 'birch'} | `, 'Jan 25 |  | cedar | worksheet three', 'Feb 1 |  | daisy | worksheet four')
  test('"MLK Day" does not take the week away', () => expect(due(table('MLK Day'), 'worksheet one')).toEqual(['01-18']))
  test('"Winter Break" does', () => expect(due(table('Winter Break'), 'worksheet one')).toEqual(['01-25']))
})

test('dated lines below a week grid are days of their own', () => {
  const text = 'Week\tThursday\tFriday\nJan 11\tIce\tRain\nJan 18\tSnow\tWind\nJan 28 Graphs\nHW: p. 4\nJan 29 Lines\nFeb 4 Curves\nUnit test\n'
  expect(readPlan(text)!.days.map((d) => md(d.day))).toEqual(['01-14', '01-15', '01-21', '01-22', '01-28', '01-29', '02-04'])
  const b = brief(readPlan(text)!, 0, 9000), n = (word: string) => b.lines.findIndex((l) => l.text.includes(word)) + 1
  expect(takeLabels(`H|${n('p. 4')}|p. 4\nT|${n('Unit')}|Unit test`, b).map((x) => md(x.day))).toEqual(['01-29', '02-04'])
  // One dated line in the last class is something the teacher says there.
  expect(readPlan('Jan 11\nA\nJan 13\nB\nJan 15\nC\nFeb 4 the big test\nBring a pen\n')!.days).toHaveLength(3)
})

test('a week written as "Day, In class, Homework" keeps the homework column apart', () => {
  const text = sheet('Week of January 11-15', 'Day | In class | Homework', 'Monday | Reactions | Types chart', 'Tuesday | Sorting | ', 'Wednesday | Safety | Lab questions', 'Thursday | Lab | ', 'Friday | Review | ')
  const b = brief(readPlan(text)!, 0, 9000)
  expect(b.lines.map((l) => l.text)).toEqual(['Reactions', 'HW: Types chart', 'Sorting', 'Safety', 'HW: Lab questions', 'Lab', 'Review'])
  expect(takeLabels('P|2|Types chart\nH|5|Lab questions', b).map((x) => [md(x.day), x.title])).toEqual([['01-12', 'Types chart'], ['01-14', 'Lab questions']])
})

test('a page of weekly grids, or a week of another year, never puts work on the wrong days', () => {
  const head = 'Monday | Tuesday | Wednesday | Thursday | Friday', week = (title: string, a: string, b: string) => [title, ' | Monday | Tuesday | Wednesday | Thursday | Friday', `Math | ${a} |  |  |  | quiz`, `English |  |  | ${b} |  | `]
  const text = sheet(...week('Week of January 18th - January 22nd', 'daisy', 'cedar'), ...week('Week of January 11th - January 15th', 'apple', 'birch'))
  const where = (word: string) => days(text).filter(([, l]) => l.includes(word)).map(([d]) => d)
  if (readPlan(text)) expect(['daisy', 'cedar', 'apple', 'birch'].map(where)).toEqual([['01-18'], ['01-20'], ['01-11'], ['01-13']])
  // January 5 to 9 is Monday to Friday in 2026. In 2027 it ends on a Saturday.
  expect(readPlan(sheet('WEEK 17 - Jan 5-9', head, 'apple | birch | cedar | daisy | elm', 'fig | grape | hazel | iris | juniper'))).toBe(null)
  expect(dates(sheet('WEEK 17 - Jan 11-15', head, 'apple | birch | cedar | daisy | elm', 'fig | grape | hazel | iris | juniper'))).toEqual(['01-11', '01-12', '01-13', '01-14', '01-15'])
})
