import { expect, test } from 'vitest'
import { readGrades } from './grades'

const header = ['Exp', 'Last Week', 'This Week', 'Course', 'Q1', 'S1', 'Q3', 'S2', 'Absences', 'Tardies']
const row = (course: string, ...g: string[]) => ['A(A)', '.', '.', 'L', course + ' Email Someone, A - Rm: 1', ...g, '9', '2']

test('keeps the newest posted grade, never an absence count, and says when none is posted', () => {
  const { grades, courses } = readGrades([header, row('AP Statistics', 'B', 'B+', '', ''), row('AP Chemistry', 'A- 91', '[ i ]', '[ i ]', '[ i ]'), row('Spanish 1', '[ i ]', '[ i ]', '[ i ]', '[ i ]'), row('Choir', 'A', 'A', 'A', 'A')])
  expect(grades).toEqual({ stats: 'B+ (S1)', chem: 'A- 91 (Q1)' })
  expect(courses).toBe(3)
  expect(readGrades([['some', 'other page']])).toEqual({ grades: {}, courses: 0 })
})
