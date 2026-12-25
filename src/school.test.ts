import * as fc from 'fast-check'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Course } from './data'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
// useSchool() is a hook. Outside a page, its value is read directly.
vi.mock('react', async (load) => ({ ...await load<typeof import('react')>(), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }))
const { isoOf, TODAY } = await import('./data')
const { getState, reset, update } = await import('./state')
const { load } = await import('./store')
const { about, accept, check, disconnectSchool, merge, newer, place, readMessage, stranger, toAdd, unasked, unplaced, useSchool: port } = await import('./school')

const soon = isoOf(TODAY + 2), past = isoOf(TODAY - 9)
const site = (more: object) => ({ site: 'https://school.example', who: 'aa11', at: 1000, state: 'ok', missed: [], ...more })
const message = (power: object = {}, schoology?: object) => ({ version: 1, powerschool: site({
  courses: [{ name: 'AP Chemistry', teacher: 'Teacher, Alex', email: 'alex@school.example', room: 'B12', terms: [{ term: 'Q1', grade: 'A 95' }, { term: 'S1', grade: 'C 74' }, { term: 'Q3', grade: 'B 84' }] }],
  work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon, score: '' }, { id: 'p2', title: 'Old quiz', course: 'AP Chemistry', due: past, score: '18/20' }],
  history: [{ course: 'Geometry', grade: 'A-', date: '06/2026' }], ...power,
}), ...(schoology && { schoology: site({ who: 'bb22', ...schoology }) }) })
const read = (m: unknown = message()) => readMessage(m)!
const take = (m?: unknown) => update(merge(getState(), read(m)))
beforeEach(() => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true }) })

test('what was read is still there after the save is opened again', () => {
  take()
  expect(load()).toEqual(getState())
  expect(getState().school!.work).toHaveLength(2)
  expect(getState().grades).toEqual({ chem: 'B 84 (Q3)' })
  expect(about(getState(), 'chem')!.power!.teacher).toBe('Teacher, Alex')
})
test('only open work becomes homework, and a score ticks it off', () => {
  take()
  expect(getState().deadlines.map((d) => [d.title, d.done])).toEqual([['Lab report', undefined]])
  take(message({ at: 2000, work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon, score: '19/20' }] }))
  expect(getState().deadlines.map((d) => [d.title, d.done])).toEqual([['Lab report', true]])
})
test('missing work with a zero is still owed', () => {
  take(message({ work: [{ id: 'p1', title: 'Sheet', course: 'AP Chemistry', due: soon, score: '0/20', flags: ['missing'] }] }))
  expect(getState().deadlines).toHaveLength(1)
})
test('the same work in both places is one item, and the student’s tick stays when the source changes', () => {
  take()
  update({ deadlines: getState().deadlines.map((d) => ({ ...d, done: true })) })
  take(message({ at: 2000 }, { work: [{ id: 's9', title: 'Lab Report due', course: 'AP Chemistry', due: soon, link: '/assignment/9' }], courses: [{ name: 'AP Chemistry' }] }))
  expect(getState().deadlines.map((d) => d.done)).toEqual([true])
})
test('a site that gave nothing this time keeps what it gave before', () => {
  take()
  take({ version: 1, powerschool: { state: 'signedOut', site: 'https://school.example' } })
  expect(getState().school!.work).toHaveLength(2)
  expect(getState().deadlines).toHaveLength(1)
})
test('the count before agreeing is what agreeing adds, not old or handed-in work', () => {
  const work = (id: string, title: string, due: string, more: object = {}) => ({ id, title, course: 'AP Chemistry', due, score: '', ...more })
  const m = read(message({ work: [work('p1', 'Lab report', soon), work('p2', 'Old sheet', past), work('p3', 'Essay', soon, { flags: ['collected'] }), work('p4', 'Quiz', soon, { flags: ['missing'], score: '0/9' })] },
    { courses: [{ name: 'AP Chemistry: Section 1' }], work: [{ ...work('s1', 'Lab Report', soon), course: 'AP Chemistry: Section 1' }, { ...work('s3', 'Essay', soon), course: 'AP Chemistry: Section 1' }] }))
  expect(toAdd(getState(), m, {})).toBe(2)
  update(merge(getState(), m))
  expect(getState().deadlines.filter((d) => !d.done)).toHaveLength(2)
  expect(toAdd(getState(), m, { 'AP Chemistry': 'skip' })).toBe(0)
})
test('another student is noticed', () => {
  take()
  expect(stranger(getState(), read(message({ who: 'cc33' })))).toBe('powerschool')
  expect(stranger(getState(), read())).toBeUndefined()
})
test('a course with two names is offered once, then remembered', () => {
  const m = message({ courses: [{ name: 'AP Chemistry' }, { name: 'Ceramics', terms: [{ term: 'Q1', grade: 'A' }] }, { name: 'Advisory' }, { name: 'Clay' }], work: [] }, { courses: [{ name: 'Ceramics: Section 2' }, { name: 'Clay: Block C' }], work: [] })
  const waiting = unplaced(getState(), read(m))
  expect(waiting.map((w) => [w.name, w.names.length, w.suggest])).toEqual([['Ceramics', 2, 'new'], ['Clay', 2, 'skip'], ['Advisory', 1, 'skip']])
  update(place(getState(), waiting, { Clay: 'chem' })); take(m)
  expect(getState().courses!.map((c) => c.name)).toEqual(['AP Chemistry', 'Ceramics'])
  expect(getState().picks!['Clay: Block C']).toBe('chem')
  expect(unplaced(getState(), read(m))).toEqual([])
})
test('the course page shows the same work once, with the link and the score', () => {
  take(message({ work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon, score: '19/20' }] }, { courses: [{ name: 'AP Chemistry: Section 1' }], work: [{ id: 's9', title: 'Lab report', course: 'AP Chemistry: Section 1', due: soon, link: '/assignment/9' }] }))
  expect(about(getState(), 'chem')!.graded).toMatchObject([{ score: '19/20', link: 'https://school.example/assignment/9' }])
})
test('work graded in PowerSchool is not homework, even when Schoology shows no score', () => {
  const schoology = { courses: [], work: [{ id: 's9', title: 'Lab report', course: 'AP Chemistry: Section 1', due: soon }] }
  const graded = { work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon, score: '19/20' }] }
  take(message(graded, schoology))
  expect(getState().deadlines).toEqual([])
  update({ school: undefined }); take(message({ work: [] }, schoology)); take(message(graded, schoology))
  expect(getState().deadlines.map((d) => d.done)).toEqual([true])
})
test('an older read from another computer changes nothing', () => {
  take(message({ at: 2000 }))
  expect(newer(getState(), read(message({ at: 1000 }))).at).toEqual({})
  expect(newer(getState(), read(message({ at: 3000 }))).work).toHaveLength(2)
})
test('a second site is asked about before it is added', () => {
  take()
  const both = read(message({ at: 3000 }, { courses: [], work: [{ id: 's9', title: 'x', course: 'AP Chemistry', due: soon }] }))
  expect(unasked(getState(), both)).toEqual(['schoology'])
  expect(newer(getState(), both).work.map((w) => w.id[0])).toEqual(['p', 'p'])
})
test('"Missing" where the score goes is not a score, and one missing mark wins over a zero elsewhere', () => {
  const one = (score: string) => ({ courses: [], work: [{ id: 's9', title: 'Lab report', course: 'AP Chemistry', due: soon, score }] })
  take(message({ work: [] }, one('Missing')))
  expect(getState().deadlines.map((d) => d.done)).toEqual([undefined])
  take(message({ at: 2000, work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: soon, score: '0/20', flags: ['missing'] }] }, one('0')))
  expect(getState().deadlines.map((d) => d.done)).toEqual([undefined])
})
test('an empty course that was left out is offered when work appears, and one the student left out is not', () => {
  const m = (work: object[]) => read(message({ courses: [{ name: 'Advisory' }, { name: 'Ceramics', terms: [{ term: 'Q1', grade: 'A' }] }], work }))
  update(place(getState(), unplaced(getState(), m([])), { Ceramics: 'skip' })); update(merge(getState(), m([])))
  expect(unplaced(getState(), m([]))).toEqual([])
  expect(unplaced(getState(), m([{ id: 'p5', title: 'Form', course: 'Advisory', due: soon }])).map((w) => w.name)).toEqual(['Advisory'])
})
test('a removed course takes no new work, and its school grade goes with a dropped class', () => {
  update({ courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'c1', name: 'Ceramics' }], picks: { Clay: 'c1' } })
  const clay = { courses: [{ name: 'Clay', terms: [{ term: 'Q1', grade: 'A' }] }], work: [{ id: 'p5', title: 'Pot', course: 'Clay', due: soon }] }
  take(message(clay))
  expect(getState().grades).toEqual({ 'c1': 'A (Q1)' })
  take(message({ at: 2000, courses: [{ name: 'AP Chemistry' }], work: [] }))
  expect(getState().grades).toEqual({})
  update({ deadlines: [], courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'c1', name: 'Ceramics', off: true }] })
  take(message({ at: 3000, ...clay }))
  expect(getState().deadlines).toEqual([])
})
test('with too much work, the newest stays', () => {
  const work = Array.from({ length: 2500 }, (_, i) => ({ id: 'p' + i, title: 'w' + i, course: 'AP Chemistry', due: i < 2499 ? past : soon }))
  expect(read(message({ work })).work[0].id).toBe('p2499')
})
test('work with no course name does not stop the save', () => {
  take(message({ work: [{ id: 'p1', title: 'x', due: soon }] }))
  expect(load()!.school!.work).toEqual([])
})
test('a link that is not a web page is dropped', () => {
  const links = ['javascript:alert(1)', 'data:text/html,x', 'http://school.example/x', '/assignment/1', '//other.example/x'].map((link, i) => ({ id: 's' + i, title: 'x', course: 'c', link }))
  expect(read(message({}, { work: links, courses: [] })).work.filter((w) => w.id[0] === 's').map((w) => w.link)).toEqual([undefined, undefined, undefined, 'https://school.example/assignment/1', 'https://other.example/x'])
})
test('the busiest student still fits in the online save, which stops at 1 MB', () => {
  const many = (letter: string) => Array.from({ length: 2000 }, (_, i) => ({ id: letter + i, title: 'Bài tập '.repeat(12) + i, course: 'AP Chemistry', due: soon, score: '10/10', group: 'Homework and classwork', link: '/course/1234567890/materials/gp/' + i }))
  take(message({ work: many('p') }, { courses: [], work: many('s'), materials: { 1: { items: many('m') } } }))
  expect(new TextEncoder().encode(JSON.stringify(load())).length).toBeLessThan(700_000)
})
test('anything at all from the extension is refused or can be saved', async () => {
  const junk = fc.anything({ maxDepth: 4 })
  const near = fc.record({ version: fc.constant(1), powerschool: fc.record({ site: junk, who: fc.oneof(fc.constant('aa11'), junk), at: fc.oneof(fc.constant(5), junk), state: junk, missed: junk, courses: fc.array(fc.record({ name: junk, terms: junk, email: junk })), work: fc.array(fc.record({ id: fc.oneof(fc.constant('p1'), junk), title: fc.oneof(fc.string(), junk), course: junk, due: fc.oneof(fc.constant(soon), junk), score: junk, flags: junk, link: junk })), history: junk, materials: junk }) })
  await fc.assert(fc.property(fc.oneof(junk, near), (m) => {
    box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], ready: true })
    const r = readMessage(m)
    if (!r) return
    update(merge(getState(), r))
    expect(load()).toEqual(getState())
  }), { numRuns: 300 })
})

test('when only one site is read again, moved work is not doubled and its topics stay', () => {
  const chem = [{ name: 'AP Chemistry' }], both = message({}, { courses: chem, work: [{ id: 's1', title: 'Lab report', course: 'AP Chemistry', due: soon }] })
  const only = (name: 'schoology' | 'powerschool') => ({ version: 1, [name]: { ...(both as unknown as Record<string, object>)[name], at: 2000 } })
  for (const name of ['schoology', 'powerschool'] as const) {
    update({ deadlines: [], school: undefined })
    take(both)
    update({ deadlines: getState().deadlines.map((d) => ({ ...d, day: TODAY + 3, edited: true, topics: ['6.4'] })) })
    take(only(name))
    expect(getState().deadlines.map((d) => [d.day, d.topics])).toEqual([[TODAY + 3, ['6.4']]])
  }
})
test('work the teacher moves is there once, on the new day, even before PowerSchool is opened again', () => {
  const later = isoOf(TODAY + 5), work = (on: string) => ({ courses: [{ name: 'AP Chemistry' }], work: [{ id: 's7', title: 'Lab report', course: 'AP Chemistry', due: on }] })
  const onlySchoology = (on: string) => { const { powerschool: _, ...m } = message({}, work(on)); return m }
  take(message({}, work(soon)))
  take(onlySchoology(later))
  const labs = () => getState().deadlines.filter((d) => d.title === 'Lab report').map((d) => [d.day, !!d.done])
  expect(labs()).toEqual([[TODAY + 5, false]])
  update({ deadlines: getState().deadlines.map((d) => ({ ...d, done: true })) })
  take(onlySchoology(isoOf(TODAY + 6)))
  expect(labs()).toEqual([[TODAY + 6, true]]) // handed in stays handed in
})

test('a day that does not exist is not a due date', () => {
  expect(read(message({ work: [{ id: 'p1', title: 'Sheet', course: 'AP Chemistry', due: '2027-02-31' }] })).work[0].on).toBeUndefined()
})

test('an emoji at the length limit is not cut in half, which the database refuses', () => {
  const title = read(message({ work: [{ id: 'p1', title: 'a'.repeat(159) + '\u{1F9EA}', course: 'AP Chemistry', due: soon }] })).work[0].title
  expect(title).toBe('a'.repeat(159))
})
test('the number promised before "Add to my week" is the number that arrives', () => {
  const m = read(), added = () => { const before = getState().deadlines.length; return merge(getState(), m).deadlines!.length - before }
  const both = () => [toAdd(getState(), m, {}), added()]
  expect(both()).toEqual([1, 1])
  update({ deadlines: [{ day: TODAY + 2, title: 'Lab report', course: 'chem' }] })
  expect(both(), 'the student typed it in already').toEqual([0, 0])
  update({ deadlines: [], picks: { 'AP Chemistry': 'skip' } })
  expect(both(), 'a course left out before').toEqual([0, 0])
})
test('"AP Chemistry" and "Chemistry" in one list do not stop the school’s courses', () => {
  update({ courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'c1', name: 'Chemistry' }] })
  expect(unplaced(getState(), read())).toEqual([])
  update(place(getState(), unplaced(getState(), read()), {})); take()
  expect(getState().deadlines.map((d) => d.course)).toEqual(['chem'])
})
test('a course that does not fit the full list changes nothing and says so', async () => {
  const ids = ['stats', 'chem', 'lit', 'span', 'calc', 'econ', ...Array.from({ length: 12 }, (_, i) => `c${i + 1}`)] as Course[]
  update({ courses: ids.map((id) => ({ id, name: `Class ${id}` })) })
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_: string, __: object, reply: (a: unknown) => void) => reply(message({ courses: [{ name: 'Pottery', grade: 'A' }], work: [] })) } })
  await check()
  const before = getState()
  accept({})
  vi.stubGlobal('chrome', undefined)
  expect(getState()).toBe(before)
  expect(port().error).toContain('Your list is full')
})
test('disconnecting works with no answer, and keeps what is the student’s', async () => {
  take()
  const { deadlines, courses } = getState()
  await disconnectSchool()
  expect(getState()).toMatchObject({ deadlines, courses })
  expect([getState().school, getState().grades, port().busy]).toEqual([undefined, undefined, false])
})
test('the name is read for the question and never saved', () => {
  const m = read(message({ name: 'Student A' }))
  expect(m.name.powerschool).toBe('Student A')
  update(merge(getState(), m))
  expect(box.get('semita.account')).not.toContain('Student A')
})

test('a teacher’s email is one plain address or nothing', () => {
  const email = (e: string) => read(message({ courses: [{ name: 'AP Chemistry', email: e }] })).courses[0].email
  expect(['a@b.test', 'a b@c.test', '"a"@b.test', 'a@b@c.test', '<a@b.test>'].map(email)).toEqual(['a@b.test', undefined, undefined, undefined, undefined])
})

test('work already in the week is not promised again after an email moved it, and a year ahead is the limit', () => {
  const one = (due: string) => read(message({ work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due, score: '' }] }))
  update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [{ title: 'Lab report', course: 'chem', day: 9, src: 'p1', edited: true }] })
  expect(toAdd(getState(), one(soon), {})).toBe(0)
  update({ deadlines: [] })
  expect([365, 366].map((day) => toAdd(getState(), one(isoOf(day)), {}))).toEqual([1, 0])
})

test('a read time of minus zero is saved as it is held', () => {
  take({ version: 1, powerschool: { who: 'aa11', at: -0, courses: [], work: [] } })
  expect(load()).toEqual(getState())
})
