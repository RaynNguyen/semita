import { beforeEach, expect, test, vi } from 'vitest'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { isoOf, TODAY } = await import('./data')
const { getState, reset, update } = await import('./state')
const { merge, newer, plainName, readMessage, toAdd } = await import('./school')

// The limits of what a message may bring in. school.test.ts holds the everyday cases.
const soon = isoOf(TODAY + 2)
const item = (id: string, more: object = {}) => ({ id, title: 'Sheet ' + id, course: 'AP Chemistry', due: soon, ...more })
const site = (more: object) => ({ site: 'https://school.test', who: 'aa', at: 1000, state: 'ok', ...more })
const read = (power?: object, schoology?: object) => readMessage({ version: 1, ...(power && { powerschool: site(power) }), ...(schoology && { schoology: site(schoology) }) })!
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))
beforeEach(() => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true }) })

test('40 courses, 900 items and 120 past grades are kept, and one more is not', () => {
  const sizes = (n: number) => {
    const r = read({ courses: many(n + 40, (i) => ({ name: 'Class ' + i })).slice(0, n), work: many(n + 900, (i) => item('p' + i)).slice(0, 860 + n), history: many(80 + n, (i) => ({ course: 'Old ' + i, grade: 'A' })) })
    return [r.courses.length, r.work.length, r.history.length]
  }
  expect(sizes(39)).toEqual([39, 899, 119])
  expect(sizes(40)).toEqual([40, 900, 120])
  expect(sizes(41)).toEqual([40, 900, 120])
})

test('a link of 200 letters is kept whole, and a longer one is left out, never cut', () => {
  const link = (n: number) => read({ work: [item('p1', { link: '/'.padEnd(n, 'a') })] }).work[0].link
  expect(link(200)).toBe('https://school.test/'.padEnd('https://school.test'.length + 200, 'a'))
  expect(link(201)).toBeUndefined()
})

test('an id is one of s, p or m and then only digits', () => {
  const ids = ['s1', 'p2', 'm3', 'x1', 'p', 'p1a', 'P1', 'xs1', 's1x']
  expect(read(undefined, { work: ids.map((id) => item(id)) }).work.map((w) => w.id).sort()).toEqual(['m3', 'p2', 's1'])
})

test('a site never read to the end brings nothing, and still says how it went', () => {
  for (const half of [{ who: '' }, { at: NaN }, { at: '5' }]) {
    const r = read({ ...half, state: 'signedOut', courses: [{ name: 'Ceramics' }], work: [item('p1')] })
    expect([r.courses, r.work, r.who, r.at, r.state]).toEqual([[], [], {}, {}, { powerschool: 'signedOut' }])
  }
})

test.each([
  ['incomplete beside a score', { flags: ['incomplete'], score: '5/10' }, 1],
  ['not submitted', { score: 'Not submitted' }, 1],
  ['pending', { score: 'Pending' }, 1],
  ['late, no score', { flags: ['late'] }, 1],
  ['exempt', { flags: ['exempt'] }, 0],
  ['excused', { score: 'Excused' }, 0],
  ['a word that only starts like "not"', { score: 'Notable 9/10' }, 0],
])('still to hand in: %s', (_, more, open) => {
  const r = read({ work: [item('p1', more)] })
  expect(toAdd(getState(), r, {})).toBe(open)
  expect(merge(getState(), r).deadlines).toHaveLength(open)
})

test('work due on this week’s Monday is in the promised number', () => {
  const r = read({ work: [item('p1', { due: isoOf(0) }), item('p2', { due: isoOf(-1) })] })
  expect(toAdd(getState(), r, {})).toBe(1)
  expect(merge(getState(), r).deadlines!.map((d) => d.day)).toContain(0)
})

test('a later read saves its own time, and one of the same moment is not newer', () => {
  update(merge(getState(), read({ at: 1000 })))
  expect(newer(getState(), read({ at: 1000 })).at).toEqual({})
  update(merge(getState(), read({ at: 2000 })))
  expect(getState().school!.at.powerschool).toBe(2000)
})

test('when the grades and the materials give one item two dates, the grades page wins', () => {
  const r = read(undefined, { work: [item('s1', { due: soon })], materials: { 9: { items: [item('s1', { due: isoOf(TODAY + 5), link: '/a' })] } } })
  expect(r.work).toEqual([expect.objectContaining({ id: 's1', on: soon, link: 'https://school.test/a' })])
})

test('a colon without a space is part of the course name', () => {
  expect(plainName('Period 1:2 Art')).toBe('Period 1:2 Art')
  expect(plainName('Ceramics: Section 2')).toBe('Ceramics')
})

test('after only Schoology is read again, work in both places still comes from Schoology', () => {
  update(merge(getState(), read({ work: [item('p1', { title: 'Lab' })] }, { work: [item('s9', { title: 'Lab' })] })))
  update({ deadlines: [] }) // nothing in the week holds its place
  update(merge(getState(), read(undefined, { at: 2000, work: [item('s9', { title: 'Lab' })] })))
  expect(getState().deadlines.map((d) => d.src)).toEqual(['s9'])
})
