import { expect, test } from 'vitest'
import { readAssignments, readGrades, savedAt } from './tools'

const row = (course: string, q1: string, s1: string) => `- **${course}** (E(A)) — Some One <one@school.test> — Q1 ${q1} | S1 ${s1} | Q3 [ i ] | S2 [ i ]  (abs 9, tardies 2)`

test('keeps the newest posted grade per course and nothing else', () => {
  expect(readGrades(['# Current Grades', '', row('AP Statistics', 'B', 'B+'), row('AP Chemistry', 'A-\n91', '[ i ]'), row('Spanish 1', '[ i ]', '—'), row('Choir', 'A+', 'A+')].join('\n')))
    .toEqual({ stats: 'B+ (S1)', chem: 'A- 91 (Q1)' })
})

test('reads due work by date, keeps its link as its id and counts what it cannot read', () => {
  const { deadlines, skipped } = readAssignments('---\nupdated: 2026-12-22T13:02:00\n---\n# Upcoming\n\n## 2027-01-08\n- 23:59 **AP Statistics: Quiz** — Room 1 · [link](https://x.test/1)\n- 07:00 **Reading log**\n- broken')
  expect(deadlines.map((d) => [d.uid, d.title, d.dueDate])).toEqual([['https://x.test/1', 'AP Statistics: Quiz', '2027-01-08'], ['Reading log', 'Reading log', '2027-01-08']])
  expect(skipped).toBe(1)
  expect(savedAt('updated: 2026-12-22T13:02:00')?.getHours()).toBe(13)
  expect(savedAt('nothing')).toBeUndefined()
})
