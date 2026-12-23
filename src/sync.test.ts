import { expect, test } from 'vitest'
import { applyEmail } from './applyEmail'
import { parseSchoology } from './connect/imports'
import { syncEvents, syncSchoology } from './sync'
import type { Snapshot } from './store'

const base = (patch: Partial<Snapshot> = {}): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text', ...patch })
const feed = (...items: [string, string, string][]) => parseSchoology(`BEGIN:VCALENDAR\n${items.map(([uid, title, date]) => `BEGIN:VEVENT\nUID:${uid}\nSUMMARY:${title}\nDTSTART;VALUE=DATE:${date}\nEND:VEVENT`).join('\n')}\nEND:VCALENDAR`).deadlines
const sync = (s: Snapshot, items: ReturnType<typeof feed>) => ({ ...s, deadlines: syncSchoology(s, items) })

test('a second sync moves and removes work instead of adding it again, and keeps the student’s own', () => {
  const own = { day: 2, title: 'My own', course: 'chem' as const }
  const one = sync(base({ deadlines: [own] }), feed(['a', 'Chemistry lab', '20270121'], ['b', '[Spanish] Oral', '20270114'], ['old', 'Chem past', '20270104']))
  expect(one.deadlines).toEqual([own, { day: 10, title: 'Chemistry lab', course: 'chem', src: 'a' }, { day: 3, title: 'Oral', course: 'span', src: 'b' }])
  expect(sync(one, feed(['a', 'Chemistry lab', '20270122'])).deadlines).toEqual([own, { day: 11, title: 'Chemistry lab', course: 'chem', src: 'a' }])
})

test('a date a teacher changed by email survives the next sync', () => {
  const items = feed(['q', 'Chemistry quiz', '20270114'])
  const one = sync(base(), items)
  const moved = { ...one, ...applyEmail(one, { kind: 'moved', title: 'Chemistry quiz', course: 'chem', date: '2027-01-15', quote: '' }) }
  expect(sync(moved, items).deadlines).toMatchObject([{ day: 4, src: 'q' }])
  // Schoology still shows the old date once it has passed, then drops the item.
  expect(sync(moved, feed(['q', 'Chemistry quiz', '20270108'])).deadlines).toMatchObject([{ day: 4, src: 'q' }])
  expect(sync(moved, []).deadlines).toMatchObject([{ day: 4, src: 'q' }])
})

test('work that names no course waits, then follows the student’s choice', () => {
  const items = feed(['x', 'Poster', '20270114'])
  expect(syncSchoology(base(), items)).toEqual([])
  expect(syncSchoology(base({ picks: { Poster: 'lit' } }), items)).toMatchObject([{ course: 'lit' }])
  expect(syncSchoology(base({ picks: { Poster: 'skip' } }), items)).toEqual([])
})

test('a calendar sync replaces old events and moves a covered session', () => {
  const plan = [{ id: 's', title: 's', course: 'chem' as const, day: 1, start: 990, dur: 30 }]
  const { patch, moved } = syncEvents(base({ plan, events: [{ title: 'gone', day: 2, start: 960, dur: 60 }] }), [{ title: 'Dentist', date: '2027-01-12', start: 960, dur: 60 }])
  expect([moved, patch.events]).toEqual([1, [{ title: 'Dentist', day: 1, start: 960, dur: 60 }]])
})

test('work a teacher cancelled by email stays cancelled', () => {
  const items = feed(['q', 'Chemistry quiz', '20270114'], ['r', 'Chemistry lab', '20270115'])
  const one = sync(base(), items)
  const after = { ...one, ...applyEmail(one, { kind: 'cancelled', title: 'Chemistry quiz', course: 'chem', date: null, quote: '' }) }
  expect(sync(after, items).deadlines).toMatchObject([{ src: 'r' }])
})

test('a calendar sync keeps the busy hours the student typed', () => {
  const own = { title: 'Busy', own: true as const, day: 3, start: 960, dur: 60 }
  expect(syncEvents(base({ events: [{ title: 'gone', day: 2, start: 960, dur: 60 }, own] }), []).patch.events).toEqual([own])
})

test('work due in exactly a year is kept, and a day later is a typing mistake', () => {
  expect(sync(base(), feed(['a', 'Chemistry lab', '20280111'], ['b', 'Chemistry quiz', '20280112'])).deadlines.map((d) => d.day)).toEqual([365])
})
