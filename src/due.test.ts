import { expect, test } from 'vitest'
import { applyEmail } from './applyEmail'
import { parseSchoology } from './connect/imports'
import { demoWeek, type Deadline } from './data'
import { catchUpOrder } from './progress'
import { groupsOf, markDone, removeWork, sessionOf, takeBack, testKind } from './due'
import type { Study } from './engine/types'
import { addSchoolwork } from './imports'
import type { Snapshot } from './store'
import { syncSchoology } from './sync'

const base = (patch: Partial<Snapshot> = {}): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text', ...patch })
const d = (title: string, day: number, extra: Partial<Deadline> = {}): Deadline => ({ title, day, course: 'chem', ...extra })
const s = (id: string, title: string, day: number, extra: Partial<Study> = {}): Study => ({ id, title, course: 'chem', day, start: 960, dur: 45, ...extra })
const feed = (...items: [string, string, string][]) => parseSchoology(`BEGIN:VCALENDAR\n${items.map(([uid, title, date]) => `BEGIN:VEVENT\nUID:${uid}\nSUMMARY:[Chemistry] ${title}\nDTSTART;VALUE=DATE:${date}\nEND:VEVENT`).join('\n')}\nEND:VCALENDAR`).deadlines
const sync = (state: Snapshot, items: ReturnType<typeof feed>) => ({ ...state, deadlines: syncSchoology(state, items) })

test('work is grouped by day, in order, with empty groups left out', () => {
  const list = [d('later', 8), d('week', 7), d('tomorrow', 1), d('today', 0), d('late', -3), d('old done', -1, { done: true }), d('two', 2)]
  expect(groupsOf(list, 0).map(([name, items]) => [name, items.map((x) => x.title)])).toEqual([
    ['Overdue', ['late']], ['Today', ['today']], ['Tomorrow', ['tomorrow']], ['Next 7 days', ['two', 'week']], ['Later', ['later']], ['Done', ['old done']]])
  expect(groupsOf([d('a', 0)], 0)).toHaveLength(1)
})

test('tests, quizzes and exams are told apart from other work', () => {
  expect(['Vocab quiz', 'Unit 6 test', 'Midterm', 'Test corrections', 'Lab 3 report', 'Contest entry', 'Final draft'].map((title) => testKind(d(title, 1))))
    .toEqual(['Quiz', 'Test', 'Exam', 'Test', null, null, null])
})

const lab = d('Lab 3 report', 3), other = d('Essay', 4)
const week = base({
  deadlines: [lab, other], history: [{ id: 'kept', day: 0, start: 960, done: true }],
  plan: [s('kept', 'Lab 3 report', 0), s('other', 'Essay', 1), s('planned', 'Lab 3 report', 2, { beforeDay: 3 })],
})

test('done takes the unfinished session out, keeps the finished one, and undo restores both exactly', () => {
  const after = markDone(week, lab, true)
  expect(after.plan!.map((x) => x.id)).toEqual(['kept', 'other'])
  expect(after.deadlines![0]).toEqual({ ...lab, done: true })
  const back = takeBack({ ...week, ...after }, week, after, lab)
  expect([back.deadlines, back.plan]).toEqual([week.deadlines, week.plan])
  expect(back.deadlines![0]).toBe(lab)
})

test('the demo’s catch-up session belongs to its work, and a session two items could claim stays', () => {
  const hw = d('Unit 5 HW', -3)
  const demo = base({ deadlines: [hw], plan: [s('hw', 'Catch-up: Unit 5 HW', 2)] })
  expect(sessionOf(demo, hw)?.id).toBe('hw')
  expect(markDone(demo, hw, true).plan).toEqual([])
  const late = base({ deadlines: [hw], plan: demoWeek })
  expect(catchUpOrder(late).map((x) => x.id)).toContain('hw')
  expect(catchUpOrder({ ...late, ...markDone(late, hw, true) }).map((x) => x.id)).not.toContain('hw')
  const one = d('Reading', 2), two = d('Reading', 9)
  expect(markDone(base({ deadlines: [one, two], plan: [s('r', 'Reading', 1)] }), one, true).plan).toHaveLength(1)
})

test('undo of a removal restores the work, its session and the marks, and keeps later changes', () => {
  const mine = d('Lab 3 report', 3, { src: 'u1' })
  const state = { ...week, deadlines: [mine, other], picks: { Poster: 'lit' as const } }
  const after = removeWork(state, mine)
  expect([after.deadlines, after.plan!.map((x) => x.id)]).toEqual([[other], ['kept', 'other']])
  expect(Object.keys(after.picks!)).toHaveLength(3)
  const added = d('New', 5)
  const back = takeBack({ ...state, ...after, deadlines: [other, added] }, state, after, mine)
  expect([back.deadlines, back.plan, back.picks]).toEqual([[mine, other, added], week.plan, { Poster: 'lit' }])
})

test('undo after a sync does not double the item, and work due today survives leaving the list', () => {
  const state = base({ deadlines: [d('Lab', 3, { src: 'a' })] })
  const after = markDone(state, state.deadlines[0], true)
  const synced = sync({ ...state, ...after }, feed(['a', 'Lab', '20270114']))
  expect(takeBack(synced, state, after, state.deadlines[0]).deadlines).toEqual(state.deadlines)
  expect(sync(base({ deadlines: [d('Due today', 0, { src: 'b' })] }), []).deadlines).toHaveLength(1)
})

test('a sync never brings back work ticked done or removed', () => {
  const items = feed(['a', 'Lab', '20270114'], ['b', 'Worksheet', '20270115'])
  const one = sync(base(), items)
  const ticked = { ...one, ...markDone(one, one.deadlines[0], true) }
  const gone = { ...ticked, ...removeWork(ticked, ticked.deadlines[1]) }
  expect(sync(gone, items).deadlines).toEqual([{ day: 3, title: 'Lab', course: 'chem', src: 'a', done: true }])
  expect(sync(gone, []).deadlines).toMatchObject([{ src: 'a', done: true }])
  // A teacher moves finished work: it stays finished.
  expect(sync(gone, feed(['a', 'Lab', '20270120'])).deadlines).toMatchObject([{ day: 9, done: true }])
})

test('a sync keeps overdue work Schoology no longer lists or lists with its old date', () => {
  const state = base({ deadlines: [d('Gone from the list', -2, { src: 'x' }), d('Still listed', -3, { src: 'y' }), d('Dropped by the teacher', 5, { src: 'z' })] })
  expect(sync(state, feed(['y', 'Still listed', '20270108'])).deadlines.map((x) => x.title)).toEqual(['Gone from the list', 'Still listed'])
})

test('the same work from a file and from Schoology shows once, and removing it covers both', () => {
  const file = addSchoolwork(feed(['f', 'Vocabulary quiz due', '20270114']), [], {}).deadlines
  const state = base({ deadlines: file })
  const items = feed(['s', 'Vocab quiz', '20270114'])
  expect(sync(state, items).deadlines).toEqual(file)
  expect(sync(state, feed(['s', 'Vocab quiz 2', '20270114'])).deadlines).toHaveLength(2)
  const gone = { ...state, ...removeWork(state, file[0]) }
  expect(sync(gone, items).deadlines).toEqual([])
  expect(addSchoolwork(items, gone.deadlines, {}, gone.picks).deadlines).toEqual([])
})

test('an email about new work leaves last week’s overdue work of the same name alone', () => {
  const state = base({ deadlines: [d('Vocab quiz', -3)] })
  const email = { kind: 'new' as const, title: 'Vocab quiz', course: 'chem' as const, date: '2027-01-15', quote: '' }
  expect(applyEmail(state, email).deadlines!.map((x) => x.day)).toEqual([-3, 4])
  expect(applyEmail(state, { ...email, date: '2026-11-01' })).toEqual({}) // too old to be owed any more
  // A moved date goes to the one still ahead, and finished work stays finished.
  const two = base({ deadlines: [d('Vocab quiz', -3), d('Vocab quiz', 2)] })
  expect(applyEmail(two, { ...email, kind: 'moved' }).deadlines!.map((x) => x.day)).toEqual([-3, 4])
  expect(applyEmail(base({ deadlines: [d('Lab', 2, { done: true })] }), { ...email, kind: 'moved', title: 'Lab' }).deadlines).toEqual([d('Lab', 4, { done: true })])
})

test('only a session for this very work counts as its planned time', () => {
  const week = base({ plan: [s('x', 'Reading', 2), s('y', 'Catch-up: Lab 3 report', 3)] })
  expect(sessionOf(week, lab)?.id).toBe('y')
  expect(sessionOf(week, other)).toBeUndefined()
})
