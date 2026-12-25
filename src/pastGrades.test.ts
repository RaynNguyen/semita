import { expect, test } from 'vitest'
import { pastKey, pastTable } from './pastGrades'

const g = (course: string, date: string | undefined, grade = 'A') => ({ course, grade, ...(date !== undefined && { date }) })

test('one table per school year, August to July, newest first, dates in order', () => {
  const { years } = pastTable([g('Ceramics', '07/2026', 'B'), g('Geometry', '01/2026', 'A-'), g('Ceramics', '08/2026', 'C'), g('Ceramics', '12/2025', 'B+')])
  expect(years).toEqual([
    { year: 2026, columns: ['Aug 2026'], rows: [{ course: 'Ceramics', cells: ['C'] }] },
    { year: 2025, columns: ['Dec 2025', 'Jan 2026', 'Jul 2026'], rows: [{ course: 'Ceramics', cells: ['B+', '', 'B'] }, { course: 'Geometry', cells: ['', 'A-', ''] }] },
  ])
})

test('terms, missing and impossible dates go in one last table, and nothing is lost', () => {
  const { years } = pastTable([g('Art', 'S1'), g('Art', 'S2', 'B'), g('Art', '13/2026', 'C'), g('Art', '00/2026', 'D'), g('Art', undefined, 'F'), g('Art', 'S1', 'B+'), g('Art', '6/2026')])
  expect(years.map((y) => y.year)).toEqual([2025, null])
  expect(years[1]).toEqual({ year: null, columns: ['S1', 'S2', '13/2026', '00/2026', 'Grade'], rows: [{ course: 'Art', cells: ['A, B+', 'B', 'C', 'D', 'F'] }] })
})

test('a hidden course leaves every table and is listed once; a stale key is not counted', () => {
  const history = [g('Art', '06/2026'), g('Art', 'S1'), g('constructor', 'S1')]
  const picks = { [pastKey('Art')]: 'skip' as const, [pastKey('Gone')]: 'skip' as const }
  expect(pastTable(history, picks)).toEqual({ hidden: ['Art'], years: [{ year: null, columns: ['S1'], rows: [{ course: 'constructor', cells: ['A'] }] }] })
  expect(pastTable(history, { ...picks, [pastKey('constructor')]: 'skip' })).toEqual({ hidden: ['Art', 'constructor'], years: [] })
})
