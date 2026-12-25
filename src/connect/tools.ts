import { courseId, half, insideOf, ownName, type Course } from '../data'
import type { Assignment } from './imports'

// Readers for the files the student's own Schoology and PowerSchool tools write.
/** When the tool last ran, in this device's time. */
export const savedAt = (text: string) => { const at = new Date(/^updated: (.+)$/m.exec(text)?.[1] ?? ''); return Number.isNaN(+at) ? undefined : at }

export function readAssignments(text: string) {
  const deadlines: Assignment[] = []
  let dueDate = '', skipped = 0
  for (const line of text.split('\n')) {
    dueDate = /^## (\d{4}-\d\d-\d\d)$/.exec(line)?.[1] ?? dueDate
    if (!line.startsWith('- ')) continue
    const title = /^- \d\d:\d\d \*\*(.+?)\*\*(?= — |$)/.exec(line)?.[1]
    if (!title || !dueDate) { skipped++; continue }
    // The title stands in for the course: it may name one, and if not the student chooses.
    deadlines.push({ uid: /\[link\]\((.+)\)$/.exec(line)?.[1] ?? title, title, course: title, dueDate, dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology'] })
  }
  return { deadlines, skipped }
}

/** The newest posted grade per course. Teachers and absences are not kept. */
export function readGrades(text: string) {
  const grades: Partial<Record<Course, string>> = {}
  for (const row of text.split(/^- (?=\*\*)/m).slice(1)) {
    const name = /^\*\*(.+?)\*\*/.exec(row)?.[1] ?? '', top = courseId(name)
    // While Micro and Macro are one class, each grade stays with its own half.
    const course = top && (insideOf(top).find((c) => half(name) && half(ownName[c]) === half(name)) ?? top)
    const last = [...row.matchAll(/(?:— |\| )([QS]\d) ([^|(]*)/g)].map(([, term, grade]) => ({ term, grade: grade.trim().replace(/\s+/g, ' ') })).filter((x) => /^([A-F]\b|\d)/.test(x.grade)).at(-1)
    if (course && last) grades[course] = `${last.grade} (${last.term})`
  }
  return grades
}
