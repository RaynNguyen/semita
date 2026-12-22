import { courseId, type Course } from '../data'

/** Rows of the table on PowerSchool's Grades and Attendance page. Keeps the newest posted grade per course; names of teachers are not kept. */
export function readGrades(rows: readonly (readonly string[])[]) {
  const header = rows.find((r) => r.includes('Course'))
  const terms = header?.slice(header.indexOf('Course') + 1).filter((t) => /^[A-Z]\d$/.test(t)) ?? []
  const grades: Partial<Record<Course, string>> = {}
  let courses = 0
  if (terms.length) for (const row of rows) {
    const at = row.findIndex((cell) => /\bEmail\b/.test(cell))
    const course = at < 0 ? null : courseId(row[at].split(/\bEmail\b/)[0])
    if (!course) continue
    courses++
    const last = terms.map((term, i) => ({ term, grade: row[at + 1 + i]?.trim() ?? '' })).filter((x) => /^([A-F][+-]?|\d)/.test(x.grade)).at(-1)
    if (last) grades[course] = `${last.grade} (${last.term})`
  }
  return { grades, courses }
}

export const tableRows = (html: string) => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('tr')]
  .map((tr) => [...tr.children].map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()))
