import { expect, test, vi } from 'vitest'
import { makeRoom, planTopics, squeezeWeek } from './busy'
import { DAY_LIMIT, dayMinutes, deadlines, demoWeek, LAST_DATE_DAY, NOW, TODAY, type Session } from './data'
import type { Snapshot } from './store'
import { addToTopic, answerTopic, askable, classes, courseFor, discardQuestion, keyOf, makeTest, maps, markKnown, markUnknown, newNumbers, pace, plannedFor, statusAt, testsFor, topicsOf, type Video } from './topics'

// Every real topic has questions by now, so one is made bare here.
vi.mock('./questions', async (original) => {
  const real = await original<typeof import('./questions')>()
  return { ...real, hasQuestions: (key: string) => key !== 'Chemistry 9.8' && real.hasQuestions(key) }
})

const words = (s: string) => new Set((s.toLowerCase().replace(/’|'/g, '').normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z]{3,}/g) ?? []).map((w) => w.replace(/(ies|s|ic|al)$/, ''))
  .filter((w) => !/^(the|and|for|with|from|what|you|need|know|chem|chemistry|topic|unit|micro|macro|microeconomic|macroeconomic|introduction|propert|practice|statistic|lesson|complete|guided|note|problem|test|ap)$/.test(w)))

/** Every topic number a title claims. "Micro 2.1/Macro 1.4" counts only the half about this class. */
function claims(title: string, ap: string) {
  const text = !ap.endsWith('economics') ? title : [...title.matchAll(/(micro|macro)[a-z]*(?:\s*\/\s*(micro|macro)[a-z]*)?\s*(?:topics?\s*)*([\d./&, and-]+[AB]?(?:\/\d\.\d+[AB]?)?)/gi)]
    .filter((m) => [m[1], m[2]].some((side) => side && ap.toLowerCase().startsWith(side.toLowerCase()))).map((m) => m[3]).join(' ')
  const found = [...text.matchAll(/(?<![\d.])(\d\.\d{1,2})(?!\d)/g)].map((m) => m[1])
  for (const [, unit, list] of title.matchAll(/Unit (\d),? Topics? ([\d ,&a-d–-]+(?:and \d+)?)/gi)) {
    const n = [...list.matchAll(/\d{1,2}/g)].map(Number)
    const all = /\d\s*[-–]\s*\d/.test(list) ? Array.from({ length: n.at(-1)! - n[0] + 1 }, (_, i) => n[0] + i) : n
    found.push(...all.map((i) => `${unit}.${i}`))
  }
  return found
}

// Read by hand on 2026-12-22: the title says the same thing in other words.
const checked = new Set([
  '-Zr5T6RdSLc 3.9', '0goaDsXV56w 5.9', 'fwe9ApxkxSU 6.2', 'yf7ZD9bOQC0 7.2', 'H8kHwEN4SbM 8.9',
  'i4IqrxlrgDw 2.5', 'nFkcOaPpRHk 3.8', 'g2bG4AdDbKM 3.11', 'HhH15-vkgeY 4.2', 'OEvI8yiSnxE 4.7',
  'Zmhdr-8E1Mo 6.1', 'uVnJHXhq4q4 8.1', 'XsujflbbkSI 9.3', 'b62b73XSOZw 9.7', 'deUqLLiu_CI 1.1',
  'blyY6hNJPb4 2.4', 'eylEJ8OKFKE 2.5', 'V0tIOqU7m-c 2.7', 'V0tIOqU7m-c 1.6', 'Qtbgdvenn4o 2.8',
  'N6Um4yM6fcU 3.6', 'w0HbGX0KFFM 3.6', 'MjpSKZoQDoY 3.6', 'JRAOeC2yUJM 4.6',
])
const problem = (ap: string, n: string, name: string, v: Video) =>
  !claims(v.title, ap).includes(n) ? `${ap} ${n}: number not in "${v.title}"`
    : ![...words(name)].some((w) => words(v.title).has(w)) && !checked.has(`${v.id} ${n}`) ? `${ap} ${n} ${name}: subject not in "${v.title}" ${v.id}` : null

test('the four AP maps are complete, and every video names its topic by number and by subject', () => {
  expect(Object.entries(maps).map(([ap, units]) => [ap, units!.length, topicsOf(ap).length])).toEqual([['Chemistry', 9, 91], ['Microeconomics', 6, 36], ['Macroeconomics', 6, 42], ['Statistics', 5, 55]])
  const problems: (string | null)[] = []
  for (const [ap, units] of Object.entries(maps)) units!.forEach((u, i) => {
    expect(u.n).toBe(i + 1)
    expect(u.khan).toMatch(/^https:\/\/www\.khanacademy\.org\/[\w/:-]+$/)
    expect(u.review.title).toMatch(new RegExp(`Unit ${u.n}\\b`))
    u.topics.forEach((t, j) => {
      expect(t.n).toBe(`${u.n}.${j + 1}`)
      expect(t.videos.length).toBeGreaterThan(0)
      expect(new Set(t.videos.map((v) => v.id)).size).toBe(t.videos.length)
      for (const v of [u.review, ...t.videos]) { expect(v.id).toMatch(/^[\w-]{11}$/); expect(v.min).toBeGreaterThan(0) }
      problems.push(...t.videos.map((v) => problem(ap, t.n, t.name, v)))
    })
  })
  expect(problems.filter(Boolean)).toEqual([])
})

test('a wrong number and last year’s numbering are both caught', () => {
  const v = maps.Chemistry![5].topics[3].videos[0]
  expect(problem('Chemistry', '6.4', 'Heat Capacity and Calorimetry', v)).toBeNull()
  expect(problem('Chemistry', '6.5', 'Energy of Phase Changes', v)).toMatch('number')
  const old = { id: 'OohDOL5M6nw', by: '', min: 8, title: 'Linear Regression Models Explained for AP Statistics Topic 2.6' }
  expect(problem('Statistics', '2.6', 'Conditional Probability', old)).toMatch('subject')
})

const base: Snapshot = { plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'diagram' }
const session = (n: string) => ({ id: n, title: n, course: 'chem' as const, topic: keyOf('Chemistry', n), day: -1, start: -1, dur: 30 })
const clash = (plan: Session[]) => plan.some((a) => plan.some((b) => a !== b && a.day >= 0 && a.day === b.day && a.start < b.start + b.dur && b.start < a.start + a.dur))

test('planning a unit keeps the order, never double-books or overfills a day, and survives busy days', () => {
  const unit = maps.Chemistry![5].topics.map((t) => session(t.n))
  const { plan, added } = planTopics(base, unit)
  expect(added).toBeGreaterThan(2)
  expect(added).toBeLessThan(unit.length)
  const mine = plan.filter((s) => s.topic?.startsWith('Chemistry'))
  expect(mine.map((s) => s.topic)).toEqual(unit.slice(0, added).map((s) => s.topic))
  expect(mine.every((s) => s.dur === 30)).toBe(true)
  expect(clash(plan)).toBe(false)
  expect(Math.max(...dayMinutes(plan))).toBeLessThanOrEqual(DAY_LIMIT)
  expect(plan.filter((s) => !s.topic?.startsWith('Chemistry')).map(({ id, day, start, dur }) => [id, day, start, dur])).toEqual(demoWeek.map(({ id, day, start, dur }) => [id, day, start, dur]))
  const squeezed = squeezeWeek({ ...base, plan }, [1, 2], 7).plan
  expect(squeezed).toHaveLength(plan.length)
  expect(clash(squeezed)).toBe(false)
  expect(squeezed.filter((s) => s.topic).length).toBe(plan.filter((s) => s.topic).length)
})

test('topics stay in teaching order when the calendar pushes some of them', () => {
  const empty = { ...base, plan: [] }
  const { plan } = planTopics(empty, maps.Chemistry![5].topics.map((t) => session(t.n)))
  const first = plan[0]
  const moved = makeRoom({ ...empty, plan, events: [{ title: 'Match', day: first.day, start: 840, dur: 600 }] }).plan
  expect(moved.some((s) => s.day === first.day)).toBe(false)
  expect(moved.map((s) => s.topic)).toEqual(plan.map((s) => s.topic))
  expect(clash(moved)).toBe(false)
})

const q = (prompt: string) => ({ prompt, quote: 'a b c', correct: 'A' as const, choices: (['A', 'B', 'C', 'D'] as const).map((k) => ({ k, text: k, mistake: k === 'A' ? '' : 'x' })) })
test('answers decide a topic’s status, and the last one plans its review and finishes its session', () => {
  const key = 'Chemistry 6.4'
  let state: Snapshot = { ...base, topics: { [key]: { notes: 'n', questions: [q('1'), q('2')] } }, plan: [...demoWeek, { ...session('6.4'), day: 0, start: 1020 }] }
  expect(statusAt(state, key)).toBe('started')
  state = { ...state, ...answerTopic(state, key, 0, true) }
  expect([state.history.length, state.topics![key].card]).toEqual([0, undefined])
  state = { ...state, ...answerTopic(state, key, 1, false) }
  expect(statusAt(state, key)).toBe('started')
  expect(state.history).toEqual([{ id: '6.4', day: 0, start: 1020, done: true }])
  expect(plannedFor(state, key)).toMatchObject({ title: 'Review · 6.4 Heat Capacity and Calorimetry', course: 'chem', day: 1 })
  expect(clash(state.plan)).toBe(false)
  const reviews = state.plan.length
  state = { ...state, ...answerTopic(state, key, 1, true) }
  expect([statusAt(state, key), state.plan.length]).toEqual(['known', reviews]) // one rating a day
  expect(statusAt({ ...state, ...answerTopic({ ...state, topics: { [key]: { ...state.topics![key], known: true } } }, key, 0, false) }, key)).toBe('started')
  expect(state.topics![key].questions![0].at).toBe(NOW)
})

test('pace, tests and class names', () => {
  const state = { ...base, markers: { Chemistry: '1.3' }, topics: { 'Chemistry 1.1': { known: true }, 'Chemistry 1.5': { notes: 'x' } } }
  expect(pace(state, 'Chemistry')).toEqual({ ahead: 2, behind: 2 })
  expect(pace(state, 'Statistics')).toBeNull()
  expect(makeTest('Chemistry', '6.1', '6.9', 11)).toMatchObject({ title: 'Unit 6 test', day: 11, course: 'chem' })
  expect(makeTest('Chemistry', '6.2', '7.1', 11)).toMatchObject({ title: 'Test on 6.2 to 7.1', topics: expect.arrayContaining(['Chemistry 6.9', 'Chemistry 7.1']) })
  expect(() => makeTest('Chemistry', '6.2', '6.1', 11)).toThrow()
  expect(() => makeTest('Chemistry', '6.1', '6.2', 0)).toThrow()
  const read = { ...base, deadlines: [{ day: 9, title: 'Unit 6 Test', course: 'chem' as const }, { day: 9, title: 'Unit 5 HW', course: 'chem' as const }, { day: 9, title: 'Unit 2 test', course: 'econ' as const }, { day: 9, title: 'Macro Unit 2 test', course: 'econ' as const }] }
  expect(testsFor(read, 'Chemistry').map((t) => [t.title, t.topics.length])).toEqual([['Unit 6 Test', 9]])
  expect([testsFor(read, 'Microeconomics').length, testsFor(read, 'Macroeconomics').length]).toEqual([0, 1])
  expect(testsFor(base, 'Statistics').map((t) => [t.title, t.topics.length])).toEqual([['Unit 4 test', 10]])
  expect(classes(base)).toEqual(['Statistics', 'Chemistry', 'Microeconomics', 'Macroeconomics'])
  expect([courseFor('Macroeconomics'), courseFor('Chemistry'), courseFor('Latin')]).toEqual(['econ', 'chem', undefined])
})

const lesson = (n: string, extra = {}) => ({ id: n, title: n, topic: `Chemistry ${n}`, course: 'chem' as const, day: -1, start: -1, dur: 30, ...extra })
const orderOf = (plan: Snapshot['plan']) => plan.filter((s) => s.topic?.startsWith('Chemistry') && s.day >= 0).sort((a, b) => a.day - b.day || a.start - b.start).map((s) => s.id)

test('a unit keeps its order around a test on some of its topics, and after a squeeze', () => {
  const unit = (extra: (n: string) => object = () => ({})) => planTopics(base, topicsOf('Chemistry').filter((t) => t.n.startsWith('6.')).map((t) => lesson(t.n, extra(t.n)))).plan
  // Plain order would put 6.4 on the day of its test, so the tested topics go first, still in order.
  expect(orderOf(unit((n) => (n === '6.3' || n === '6.4' ? { beforeDay: 6 } : {})))).toEqual(['6.3', '6.4', '6.1', '6.2', '6.5'])
  // Whatever days are lost, free days stay as they were and the topics that had to move keep their order.
  const plan = unit(), was = new Map(plan.map((s) => [s.id, s]))
  for (let mask = 1; mask < 128; mask++) {
    const blocked = [0, 1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << d)), after = squeezeWeek({ ...base, plan }, blocked, 7).plan
    for (const s of plan) if (!blocked.includes(s.day)) expect(after.find((x) => x.id === s.id)).toEqual(s)
    const went = orderOf(after).filter((id) => blocked.includes(was.get(id)!.day))
    expect(went, `busy ${blocked}`).toEqual([...went].sort())
  }
  const near = planTopics({ ...base, plan: [] }, [lesson('6.1'), lesson('6.2'), lesson('6.3', { beforeDay: 1 }), lesson('6.4', { beforeDay: 2 })])
  expect(near.plan.every((s) => s.beforeDay === undefined || s.day < s.beforeDay)).toBe(true)
  // Both fit before their days, so the unit's own order wins over the earlier day.
  expect(orderOf(planTopics({ ...base, plan: [] }, [lesson('6.1', { beforeDay: 6 }), lesson('6.2', { beforeDay: 5 })]).plan)).toEqual(['6.1', '6.2'])
})

test('saving a page twice updates it, and another page is added below', () => {
  const once = { ...base, ...addToTopic(base, 'Chemistry 6.1', 'page one', [q('1')]) }
  const twice = { ...base, ...addToTopic(once, 'Chemistry 6.1', 'page one, longer', [q('1'), q('2')], 'page one') }
  expect(twice.topics['Chemistry 6.1']).toMatchObject({ notes: 'page one, longer', questions: [{ prompt: '1' }, { prompt: '2' }] })
  expect(addToTopic(twice, 'Chemistry 6.1', 'page one, longer', []).topics['Chemistry 6.1'].notes).toBe('page one, longer')
  expect(addToTopic(twice, 'Chemistry 6.1', 'page two', [], 'page one, longer').topics['Chemistry 6.1'].notes).toBe('page one, longer\n\npage two')
})

test('discarding the last open question still plans the review', () => {
  const key = 'Chemistry 6.4'
  let state: Snapshot = { ...base, topics: { [key]: { questions: [q('1'), q('2')] } } }
  state = { ...state, ...answerTopic(state, key, 0, true) }
  expect(state.topics![key].card).toBeUndefined()
  state = { ...state, ...discardQuestion(state, key, 1) }
  expect([statusAt(state, key), state.topics![key].card !== undefined]).toEqual(['known', true])
  expect({ ...state, ...discardQuestion(state, key, 0) }.topics![key].questions).toEqual([])
})

test('a known topic gives its time back, but keeps its review', () => {
  const plan = [lesson('6.4', { day: 2, start: 960 }), lesson('6.5', { day: 2, start: 1000 }), lesson('6.4', { id: 'r', title: 'Review · 6.4', day: 4, start: 960 })]
  expect(markKnown({ ...base, plan }, ['Chemistry 6.4']).plan.map((s) => s.id)).toEqual(['6.5', 'r'])
})

test('a test on a topic that does not exist is left out', () => {
  expect(testsFor({ ...base, deadlines: [{ day: 9, title: 'T', course: 'chem', topics: ['Chemistry 99.9', 'Chemistry 6.4'] }] }, 'Chemistry')[0].topics).toEqual(['Chemistry 6.4'])
})

test('the edges of a test: one topic, a whole unit, its first and last date, and the order tests are listed', () => {
  const ap = 'Chemistry', unit = maps[ap]!.find((u) => u.n === 6)!, first = unit.topics[0].n, last = unit.topics.at(-1)!.n
  expect(makeTest(ap, first, first, TODAY + 1)).toMatchObject({ title: `Test on ${first} to ${first}`, topics: [keyOf(ap, first)] })
  expect(makeTest(ap, first, last, LAST_DATE_DAY)).toMatchObject({ title: 'Unit 6 test', topics: unit.topics.map((t) => keyOf(ap, t.n)) })
  for (const n of [unit.topics[1].n, unit.topics[2].n]) expect(makeTest(ap, first, n, 3).title).toBe(`Test on ${first} to ${n}`)
  expect(makeTest(ap, unit.topics[1].n, last, 3).title).toBe(`Test on ${unit.topics[1].n} to ${last}`)
  expect(() => makeTest(ap, last, first, 3)).toThrow('after the last one')
  for (const day of [TODAY, LAST_DATE_DAY + 1, NaN]) expect(() => makeTest(ap, first, last, day), `day ${day}`).toThrow('Choose a date')
  const on = (day: number) => ({ ...makeTest(ap, first, first, 3), day })
  const state = { deadlines: [on(5), on(TODAY - 1), on(TODAY), on(2)], testDay: 7 } as unknown as Snapshot
  expect(testsFor(state, ap).map((t) => t.day)).toEqual([TODAY, 2, 5])
})

test('new numbers keep the questions made from notes', () => {
  const s = { ...base, ...addToTopic(base, 'Chemistry 6.4', 'page', [q('mine')]) }
  const once = { ...s, ...newNumbers(s, 'Chemistry 6.4') }
  const twice = newNumbers(once, 'Chemistry 6.4').topics['Chemistry 6.4'].questions!
  expect(twice.map((x) => x.by)).toEqual(['code', 'code', 'code', 'code', undefined])
  expect(twice.at(-1)!.prompt).toBe(q('mine').prompt)
})

test('Practice lists a topic when it has questions of either kind', () => {
  const listed = (s: Snapshot) => askable(s, 'Chemistry').map((t) => t.n)
  expect(listed(base)).toContain('6.4')
  const bare = '9.8' // mocked above to have no questions of its own
  expect(listed(base)).not.toContain(bare)
  expect(listed({ ...base, ...addToTopic(base, keyOf('Chemistry', bare), 'page', [q('1')]) })).toContain(bare)
})

test('a finished topic can be taken back, also when its answers made it known', () => {
  const key = 'Chemistry 6.1'
  let s: Snapshot = { ...base, ...markKnown(base, [key]) }
  expect(statusAt({ ...s, ...markUnknown(s, [key]) }, key)).toBe('new')
  s = { ...base, ...addToTopic(base, key, 'page', [q('1')]) }
  s = { ...s, ...answerTopic(s, key, 0, true) }
  expect(statusAt(s, key)).toBe('known')
  const back = { ...s, ...markUnknown(s, [key]) }
  expect(statusAt(back, key)).toBe('started')
  expect(back.topics![key].questions).toHaveLength(1)
})
