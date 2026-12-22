import { expect, test } from 'vitest'
import feed from './schoology.ics?raw'
import csv from './powerschool-mock.csv?raw'
import { parseSchoology, parsePowerSchool, mergeTasks } from './imports'

test('Schoology unfolds the latest revision, cancels drafts and reports missing dates', () => {
  const result = parseSchoology(feed)
  expect(result.errors).toEqual(['missing: Missing due date'])
  expect(result.deadlines).toHaveLength(2)
  expect(result.deadlines[0]).toMatchObject({
    title: 'Lab 3 report', course: 'Chemistry', dueDate: '2027-01-14', dueTime: '16:00:00',
    timeZone: 'America/New_York', dueAt: '2027-01-14T21:00:00.000Z',
  })
  expect(result.deadlines[1]).toMatchObject({
    title: 'Vocabulary quiz', dueDate: '2027-01-15', dueTime: null, dueAt: null,
  })
})

test('UTC, floating and summer times convert independently, bad entries are identified', () => {
  const dates = ['DTSTART:20270714T160000Z', 'DTSTART:20270714T160000',
    'DTSTART;TZID=America/New_York:20270714T160000', 'DTSTART;TZID=Unknown/City:20270714T160000',
    'DTSTART;VALUE=DATE:20270230']
  const events = dates.map((date, i) => `BEGIN:VEVENT\nUID:id${i}\nSUMMARY:[Stats] Quiz\n${date}\nEND:VEVENT`)
  const result = parseSchoology('BEGIN:VCALENDAR\n' + events.join('\n') + '\nEND:VCALENDAR', 'Asia/Ho_Chi_Minh')
  expect(result.deadlines.map(d => d.dueAt)).toEqual([
    '2027-07-14T16:00:00.000Z', '2027-07-14T09:00:00.000Z', '2027-07-14T20:00:00.000Z',
  ])
  expect(result.errors).toEqual([expect.stringMatching(/^id3:/), expect.stringMatching(/^id4:/)])
  expect(parseSchoology('not a calendar').errors).toHaveLength(1)
})

test('mock course CSV preserves commas and blank grades and reports missing columns', () => {
  expect(parsePowerSchool(csv).courses).toEqual([
    { course: 'Chemistry', grade: 92 }, { course: 'Literature, AP', grade: null },
    { course: 'Spanish', grade: 87 },
  ])
  expect(parsePowerSchool('Course\nChemistry').errors).toEqual(['Missing column: Grade'])
  expect(parsePowerSchool('Course,Grade\nChemistry,abc\nStats').errors).toHaveLength(2)
})

test('both imports merge by assignment, course and due day without losing time', () => {
  const deadlines = parseSchoology(feed).deadlines
  const tasks = parsePowerSchool(csv).tasks
  const merged = mergeTasks(tasks, deadlines)
  expect(merged).toHaveLength(3)
  expect(merged[0]).toMatchObject({ title: 'Lab 3 report', dueAt: '2027-01-14T21:00:00.000Z',
    sources: ['PowerSchool', 'Schoology'] })
  expect(mergeTasks(tasks, [{ ...tasks[0], course: 'Statistics' }])).toHaveLength(4)
})

test('embedded zone conversion survives a malformed neighboring event', () => {
  const result = parseSchoology(`BEGIN:VCALENDAR
BEGIN:VTIMEZONE
TZID:Semita/Test
BEGIN:STANDARD
DTSTART:19700101T000000
TZOFFSETFROM:+0700
TZOFFSETTO:+0700
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:broken
missing colon
END:VEVENT
BEGIN:VEVENT
UID:good
SUMMARY:[Stats] Quiz
DTSTART;TZID=Semita/Test:20270113T150000
END:VEVENT
END:VCALENDAR`)
  expect(result.errors).toHaveLength(1)
  expect(result.deadlines.map(d => d.dueAt)).toEqual(['2027-01-13T08:00:00.000Z'])
})
