import { expect, test } from 'vitest'
import { parseEvents } from './connect/events'
import { isoOf } from './data'
import { addSchoolwork, readFiles } from './imports'

// Files up to 200 KB are accepted, and useImport reads and adds them again on every redraw.
const csv = (bytes: number) => {
  let text = 'Course,Grade,Assignment,DueDate\n'
  for (let i = 0; ; i++) {
    const row = `Chemistry,90,T${i},${isoOf(i % 300)}\n`
    if (text.length + row.length > bytes) return text
    text += row
  }
}
const best = (work: () => unknown) => Math.min(...[1, 2, 3].map(() => { const t = performance.now(); work(); return performance.now() - t }))
const read = (bytes: number) => readFiles([{ name: 'a.csv', text: csv(bytes) }], 'UTC').items

test('the biggest file we accept is read in seconds, not minutes (PERF-import-01)', () => {
  let items: ReturnType<typeof read> = []
  const t = performance.now()
  items = read(200_000)
  expect(performance.now() - t).toBeLessThan(3000)
  expect(items.length).toBeGreaterThan(6000)
})

// Ten times the rows should cost about ten times as long. It once cost ninety: 6 s for the biggest file, on each redraw.
test('adding ten times the work takes about ten times as long (PERF-import-01)', () => {
  const small = read(20_000), big = read(200_000)
  const t = performance.now()
  addSchoolwork(big, [], {})
  const long = performance.now() - t
  expect(long / Math.max(best(() => addSchoolwork(small, [], {})), 5)).toBeLessThan(30)
}, 60_000)

test('2000 weekly events drop none of the real ones (PERF-import-01)', () => {
  const events = Array.from({ length: 2000 }, (_, i) => {
    const at = `202701${String(11 + i % 7).padStart(2, '0')}T090000Z`
    return `BEGIN:VEVENT\nUID:${i}\nDTSTART:${at}\nDURATION:PT1H\nRRULE:FREQ=WEEKLY\nEND:VEVENT` +
      (i % 10 ? '' : `\nBEGIN:VEVENT\nUID:${i}\nRECURRENCE-ID:${at}\nDTSTART:${at.replace('T09', 'T11')}\nDURATION:PT1H\nEND:VEVENT`)
  })
  const found = parseEvents(`BEGIN:VCALENDAR\n${events.join('\n')}\nEND:VCALENDAR`, '2027-01-11', '2027-02-15', 'UTC')
  expect([found.events.length, found.skipped]).toEqual([10_000, 0])
}, 60_000)
