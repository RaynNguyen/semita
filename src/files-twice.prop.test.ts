import { Temporal } from '@js-temporal/polyfill'
import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { mergeTasks, type Assignment } from './connect/imports'
import { courseId, courseName, dayOf, isoOf, LAST_DATE_DAY, type Deadline } from './data'
import { addSchoolwork, readFiles } from './imports'
import type { Snapshot } from './store'
import { syncSchoology } from './sync'

const numRuns = Number(process.env.RUNS ?? 300)
const letters = fc.constantFrom(...'aB1 ,;:\\"é字', '📚', '\u0301')
const words = fc.string({ unit: letters, maxLength: 90 }).map((s) => s.trim())
const course = fc.constantFrom('AP Chemistry', 'Stats', 'World Literature', 'Advisory', 'Robotics, JV; A')
const work = fc.record({ words, course, day: fc.integer({ min: -5, max: 400 }), minute: fc.integer({ min: 0, max: 1439 }), kind: fc.constantFrom('date', 'utc', 'Asia/Ho_Chi_Minh', 'Asia/Kolkata') })
type Work = typeof work extends fc.Arbitrary<infer T> ? T : never

const escape = (s: string) => s.replace(/[\\;,]/g, '\\$&')
/** Lines over 75 bytes go on to the next, never in the middle of a letter. */
const fold = (line: string) => [...line].reduce((out, c) => {
  const tail = out.slice(out.lastIndexOf('\n') + 1)
  return out + (new TextEncoder().encode(tail + c).length > 75 ? '\r\n ' : '') + c
}, '')
const clock = (w: Work) => `${isoOf(w.day)}T${String(Math.floor(w.minute / 60)).padStart(2, '0')}:${String(w.minute % 60).padStart(2, '0')}:00`
const start = (w: Work) => {
  if (w.kind === 'date') return 'DTSTART;VALUE=DATE:' + isoOf(w.day).replaceAll('-', '')
  const local = clock(w).replace(/[-:]/g, '')
  return w.kind === 'utc' ? `DTSTART:${local}Z` : `DTSTART;TZID=${w.kind}:${local}`
}
const ics = (list: Work[]) => ['BEGIN:VCALENDAR', ...list.flatMap((w, i) => ['BEGIN:VEVENT', `UID:u${i}`, `SUMMARY:${escape(`w${i} ${w.words}`.trim())}`, `CATEGORIES:${escape(w.course)}`, start(w), 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n')

test('a written calendar reads back the same, and adding it twice adds nothing (PROP-import-01ab)', async () => {
  await fc.assert(fc.property(fc.array(work, { maxLength: 5 }), fc.constantFrom('UTC', 'Asia/Ho_Chi_Minh', 'America/New_York'), (list, zone) => {
    const { items, errors } = readFiles([{ name: 'a.ics', text: ics(list) }], zone)
    expect(errors).toEqual([])
    const want = list.map((w, i) => {
      const at = w.kind === 'date' ? null : Temporal.PlainDateTime.from(clock(w)).toZonedDateTime(w.kind === 'utc' ? 'UTC' : w.kind).toInstant()
      const id = courseId(w.course)
      return { title: `w${i} ${w.words}`.trim(), course: id ? courseName[id] : w.course, at: at?.epochMilliseconds ?? null, dueDate: at ? at.toZonedDateTimeISO(zone).toPlainDate().toString() : isoOf(w.day) }
    })
    expect(items.map((x) => ({ title: x.title, course: x.course, at: x.dueAt ? Date.parse(x.dueAt) : null, dueDate: x.dueDate }))).toEqual(want)

    const first = addSchoolwork(items, [], {})
    expect(first.rows.map((r) => r.title)).toEqual(items.map((x) => x.title))
    for (const r of first.rows) {
      const day = dayOf(r.dueDate), inside = day >= 0 && day <= LAST_DATE_DAY
      expect(r.status).toBe(!inside ? 'outside' : !courseId(r.course) ? 'choose' : 'new')
    }
    expect(first.rows.filter((r) => r.status === 'new')).toHaveLength(first.deadlines.length)
    const second = addSchoolwork(items, first.deadlines, {})
    expect([second.deadlines, second.rows.filter((r) => r.status === 'new')]).toEqual([first.deadlines, []])
  }), { numRuns })
}, 50_000)

const title = fc.constantFrom('Lab', 'Lab due', 'Vocab quiz', 'Essay')
const item = fc.record({ title, course: fc.constantFrom('Chemistry', 'Spanish', 'Advisory'), day: fc.integer({ min: -10, max: 30 }) })
const assigned = ({ title, course, day }: { title: string; course: string; day: number }, i: number): Assignment => ({ uid: `u${i}`, title, course, dueDate: isoOf(day), dueTime: null, timeZone: null, dueAt: null, sources: ['Schoology'] })
const saved = fc.record({ title, course: fc.constantFrom('chem' as const, 'span' as const), day: fc.integer({ min: -10, max: 30 }), id: fc.option(fc.integer({ min: 0, max: 7 }), { nil: undefined }), done: fc.boolean(), edited: fc.boolean() })

test('a sync done twice is the same as once, and the student’s own work stays (PROP-import-01c)', async () => {
  await fc.assert(fc.property(fc.uniqueArray(saved, { maxLength: 5, selector: (d) => d.id ?? d }), fc.array(item, { maxLength: 6 }), (old, items) => {
    const deadlines = old.map(({ id, done, edited, ...d }): Deadline => ({ ...d, ...(id !== undefined && { src: `u${id}`, ...(edited && { edited }) }), ...(done && { done }) }))
    const state: Snapshot = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text' }
    const list = items.map(assigned)
    const once = syncSchoology(state, list)
    expect(syncSchoology({ ...state, deadlines: once }, list)).toEqual(once)
    for (const d of deadlines.filter((d) => !d.src)) expect(once).toContain(d)
  }), { numRuns })
}, 50_000)

// Only the Inbox marks a date as edited. The first sync drops the moved item as a copy of the typed one, the second brings the old date back.
test('a second sync changes nothing when moved work matches typed work (PROP-import-01c)', () => {
  const typed: Deadline = { title: 'Lab', course: 'chem', day: 9 }
  const state: Snapshot = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [typed, { ...typed, src: 'u0', edited: true }], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text' }
  const list = [assigned({ title: 'Lab', course: 'Chemistry', day: 4 }, 0)]
  const once = syncSchoology(state, list)
  expect(syncSchoology({ ...state, deadlines: once }, list)).toEqual(once)
})

test('the order of files never changes which work there is or where it came from (PROP-import-01d)', async () => {
  const task = fc.record({ title: fc.constantFrom('Lab', 'lab ', 'Essay'), course: fc.constantFrom('Chemistry', 'Spanish'), day: fc.integer({ min: 1, max: 2 }), at: fc.option(fc.integer({ min: 10, max: 23 }), { nil: undefined }), from: fc.constantFrom('Schoology', 'PowerSchool') })
    .map(({ at, from, ...t }, ) => ({ ...assigned(t, 0), dueAt: at === undefined ? null : `${isoOf(t.day)}T${at}:00:00.000Z`, sources: [from] }))
  const key = (t: Assignment) => [t.course, t.title, t.dueDate].join('/').trim().toLowerCase().replace('lab /', 'lab/')
  const facts = (list: Assignment[]) => list.map((t) => `${key(t)} ${[...t.sources].sort()} ${!!t.dueAt}`).sort()
  await fc.assert(fc.property(fc.array(task, { maxLength: 6 }).chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray(list, { minLength: list.length }))), ([list, shuffled]) => {
    const merged = mergeTasks(list)
    expect(facts(mergeTasks(shuffled))).toEqual(facts(merged))
    for (const m of merged) { // the copy kept: the first with a time, otherwise the last
      const same = list.filter((t) => key(t) === key(m))
      expect(m.dueAt).toBe((same.find((t) => t.dueAt) ?? same.at(-1)!).dueAt)
    }
  }), { numRuns })
}, 50_000)

const csv = (rows: string) => ({ name: 'a.csv', text: 'Course,Grade,Assignment,DueDate\n' + rows })

test('work due this Monday in a file is added', () => {
  const { items } = readFiles([csv(`Chemistry,90,Lab,${isoOf(0)}`)])
  expect(addSchoolwork(items, [], {}).deadlines).toEqual([{ day: 0, title: 'Lab', course: 'chem' }])
})

test('a title with two spaces is the same work as with one', () => {
  const { items } = readFiles([csv(`Chemistry,90,Lab  report,${isoOf(2)}`)])
  expect(addSchoolwork(items, [{ day: 2, title: 'Lab report', course: 'chem' }], {}).rows[0].status).toBe('known')
})

test('a due time from the calendar stays when a grades file without one is read after it', () => {
  const calendar = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nSUMMARY:[Chemistry] Lab\nDTSTART:20270114T090000Z\nEND:VEVENT\nEND:VCALENDAR'
  const { items } = readFiles([{ name: 'a.ics', text: calendar }, csv('Chemistry,90,Lab,2027-01-14')], 'UTC')
  expect(items).toMatchObject([{ dueAt: '2027-01-14T09:00:00.000Z', dueTime: '09:00:00', sources: ['Schoology', 'PowerSchool'] }])
})
