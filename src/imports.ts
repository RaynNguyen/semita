import { mergeTasks, parsePowerSchool, parseSchoology, type Assignment } from './connect/imports'
import { courseId, courseName, dayOf, home, isoOf, LAST_DATE_DAY, type Course, type Deadline } from './data'

export type SchoolFile = { name: string; text: string }
export type Row = Assignment & { status: 'new' | 'known' | 'outside' | 'choose' }

/** Read the chosen files into one list. Course names and dates are settled first, so the same work merges across sources. */
export function readFiles(files: readonly SchoolFile[], zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const errors: string[] = []
  const lists = files.map(({ name, text: raw }) => {
    const text = raw.replaceAll('\0', '') // the online save refuses this character
    const isCalendar = /\.ics$/i.test(name)
    if (!isCalendar && !/\.csv$/i.test(name)) { errors.push(name + ': Choose an .ics or .csv file.'); return [] }
    const calendar = isCalendar ? parseSchoology(text, zone) : null
    const grades = calendar ? null : parsePowerSchool(text)
    errors.push(...(calendar ?? grades!).errors.map((e) => name + ', ' + e.replace(/value out of range.*/, 'Not a real date')))
    return (calendar?.deadlines ?? grades!.tasks).map((x) => {
      const id = courseId(x.course)
      return {
        ...x, course: id ? courseName[id] : x.course,
        // The parser gives the date in the file's zone; sv-SE prints the student's own date as YYYY-MM-DD.
        dueDate: x.dueAt ? new Date(x.dueAt).toLocaleDateString('sv-SE', { timeZone: zone }) : x.dueDate,
      }
    })
  })
  return { items: mergeTasks(...lists), errors }
}

// "Lab 3 report" and "Lab 3 report due", or "Vocab quiz" and "Vocabulary quiz", are the same work on the same day.
/** Overdue work is dropped after four weeks: by then it is graded or given up, and keeping it for ever only grows the save. */
export const OVERDUE_DAYS = 28

const cleaned = (title: string) => title.toLowerCase().replace(/\bvocabulary\b/g, 'vocab').replace(/\s+/g, ' ').trim().replace(/ due$/, '')
// A plan item has a `kind` of its own, so these take only what they read.
type Keyed = Pick<Deadline, 'course' | 'day' | 'title'>
export const workKey = (d: Keyed) => [d.course, d.day, cleaned(d.title)].join('/')
/** Marks removed work in `picks`, by date, so no sync or file brings it back, in any week. */
export const goneKey = (d: Keyed) => ['gone', d.course, isoOf(d.day), cleaned(d.title)].join('/')
/** Removed under this course, its shared class or a course inside that class. Each mark stays under the name it was removed from. */
export const wasRemoved = (picks: Record<string, string> = {}, d: Keyed) => [d.course, ...(Object.keys(courseName) as Course[]).filter((c) => home(c) === home(d.course))].some((course) => picks[goneKey({ ...d, course })])

/** What happens to each item, and the deadlines that result. `picks` maps unknown course text to a course. */
export function addSchoolwork(items: readonly Assignment[], old: readonly Deadline[], picks: Record<string, Course>, saved: Record<string, Course | 'skip'> = {}) {
  const deadlines = [...old], known = new Set(old.map((d) => workKey({ ...d, course: home(d.course) })))
  const rows = items.map((x): Row => {
    const course = courseId(x.course) ?? (Object.hasOwn(picks, x.course) ? picks[x.course] : undefined)
    const day = dayOf(x.dueDate)
    if (!(day >= 0 && day <= LAST_DATE_DAY)) return { ...x, status: 'outside' }
    if (!course) return { ...x, status: 'choose' }
    const found = { day, title: x.title, course }
    if (wasRemoved(saved, found) || known.has(workKey(found))) return { ...x, status: 'known' }
    deadlines.push(found); known.add(workKey(found))
    return { ...x, status: 'new' }
  })
  return { rows, deadlines }
}
