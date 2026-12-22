import { expect, test } from 'vitest'
import ics from '../public/samples/schoology.ics?raw'
import csv from '../public/samples/powerschool.csv?raw'
import { courseId, deadlines } from './data'
import { addSchoolwork, readFiles } from './imports'

const all = ['stats', 'chem', 'lit', 'span'] as const
const samples = [{ name: 'schoology.ics', text: ics }, { name: 'powerschool.csv', text: csv }]

test('samples add only what the week does not have, and a second run adds nothing', () => {
  const { items, errors } = readFiles(samples)
  expect(errors).toEqual([])
  expect(items.find((x) => x.title === 'Lab 3 report')?.sources).toEqual(['Schoology', 'PowerSchool'])
  const first = addSchoolwork(items, deadlines, all, {})
  expect(first.rows.map((r) => [r.title, r.status])).toEqual([
    ['Lab 3 report', 'known'], ['Essay outline', 'new'], ['Reading quiz', 'outside'], ['Vocab quiz', 'known']])
  expect(first.deadlines).toEqual([...deadlines, { day: 6, title: 'Essay outline', course: 'lit' }])
  expect(deadlines).toHaveLength(2)
  expect(addSchoolwork(items, first.deadlines, all, {}).deadlines).toEqual(first.deadlines)
})

test('unknown courses wait for a choice, courses turned off are not added, bad files and rows are named', () => {
  const { items, errors } = readFiles([
    { name: 'a.csv', text: 'Course,Grade,Assignment,DueDate\nHonors,90,Vocabulary quiz,2027-01-15\nSpanish,x,Oral,2027-01-13\nSpanish,87,Oral,2027-02-30' },
    { name: 'b.pdf', text: '' }])
  expect(errors).toEqual(['a.csv, Row 3: Invalid course or grade', 'a.csv, Row 4: Not a real date', 'b.pdf: Choose an .ics or .csv file.'])
  const status = (on: readonly (typeof all)[number][], picks = {}) => addSchoolwork(items, deadlines, on, picks).rows[0].status
  expect([status(all), status(all, { Honors: 'span' }), status(['chem'], { Honors: 'span' }), status(all, { Honors: 'chem' })])
    .toEqual(['choose', 'known', 'off', 'new'])
})

test('a due time in another zone lands on the student’s own day and still merges', () => {
  const late = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nSUMMARY:[Chem] Lab 3 report\nDTSTART:20270113T230000Z\nEND:VEVENT\nEND:VCALENDAR'
  const { items } = readFiles([{ name: 'late.ics', text: late }, samples[1]])
  expect(items[0]).toMatchObject({ dueDate: '2027-01-14', sources: ['Schoology', 'PowerSchool'] })
})

test('a course name matches whole words only', () => {
  expect(['AP Statistics', 'Stats', 'AP Chemistry', 'World Literature', 'English 11', 'Spanish 1'].map(courseId)).toEqual(['stats', 'stats', 'chem', 'lit', 'lit', 'span'])
  expect(['AP United States History', 'Politics', 'Lifespan Development', 'Static Design'].map(courseId)).toEqual([null, null, null, null])
})
