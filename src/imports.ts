import { mergeTasks, parsePowerSchool, parseSchoology, type Assignment } from './connect/imports'
import { courseId, courseName, dayOf, DAYS, type Course, type Deadline } from './data'

export type SchoolFile = { name: string; text: string }
export type Row = Assignment & { status: 'new' | 'known' | 'outside' | 'off' | 'choose' }

const ZONE = 'Asia/Ho_Chi_Minh'

/** Read the chosen files into one list. Course names and dates are settled first, so the same work merges across sources. */
export function readFiles(files: readonly SchoolFile[]) {
  const errors: string[] = []
  const lists = files.map(({ name, text }) => {
    const isCalendar = /\.ics$/i.test(name)
    if (!isCalendar && !/\.csv$/i.test(name)) { errors.push(name + ': Choose an .ics or .csv file.'); return [] }
    const calendar = isCalendar ? parseSchoology(text, ZONE) : null
    const grades = calendar ? null : parsePowerSchool(text)
    errors.push(...(calendar ?? grades!).errors.map((e) => name + ', ' + e.replace(/value out of range.*/, 'Not a real date')))
    return (calendar?.deadlines ?? grades!.tasks).map((x) => {
      const id = courseId(x.course)
      return {
        ...x, course: id ? courseName[id] : x.course,
        // The parser gives the date in the file's zone; sv-SE prints the student's own date as YYYY-MM-DD.
        dueDate: x.dueAt ? new Date(x.dueAt).toLocaleDateString('sv-SE', { timeZone: ZONE }) : x.dueDate,
      }
    })
  })
  return { items: mergeTasks(...lists), errors }
}

// "Lab 3 report" and "Lab 3 report due", or "Vocab quiz" and "Vocabulary quiz", are the same work on the same day.
const key = (d: Deadline) => [d.course, d.day,
  d.title.toLowerCase().replace(/\bvocabulary\b/g, 'vocab').replace(/\s+/g, ' ').trim().replace(/ due$/, '')].join('/')

/** What happens to each item, and the deadlines that result. `picks` maps unknown course text to a course. */
export function addSchoolwork(items: readonly Assignment[], old: readonly Deadline[], on: readonly Course[], picks: Record<string, Course>) {
  const deadlines = [...old]
  const rows = items.map((x): Row => {
    const course = courseId(x.course) ?? picks[x.course]
    const day = dayOf(x.dueDate)
    if (!DAYS[day]) return { ...x, status: 'outside' }
    if (!course) return { ...x, status: 'choose' }
    if (!on.includes(course)) return { ...x, status: 'off' }
    const found = { day, title: x.title, course }
    if (deadlines.some((d) => key(d) === key(found))) return { ...x, status: 'known' }
    deadlines.push(found)
    return { ...x, status: 'new' }
  })
  return { rows, deadlines }
}
