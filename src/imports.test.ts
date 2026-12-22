import { expect, test } from 'vitest'
import ics from '../public/samples/schoology.ics?raw'
import csv from '../public/samples/powerschool.csv?raw'
import { addCourse, courseId, courseIds, deadlines as demo, setCourses, takenCourses } from './data'
import { addSchoolwork, readFiles } from './imports'

const samples = [{ name: 'schoology.ics', text: ics }, { name: 'powerschool.csv', text: csv }]
const deadlines = demo.filter((d) => d.day >= 0) // the work still ahead

test('samples add only what is not there yet, later weeks included, and a second run adds nothing', () => {
  const { items, errors } = readFiles(samples)
  expect(errors).toEqual([])
  expect(items.find((x) => x.title === 'Lab 3 report')?.sources).toEqual(['Schoology', 'PowerSchool'])
  const first = addSchoolwork(items, deadlines, {})
  expect(first.rows.map((r) => [r.title, r.status])).toEqual([
    ['Lab 3 report', 'known'], ['Essay outline', 'new'], ['Reading quiz', 'new'], ['Vocab quiz', 'known']])
  expect(first.deadlines).toEqual([...deadlines, { day: 6, title: 'Essay outline', course: 'lit' }, { day: 9, title: 'Reading quiz', course: 'lit' }])
  expect(deadlines).toHaveLength(2)
  expect(addSchoolwork(items, first.deadlines, {}).deadlines).toEqual(first.deadlines)
})

test('unknown courses wait for a choice, bad files and rows are named', () => {
  const { items, errors } = readFiles([
    { name: 'a.csv', text: 'Course,Grade,Assignment,DueDate\nHonors,90,Vocabulary quiz,2027-01-15\nSpanish,x,Oral,2027-01-13\nSpanish,87,Oral,2027-02-30' },
    { name: 'b.pdf', text: '' }])
  expect(errors).toEqual(['a.csv, Row 3: Invalid course or grade', 'a.csv, Row 4: Not a real date', 'b.pdf: Choose an .ics or .csv file.'])
  const status = (picks = {}) => addSchoolwork(items, deadlines, picks).rows[0].status
  expect([status(), status({ Honors: 'span' }), status({ Honors: 'chem' })]).toEqual(['choose', 'known', 'new'])
})

test('a due time in another zone lands on the student’s own day and still merges', () => {
  const late = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nSUMMARY:[Chem] Lab 3 report\nDTSTART:20270113T230000Z\nEND:VEVENT\nEND:VCALENDAR'
  const { items } = readFiles([{ name: 'late.ics', text: late }, samples[1]], 'Asia/Ho_Chi_Minh')
  expect(items[0]).toMatchObject({ dueDate: '2027-01-14', sources: ['Schoology', 'PowerSchool'] })
})

test('a course name matches whole words only', () => {
  expect(['AP Statistics', 'Stats', 'AP Chemistry', 'World Literature', 'English 11', 'Spanish 1'].map(courseId)).toEqual(['stats', 'stats', 'chem', 'lit', 'lit', 'span'])
  expect(['AP United States History', 'Politics', 'Lifespan Development', 'Static Design'].map(courseId)).toEqual([null, null, null, null])
})

test('a typed-in course is matched, and a known subject gets its own slot back', () => {
  let list = addCourse(addCourse(takenCourses(), 'AP Biology'), 'Văn học')
  setCourses(list)
  expect(['Biology S1', 'Văn học 11', 'AP Stats', 'Art'].map(courseId)).toEqual(['c1', 'c2', 'stats', null])
  expect(() => addCourse(list, 'ap biology')).toThrow('already')
  setCourses(addCourse(addCourse(addCourse(takenCourses(), 'Calculus BC'), 'C++'), 'Art'))
  expect(['AP Calculus BC', 'AP Statistics: FRQ part C', 'AP Chemistry: state of the art lab', 'C++ project'].map(courseId)).toEqual(['calc', 'stats', null, 'c1'])
  setCourses(list)
  list = list.map((c) => (c.id === 'stats' || c.id === 'c1' ? { ...c, off: true } : c))
  setCourses(list)
  expect([courseId('AP Biology'), courseId('Statistics'), courseIds.includes('c1')]).toEqual([null, null, false])
  expect(addCourse(list, 'Statistics').at(-1)).toEqual({ id: 'stats', name: 'Statistics' })
  expect(addCourse(list, 'AP Biology').at(-1)).toEqual({ id: 'c1', name: 'AP Biology' })
  expect(addCourse(list, 'Art').at(-1)?.id).toBe('c3') // never the slot a removed course still names
  for (const name of ['A', 'B', 'C', 'D']) list = addCourse(list, name)
  expect(() => addCourse(list, 'E')).toThrow('full')
  setCourses()
})

test('a new course never renames the sessions of a removed one, and gives its slot up only when nothing uses it', () => {
  const off = (list: ReturnType<typeof takenCourses>, id: string) => list.map((c) => (c.id === id ? { ...c, off: true } : c))
  const swapped = addCourse(off(takenCourses(), 'chem'), 'Organic Chemistry')
  expect(swapped.find((c) => c.id === 'chem')).toMatchObject({ name: 'AP Chemistry', off: true })
  expect(swapped.at(-1)).toEqual({ id: 'c1', name: 'Organic Chemistry' })
  expect(addCourse(off(takenCourses(), 'stats'), 'Stats').at(-1)!.id).toBe('stats')
  let full = takenCourses()
  for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) full = addCourse(full, name)
  expect(() => addCourse(full, 'G', () => false)).toThrow('full')
  expect(() => addCourse(off(full, 'c2'), 'G', (id) => id === 'c2')).toThrow('full')
  const next = addCourse(off(full, 'c2'), 'G', () => false)
  expect([next.at(-1), next.length]).toEqual([{ id: 'c2', name: 'G' }, full.length])
})

test('late-evening work keeps its day in the student\'s own time zone, and the sample does everywhere', () => {
  const text = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Lab 3\nCATEGORIES:AP Chemistry\nDTSTART:20270115T045900Z\nEND:VEVENT\nEND:VCALENDAR'
  const date = (zone: string, t = text) => readFiles([{ name: 'a.ics', text: t }], zone).items[0].dueDate
  expect(date('America/New_York')).toBe('2027-01-14')
  expect(date('Asia/Ho_Chi_Minh')).toBe('2027-01-15')
  for (const zone of ['America/Los_Angeles', 'Asia/Ho_Chi_Minh', 'Asia/Tokyo', 'Pacific/Auckland']) expect(date(zone, ics), zone).toBe('2027-01-14')
})
