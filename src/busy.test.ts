import { expect, test } from 'vitest'
import { deadlines, demoWeek } from './data'
import { squeeze } from './engine/planner'
import { addHours, checkBusy, matchesDeadline, missSession, parseBusy, parseHours, planTime, sessionFor, squeezeWeek, refusal } from './busy'
import type { Snapshot } from './store'

const week = (patch: Partial<Snapshot> = {}): Snapshot => ({
  plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: { 'Standard error': 0.41 }, testDay: 7, ready: true, startPlan: false, explain: 'diagram', ...patch,
})

test('only a plain sentence about whole days is read without the model', () => {
  expect(parseBusy("I'm busy the next 2 days")).toEqual({ type: 'block', from: 0, to: 1 })
  expect(parseBusy('busy for the next 30 days.')).toEqual({ type: 'block', from: 0, to: 6 })
  expect(parseBusy('I’m busy tomorrow')).toEqual({ type: 'block', from: 1, to: 1 })
  for (const s of ["I'm not busy tomorrow", 'busy today after 6', 'my test is tomorrow', 'next 0 days', 'busy next Friday', 'Tuesday and Thursday', 'soccer Tuesday', 'free Friday', '']) expect(parseBusy(s)).toBeNull()
  for (const [s, from, to] of [['busy Friday', 4, 4], ["I'll be away this weekend", 5, 6], ['sick today', 0, 0], ['for the next two days', 0, 1], ['Wednesday and Thursday', 2, 3], ['busy from tue to fri', 1, 4], ['today and tomorrow', 0, 1]] as const)
    expect(parseBusy(s)).toEqual({ type: 'block', from, to })
})

test('model answers outside the week or malformed are dropped', () => {
  expect(checkBusy({ type: 'block', from: -1, to: 9 })).toEqual({ type: 'block', from: 0, to: 6 })
  for (const c of [null, { type: 'block', from: 4, to: 2 }, { type: 'block', from: 8, to: 9 }, { type: 'block', from: 1.5, to: 2 }, { type: 'deadline', date: 0 }, { type: 'deadline', date: 1e12 }, { type: 'x' }])
    expect(checkBusy(c)).toBeNull()
  expect(checkBusy({ type: 'deadline', date: 4 })).toEqual({ type: 'deadline', date: 4 })
})

test('blocking Mon and Tue gives exactly the engine’s own squeeze', () => {
  const ours = squeezeWeek(week(), [0, 1], 7)
  expect(ours).toEqual({ plan: squeeze(demoWeek, { type: 'block', from: 0, to: 1 }).plan, moved: 4, shorter: 1, unplaced: 0, warnings: [], stayed: 0 })
})

test('a second squeeze never uses a day blocked earlier, even when the days are not adjacent', () => {
  const first = squeezeWeek(week(), [0, 1], 7)
  const second = squeezeWeek(week({ plan: first.plan }), [0, 1, 4], 7)
  expect(second.plan).toHaveLength(11)
  expect(second.plan.filter(s => [0, 1, 4].includes(s.day))).toEqual([])
  expect(second.moved).toBe(2)
  const split = squeezeWeek(week(), [1, 3], 7)
  expect(split.plan.filter(s => [1, 3].includes(s.day))).toEqual([])
  expect(split.moved).toBe(4)
})

test('an earlier test pulls only stats work before it, and a full week reports what does not fit', () => {
  const early = squeezeWeek(week(), [], 5)
  expect(early.plan.filter(s => s.course === 'stats').every(s => s.day < 5)).toBe(true)
  expect(early.moved).toBe(2)
  expect(early.plan.find(s => s.id === 'mixed')).toEqual(demoWeek.find(s => s.id === 'mixed'))
  expect(early.plan.find(s => s.id === 'light')).not.toHaveProperty('beforeDay', 5)
  expect(squeezeWeek(week(), [0, 1, 2, 3, 4, 5, 6], 7)).toMatchObject({ moved: 0, unplaced: 11 })
})

test('a missed session moves alone, later than itself and off blocked days', () => {
  const today = missSession(week(), 'se')
  expect(today.plan.find(s => s.id === 'se')).toMatchObject({ day: 0, start: 1000 })
  expect(today.plan.filter(s => s.id !== 'se')).toEqual(demoWeek.filter(s => s.id !== 'se'))
  const blocked = missSession(week({ blocked: [0, 1, 2] }), 'se')
  expect(blocked.plan.find(s => s.id === 'se')!.day).toBeGreaterThan(2)
  expect(blocked.warnings).toEqual([])
})

test('a finished session never moves, and nothing is placed over it', () => {
  // Finished: SE on Monday (then marked busy) and Mixed practice on Friday, past the new Friday test.
  const history = [{ day: 0, start: 960, done: true }, { day: 4, start: 960, done: true }]
  const at = (plan: typeof demoWeek, id: string) => plan.find(s => s.id === id)
  const { plan, moved } = squeezeWeek(week({ history }), [0, 1], 4)
  expect(plan).toHaveLength(11)
  expect(at(plan, 'se')).toEqual(at(demoWeek, 'se'))
  expect(at(plan, 'mixed')).toEqual(at(demoWeek, 'mixed'))
  expect(moved).toBe(plan.filter(s => s.day !== at(demoWeek, s.id)!.day).length)
  const missed = missSession(week({ history, blocked: [0, 1, 2, 3, 5, 6], plan: demoWeek.map(s => s.id === 'lab' ? { ...s, beforeDay: undefined } : s) }), 'lab').plan
  expect(at(missed, 'se')).toEqual(at(demoWeek, 'se'))
  expect(at(missed, 'lab')).toMatchObject({ day: 4, start: 1015 })
})

test('replanning ranks reviews by the mastery Practice saved, not the one on the session', () => {
  const [se] = demoWeek
  const plan = [se, { ...se, id: 'b', skill: 'Binomial probability', start: 1020, mastery: 0.67 }]
  const order = (mastery: Snapshot['mastery']) => [...squeezeWeek(week({ plan, mastery }), [0], 7).plan].sort((a, b) => a.day - b.day || a.start - b.start).map(s => s.id)
  expect(order({ 'Standard error': 0.41, 'Binomial probability': 0.67 })).toEqual(['se', 'b'])
  expect(order({ 'Standard error': 0.9, 'Binomial probability': 0.67 })).toEqual(['b', 'se'])
})

test('a squeeze never uses the part of today that has passed', () => {
  const plan = [{ ...demoWeek[1], id: 'evening', start: 975, dur: 345, beforeDay: undefined }, demoWeek[2]]
  expect(squeezeWeek(week({ plan }), [1, 2, 3, 4, 5, 6], 7)).toMatchObject({ moved: 0, unplaced: 1 })
})

test('the busy bar refuses other courses’ dates and sentences about free time', () => {
  const move = { type: 'deadline', date: 4 } as const, block = { type: 'block', from: 1, to: 1 } as const
  for (const text of ['My chemistry lab report moved to Friday', 'My chem quiz got pushed to Friday', 'My United States History test moved to Friday', 'My stats homework is now due Thursday'])
    expect(refusal(text, move)).toMatch(/Inbox/)
  for (const text of ['The Unit 4 test moved to Friday', 'my stats test is now Friday', 'the test is Friday', 'Test moved to Friday']) expect(refusal(text, move)).toBeNull()
  for (const text of ["I'm free tomorrow", "I'm not busy tomorrow", 'I am free again on Tuesday']) expect(refusal(text, block)).toMatch(/busy/)
  for (const text of ["I'm not free tomorrow", "I won’t be free tomorrow", 'robotics on Friday']) expect(refusal(text, block)).toBeNull()
})

test('the preview counts sessions that get shorter', () => {
  expect(squeezeWeek(week(), [0, 1], 7).shorter).toBe(1) // Lab 3, 45 to 40
  expect(squeezeWeek(week(), [0, 1, 2, 3, 4], 7).shorter).toBeGreaterThan(1)
})

test('a due date gets one session before it, moving nothing, or none when the week is full', () => {
  const quiz = { day: 4, title: 'Grammar quiz', course: 'span' as const }
  const plan = planTime(week(), quiz)!
  const added = plan.find((s) => s.title === quiz.title)!
  expect(added).toMatchObject({ course: 'span', dur: 45, beforeDay: 4 })
  expect(added.day >= 0 && added.day < 4).toBe(true)
  expect(plan.filter((s) => s !== added)).toEqual(expect.arrayContaining(demoWeek))
  expect(sessionFor(week({ plan }), quiz)).toEqual(added)
  expect(planTime(week({ blocked: [0, 1, 2, 3, 4, 5, 6] }), quiz)).toBeNull()
  expect(planTime(week(), { ...quiz, day: 20 })!.find((s) => s.title === quiz.title)).not.toHaveProperty('beforeDay')
})

test('busy hours are read on one day, and unclear ones are left alone', () => {
  // Monday 4:00 PM is now. Weekdays have school until 3:10.
  const h = (n: number) => n * 60
  for (const [text, day, start, end] of [
    ['busy tomorrow 4 to 6', 1, h(16), h(18)], ["I'm busy tomorrow from 4:30 to 6", 1, 990, h(18)], ['Friday 7-8:30pm', 4, h(19), 1230], ['busy 5 to 6 on Thursday', 3, h(17), h(18)],
    ['I’ll be away Saturday 11 to 1pm', 5, h(11), h(13)], ['wed after 6', 2, h(18), h(24)], ['busy today after 7pm', 0, h(19), h(24)], ['Tue 16:00–17:30', 1, h(16), 1050],
    ['busy today 2 to 5', 0, h(14), h(17)], ['Tuesday between 11 and 1', 1, h(11), h(13)], ['Tuesday 9 to 11', 1, h(21), h(23)], ['Tuesday 10 to 2pm', 1, h(10), h(14)], ['Sunday 9am to 11am', 6, h(9), h(11)], ['tomorrow, 12 to 2', 1, h(12), h(14)],
  ] as const) {
    expect(parseHours(text), text).toEqual({ title: 'Busy', own: true, day, start, dur: end - start })
  }
  for (const text of ['busy tomorrow', 'busy today 1 to 3', 'busy mon and tue 4 to 6', 'not busy tomorrow 4 to 6', 'free tomorrow 4 to 6', 'busy tomorrow 6 to 6', 'busy tomorrow 25 to 26', 'busy tomorrow 13pm to 2pm', 'Jan 12 to 14', '4 to 6', '']) expect(parseHours(text), text).toBeNull()
  expect(refusal('busy mon and tue 4 to 6pm', { type: 'block', from: 0, to: 1 })).toMatch(/part of a day/)
})

test('busy hours move only what they cover, and that session goes elsewhere', () => {
  const lit = demoWeek.find((s) => s.day === 1)!
  const { plan, moved, unplaced } = addHours(week(), [{ title: 'Busy', own: true, day: 1, start: lit.start, dur: lit.dur }])
  expect([plan.length, moved, unplaced]).toEqual([11, 1, 0])
  expect(plan.filter((s) => s.id !== lit.id)).toEqual(demoWeek.filter((s) => s.id !== lit.id))
  const now = plan.find((s) => s.id === lit.id)!
  expect(now.day === 1 && now.start < lit.start + lit.dur && now.start + now.dur > lit.start).toBe(false)
})

test('busy hours that only touch a session, or cover finished or past work, move nothing', () => {
  const lit = demoWeek.find((s) => s.day === 1)!, busy = { title: 'Busy', own: true as const, day: 1 }
  for (const [start, dur] of [[lit.start - 60, 60], [lit.start + lit.dur, 60]]) expect(addHours(week(), [{ ...busy, start, dur }])).toMatchObject({ plan: demoWeek, moved: 0 })
  expect(addHours(week(), [{ ...busy, day: 2, start: lit.start, dur: lit.dur }]).plan.find((s) => s.id === lit.id), 'another day').toEqual(lit)
  expect(addHours(week(), [{ ...busy, start: lit.start + lit.dur - 1, dur: 60 }]).moved, 'one shared minute').toBe(1)
  const earlier = { ...lit, id: 'earlier', day: 0, start: 915, dur: 30 } // today at 3:15 PM, and it is 4:00 PM now
  expect(addHours(week({ plan: [earlier, ...demoWeek] }), [{ ...busy, day: 0, start: 900, dur: 60 }]).plan[0]).toEqual(earlier)
})

test('a due date finds its own session: same course, title and day', () => {
  const quiz = { day: 4, title: 'Quiz', course: 'span' as const }, s = { ...demoWeek[0], title: 'Quiz', course: 'span' as const, beforeDay: 4 }
  expect(matchesDeadline(s, quiz)).toBe(true)
  expect(matchesDeadline({ ...s, beforeDay: undefined }, quiz)).toBe(true)
  for (const other of [{ course: 'chem' as const }, { title: 'Test' }, { beforeDay: 3 }]) expect(matchesDeadline({ ...s, ...other }, quiz), JSON.stringify(other)).toBe(false)
  expect(planTime(week(), { ...quiz, day: 6 })!.find((x) => x.title === 'Quiz')!.beforeDay, 'due on Sunday').toBe(6)
  expect(checkBusy({ type: 'deadline', date: 365 })).toEqual({ type: 'deadline', date: 365 })
  expect(checkBusy({ type: 'deadline', date: 366 })).toBeNull()
})

test('missing a session that ran to midnight or past it moves it on', () => {
  for (const start of [1200, 1380, 1410]) {
    const s = week({ plan: [{ id: 'x', title: 'x', course: 'stats', day: 0, start, dur: 60 }] })
    const { day, start: at } = missSession(s, 'x').plan[0]
    expect(day * 1440 + at, `from minute ${start}`).toBeGreaterThanOrEqual(start + 60)
  }
})

test('the edges of a day: noon, 11 PM and a test on Sunday', () => {
  expect(parseHours('busy tomorrow 12pm to 2pm')).toMatchObject({ day: 1, start: 720, dur: 120 })
  expect(parseHours('busy tomorrow 23:00 to 23:30')).toMatchObject({ day: 1, start: 1380, dur: 30 })
  const last = { id: 'x', title: 'Last look', course: 'stats' as const, day: 6, start: 960, dur: 30 }
  expect(squeezeWeek(week({ plan: [last], testDay: 6 }), [], 6).plan[0].day).toBeLessThan(6)
})

test('work due today still gets time today, with no limit that would push it out', () => {
  const plan = planTime(week({ plan: [], deadlines: [] }), { title: 'Worksheet', course: 'chem', day: 0 })
  expect(plan).toMatchObject([{ title: 'Worksheet', day: 0 }])
  expect(plan![0].beforeDay).toBeUndefined()
})
