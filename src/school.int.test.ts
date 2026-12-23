import { beforeEach, expect, test, vi } from 'vitest'
import ics from './connect/schoology.ics?raw'
import csv from './connect/powerschool-mock.csv?raw'

// School reads, chosen files and confirmed emails against the same week.
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 0, 11, 16)) // a Monday, so day 4 is Friday
const { applyEmail } = await import('./applyEmail')
const { planTime } = await import('./busy')
const { removeWork, sessionOf } = await import('./due')
const { addSchoolwork, readFiles } = await import('./imports')
const { getState, reset, update } = await import('./state')
const { load } = await import('./store')
const { accept, check, merge, readMessage } = await import('./school')

const names = { chem: 'Chemistry', lit: 'Literature', span: 'Spanish', stats: 'Statistics' }
beforeEach(() => { box.clear(); reset(); update({ courses: Object.entries(names).map(([id, name]) => ({ id: id as 'chem', name })), deadlines: [], plan: [], ready: true }) })

/** Both sites as the extension hands them over. */
const message = (at: number, work: { id: string; title: string; course: string; due: string; score?: string }[]) => {
  const site = (mine: boolean) => ({ site: 'https://school.test', who: mine ? 'pp' : 'ss', at, state: 'ok', courses: Object.values(names).map((name) => ({ name })), work: work.filter((w) => (w.id[0] === 'p') === mine) })
  return { version: 1, powerschool: site(true), schoology: site(false) }
}
const take = (m: unknown) => update(merge(getState(), readMessage(m)!))

// The teacher's lab, with a session the student planned the day before it is due.
const labOn = (at: number, due: string) => message(at, [{ id: 's1', title: 'Lab report', course: 'Chemistry', due }, { id: 'p1', title: 'Lab report', course: 'Chemistry', due }])
const lab = () => getState().deadlines.find((d) => d.title === 'Lab report')
function planned() {
  take(labOn(1000, '2027-01-15'))
  update({ plan: [{ id: 'lab-time', title: 'Lab report', course: 'chem', day: 3, start: 960, dur: 45, beforeDay: 4 }] })
}

test('a read that changes nothing leaves the planned time with its work', () => {
  planned(); take(labOn(2000, '2027-01-15'))
  expect(sessionOf(getState(), lab()!)?.id).toBe('lab-time')
})
test.each([['earlier', '2027-01-14'], ['earlier than its session', '2027-01-13'], ['later', '2027-01-19']])('when the school moves a due date %s, the planned time goes along', (_, due) => {
  planned(); take(labOn(2000, due))
  const session = sessionOf(getState(), lab()!)!
  expect(session.beforeDay).toBe(lab()!.day)
  expect(session.day).toBeLessThan(lab()!.day)
  expect(load()).toEqual(getState())
})
test('work the school removes leaves Homework', () => {
  planned(); take(message(2000, []))
  expect(getState().deadlines).toEqual([])
})

const files = () => readFiles([{ name: 'schoology.ics', text: ics }, { name: 'powerschool.csv', text: csv }], 'America/New_York')
function addFiles() {
  const found = files(), made = addSchoolwork(found.items, getState().deadlines, {}, getState().picks)
  update({ deadlines: made.deadlines })
  return made.rows
}
const titles = () => getState().deadlines.map((d) => d.title).sort()

test('homework from a file stays one item when the extension reads the same', async () => {
  expect(files().items.map((x) => x.title).sort()).toEqual(['Essay outline', 'Lab 3 report', 'Vocabulary quiz'])
  expect(files().errors).toHaveLength(1) // the entry with no date
  addFiles()
  expect(titles()).toEqual(['Essay outline', 'Lab 3 report', 'Vocabulary quiz'])

  const work = [{ id: 's1', title: 'Lab 3 Report due', course: 'Chemistry', due: '2027-01-14' }, { id: 's2', title: 'Vocab quiz', course: 'Spanish', due: '2027-01-15' }, { id: 'p1', title: 'Lab 3 report', course: 'Chemistry', due: '2027-01-14' }]
  let at = 1000
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_: string, __: object, reply: (a: unknown) => void) => reply(message(at, work)) } })
  await check(); accept({})
  expect(titles()).toEqual(['Essay outline', 'Lab 3 report', 'Vocabulary quiz'])

  update(removeWork(getState(), getState().deadlines.find((d) => d.title === 'Vocabulary quiz')!))
  expect(load()).toEqual(getState())
  at = 2000; await check()
  vi.stubGlobal('chrome', undefined)
  expect(getState().school!.at.schoology).toBe(2000)
  expect(titles()).toEqual(['Essay outline', 'Lab 3 report'])
  expect(addFiles().find((r) => r.title === 'Vocabulary quiz')!.status).toBe('known')
  expect(titles()).toEqual(['Essay outline', 'Lab 3 report'])
})

// Only the demo and the private copy read emails.
const essay = () => getState().deadlines.find((d) => d.title === 'Essay outline')!
function movedByEmail() {
  addFiles()
  update({ plan: planTime(getState(), essay())! })
  update(applyEmail(getState(), { kind: 'moved', title: 'Essay outline', course: 'lit', date: '2027-01-14', quote: '' }))
}
test('an email that moves work from a file takes its planned time along, and it is saved', () => {
  movedByEmail()
  expect([essay().day, sessionOf(getState(), essay())?.beforeDay]).toEqual([3, 3])
  expect(load()).toEqual(getState())
})
// Work from a file has no id and is matched by its day, so the old day looks like new work.
test.fails('BUG (demo and private copy only): the same file again adds work an email had moved', () => {
  movedByEmail()
  expect(addFiles().find((r) => r.title === 'Essay outline')!.status).toBe('known')
})

test('when the school makes work due today, its planned time stays and has no limit left', () => {
  planned(); take(labOn(2000, '2027-01-11'))
  expect(lab()!.day).toBe(0)
  expect(getState().plan).toMatchObject([{ id: 'lab-time', day: 3 }])
  expect(getState().plan[0].beforeDay).toBeUndefined()
})
