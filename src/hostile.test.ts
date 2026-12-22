import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { parseEvents } from './connect/events'
import { parsePowerSchool, parseSchoology } from './connect/imports'
import { readAssignments, readGrades } from './connect/tools'
import { deadlines, demoWeek } from './data'
import { importAll, load } from './store'

// Files come from outside. Damaged or hostile ones may be refused, but never crash the reader, hang it or replace a good save.
const memory = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } } as Storage
const numRuns = Number(process.env.RUNS ?? 200)

const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTAMP:20270101T000000Z\r\nDTSTART:20270112T090000Z\r\nDTEND:20270112T100000Z\r\nRRULE:FREQ=DAILY;COUNT=5\r\nSUMMARY:[Chemistry] Lab\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
const csv = 'Course,Grade,Assignment,DueDate\nChemistry,91,Lab 3,2027-01-14\n'
const save = JSON.stringify({ version: 1, plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text', topics: { 'Chemistry 6.4': { notes: 'n' } } })

/** The file with a few pieces cut out, repeated or swapped for something nasty. */
const damaged = (text: string) => fc.array(fc.record({ at: fc.nat(text.length), cut: fc.nat(8), put: fc.oneof(fc.string({ maxLength: 12 }),
  fc.constantFrom('', '-1', '1e999', 'null', '[]', '{}', '"', '\r\n', '99999999', 'INTERVAL=0', 'FREQ=SECONDLY', '__proto__', '\u0000', '20279999T999999Z', '<img src=x onerror=alert(1)>', 'P99999999D')) }), { minLength: 1, maxLength: 2 })
  .map((edits) => edits.reduce((s, { at, cut, put }) => s.slice(0, at) + put + s.slice(at + cut), text))
const timed = <T,>(work: () => T) => { const t = performance.now(); const result = work(); expect(performance.now() - t, 'took too long').toBeLessThan(5000); return result }

test('damaged calendars never crash or hang', async () => {
  await fc.assert(fc.property(damaged(ics), (text) => {
    for (const d of timed(() => parseSchoology(text)).deadlines) expect([d.title !== '', d.dueDate]).toEqual([true, expect.stringMatching(/^\d{4}-\d\d-\d\d$/)])
    let events: ReturnType<typeof parseEvents>['events'] = []
    timed(() => { try { events = parseEvents(text, '2027-01-11', '2027-01-18', 'Asia/Ho_Chi_Minh').events } catch (e) { expect(e).toBeInstanceOf(Error) } })
    for (const e of events) expect(e.start >= 0 && e.dur > 0 && e.start + e.dur <= 1440 && e.date >= '2027-01-11' && e.date < '2027-01-18', JSON.stringify(e)).toBe(true)
  }), { numRuns })
}, 120000)

test('a calendar full of endless repeats cannot freeze the page', () => {
  const endless = ics.replace('20270112T090000Z', '00020112T090000Z').replace('20270112T100000Z', '00020112T100000Z').replace(';COUNT=5', '')
  const [head, event, tail] = [endless.slice(0, endless.indexOf('BEGIN:VEVENT')), endless.slice(endless.indexOf('BEGIN:VEVENT'), endless.indexOf('END:VCALENDAR')), 'END:VCALENDAR\r\n']
  expect(timed(() => parseEvents(head + event.repeat(100) + tail, '2027-01-11', '2027-01-18', 'UTC')).skipped).toBe(100)
  const daily = ics.replace('20270112T090000Z', '20200112T090000Z').replace('20270112T100000Z', '20200112T100000Z').replace(';COUNT=5', '')
  const real = daily.slice(daily.indexOf('BEGIN:VEVENT'), daily.indexOf('END:VCALENDAR'))
  expect(timed(() => parseEvents(head + real.repeat(20) + tail, '2027-01-11', '2027-01-18', 'UTC')).events).toHaveLength(140) // twenty daily habits, seven years old
})

test('damaged grade files and tool files never crash', async () => {
  await fc.assert(fc.property(damaged(csv), fc.string(), (text, junk) => {
    for (const t of parsePowerSchool(text).tasks) expect(t.dueDate).toMatch(/^\d{4}-\d\d-\d\d$/)
    for (const x of [text, junk]) { readAssignments(x); readGrades(x) }
  }), { numRuns })
}, 120000)

test('a damaged backup is refused and the old save stays, or it loads whole', async () => {
  await fc.assert(fc.property(damaged(save), (text) => {
    memory.clear()
    importAll(save)
    const before = JSON.stringify(load())
    try { importAll(text) } catch (e) { expect(e).toBeInstanceOf(Error); expect(JSON.stringify(load())).toBe(before); return }
    expect(load()!.plan.every((s) => s.dur > 0)).toBe(true)
  }), { numRuns: numRuns * 5 })
}, 120000)
