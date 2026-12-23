import { expect, test } from 'vitest'
import { createEmptyCard } from 'ts-fsrs'
import { before, dayMinutes } from '../data'
import { rebuildMissed, squeeze, reviewSessions } from './planner'

const block = { type: 'block', from: 0, to: 1 } as const
const demo = before.map(s => s.id === 'lab' ? { ...s, beforeDay: 3 } : s)

test('blocking Sunday moves only the Sunday session', () => {
  const { plan, moved, warnings } = squeeze(demo, { type: 'block', from: 6, to: 6 })
  expect(moved.map(m => m.id)).toEqual(['light'])
  expect(plan.filter(s => s.id !== 'light')).toEqual(demo.filter(s => s.day !== 6))
  expect(plan.find(s => s.id === 'light')).toMatchObject({ day: 4, start: 1015, dur: 30 })
  expect(warnings).toEqual([])
})

test('blocking Mon and Tue moves only four sessions across four days within budget', () => {
  const result = squeeze(demo, block)
  const { plan, warnings } = result
  expect(plan).toHaveLength(11)
  expect(plan.map(s => s.id).sort()).toEqual(before.map(s => s.id).sort())
  expect(result).toEqual(squeeze(demo, block))
  expect(result.moved.map(m => m.id).sort()).toEqual(['essay', 'lab', 'se', 'set'])
  expect(new Set(result.moved.map(m => m.toDay)).size).toBeGreaterThanOrEqual(4)
  expect(plan.filter(s => !s.moved)).toEqual(demo.filter(s => s.day >= 2))
  expect(plan.find(s => s.id === 'lab')).toMatchObject({ day: 2, dur: 40 })
  expect(plan.find(s => s.id === 'lab')?.why).toMatch(/deadline.*shortened/i)
  expect(dayMinutes(plan).every(total => total <= 100)).toBe(true)
  expect(warnings).toEqual([])
  for (const [i, s] of plan.entries()) {
    expect(s.day).toBeGreaterThanOrEqual(2)
    expect(s.day).toBeLessThan(7)
    expect(s.start).toBeGreaterThanOrEqual(s.day < 5 ? 960 : 840)
    expect(s.start + s.dur).toBeLessThanOrEqual(1320)
    const prev = plan[i - 1]
    if (prev?.day === s.day) expect(s.start - prev.start - prev.dur).toBeGreaterThanOrEqual(10)
  }
  expect(result.moved.every(m => m.reason.length > 0)).toBe(true)
})

test('a displaced review takes the earliest day with room, after deadline work', () => {
  const week = demo.map(s => s.id === 'se' ? { ...s, skill: 'SE', mastery: 0.41 } : s)
  const { plan, warnings } = squeeze(week, block)
  const day = (id: string) => plan.find(s => s.id === id)!.day
  expect([day('lab'), day('se')]).toEqual([2, 3])
  expect(plan.find(s => s.id === 'se')).toMatchObject({ dur: 40, why: expect.stringMatching(/earliest/) })
  expect(plan).toHaveLength(11)
  expect(dayMinutes(plan).every(total => total <= 100)).toBe(true)
  expect(warnings).toEqual([])
})

test('days blocked earlier stay empty in every kind of replan', () => {
  const blocked = [2]
  const first = squeeze(demo.map(s => s.id === 'lab' ? { ...s, beforeDay: undefined } : s), block, { blocked })
  expect(first.plan).toHaveLength(11)
  expect(first.plan.every(s => s.day > 2)).toBe(true)
  const moved = squeeze(demo, { type: 'deadline', date: 4 }, { blocked: [1] })
  expect(moved.plan.every(s => s.day < 4 && s.day !== 1)).toBe(true)
  const missed = rebuildMissed(demo, ['se'], { day: 1, start: 900 }, [3])
  expect(missed.plan.find(s => s.id === 'se')?.day).not.toBe(3)
})

test('a squeeze never uses time that has already passed today', () => {
  const evening = { ...before[1], id: 'evening', day: 0, start: 975, dur: 345 }
  const late = { ...before[2], day: 1, dur: 40 }
  const change = { type: 'block', from: 1, to: 6 } as const
  expect(squeeze([evening, late], change, { dayLimitMin: 400 }).plan.find(s => s.id === 'set')).toMatchObject({ day: 0, start: 910 })
  expect(squeeze([evening, late], change, { dayLimitMin: 400, now: 960 }).plan.find(s => s.id === 'set')?.day).toBe(-1)
})

test('earlier deadline compresses review spacing without dropping sessions', () => {
  const { plan } = squeeze(before, { type: 'deadline', date: 1 })
  expect(plan).toHaveLength(11)
  expect(plan.every(s => s.day === 0 && s.dur >= 15)).toBe(true)
  expect(plan.at(-1)!.start + plan.at(-1)!.dur).toBeLessThanOrEqual(1320)
  const span = (list: typeof before) => {
    const times = list.filter(s => /review/i.test(s.title)).map(s => s.day * 1440 + s.start)
    return Math.max(...times) - Math.min(...times)
  }
  expect(span(plan)).toBeLessThan(span(before))
  expect(plan.filter(s => !s.moved)).toEqual(before.filter(s => s.day === 0))
  expect(plan.filter(s => s.moved).every(s => s.dur === 15)).toBe(true)
})

test('mastery precedes catch-up score and impossible plans retain every id', () => {
  const input = before.slice(0, 3).map((s, i) => ({ ...s, mastery: i ? 0.2 : 0.8,
    task: { due: 0, gradeWeight: i + 1, dependentTopics: 0 } }))
  expect(squeeze(input, block).plan.map(s => s.id)).toEqual(['set', 'lab', 'se'])
  const full = squeeze(input, { ...block, to: 6 })
  expect(full.plan).toHaveLength(3)
  expect(full.warnings).toHaveLength(3)
})

test('preferred slots and three misses affect both planners', () => {
  const history = [{ day: 9, start: 1020, done: true }]
  const now = new Date('2027-01-13T14:00Z')
  const skill = { skill: 'SE', course: 'stats', mastery: 0.3, card: createEmptyCard(now) } as const
  const start = () => [squeeze(before.slice(0, 1), block, { history }).plan[0].start,
    reviewSessions([skill], now, [], { history }).plan[0].start]
  expect(start()).toEqual([1020, 1020])
  for (let i = 0; i < 3; i++) history.push({ day: 2, start: 1020, done: false })
  expect(start()).toEqual([960, 910])
})

test('weak skills due after the exam get distinct pre-exam slots', () => {
  const skills = ['SE', 'Binomial'].map(skill => ({ skill, course: 'stats' as const,
    mastery: 0.4, card: createEmptyCard(new Date('2027-01-20')) }))
  const { plan } = reviewSessions(skills, new Date('2027-01-13'), [], { examDay: 3 })
  expect(plan.map(s => s.day)).toEqual([2, 2])
  expect(plan[1].start - plan[0].start).toBeGreaterThanOrEqual(25)
})

test('a routine review cannot take the last pre-exam slot from a weak skill', () => {
  const now = new Date('2027-01-13T21:45Z')
  const card = createEmptyCard(now)
  const skills = [0.8, 0.3].map(mastery => ({
    skill: String(mastery), course: 'stats' as const, mastery, card,
  }))
  const result = reviewSessions(skills, now, [], { examDay: 3 })
  expect(result.warnings).toEqual([])
  expect(result.plan.find(s => s.mastery === 0.3)?.day).toBe(2)
})

test('separate reviews of the same skill, and use a learned slot when other work ties', () => {
  const review = { ...before[0], skill: 'SE' }
  const fixed = { ...review, id: 'other', day: 2, dur: 15 }
  const input = [review, fixed, { ...before[1], day: 3, dur: 25 }, { ...before[2], day: 4, dur: 25 }]
  const { plan } = squeeze(input, block, {
    history: [{ day: 4, start: 1080, done: true }],
    today: 2,
  })
  expect(plan.find(s => s.id === 'se')?.day).toBe(3)
  const result = squeeze([{ ...before[0], beforeDay: 5 }, { ...fixed, dur: 25 }, ...input.slice(2)], block, {
    history: [{ day: 4, start: 1080, done: true }],
  })
  expect(result.plan.find(s => s.id === 'se')).toMatchObject({ day: 4, start: 1080 })
  expect(result.moved[0].reason).toMatch(/learned/i)
})

test('shorten displaced work on the chosen day before warning, never change fixed work', () => {
  const fixed = { ...before[0], dur: 60 }
  const input = [fixed, ...before.slice(2, 4)]
  const deadline = { type: 'deadline', date: 1 } as const
  const result = squeeze(input, deadline)
  expect(result.plan[0]).toEqual(fixed)
  expect(dayMinutes(result.plan)[0]).toBe(100)
  expect(result.moved.every(m => /shortened/i.test(m.reason))).toBe(true)
  expect(result.warnings).toEqual([])
  const tight = squeeze(input, deadline, { minSessionMin: 25 })
  expect(tight.plan.map(s => s.dur)).toEqual([60, 25, 25])
  expect(tight.warnings).toEqual(['Mon has 110 minutes, above your 100-minute limit.'])
})

test('use the time after school before 4 pm if no later slot fits', () => {
  const result = squeeze(before.slice(0, 1), { type: 'block', from: 0, to: 0 },
    { window: [840, 955] })
  expect(result.plan[0]).toMatchObject({ day: 1, start: 910, dur: 40 })
})

test('a tight window can reclaim minutes from another displaced session', () => {
  const result = squeeze(before.slice(0, 2), { type: 'block', from: 0, to: 5 },
    { window: [960, 1020] })
  expect(result.plan.map(s => [s.day, s.start, s.dur])).toEqual([[6, 960, 35], [6, 1005, 15]])
  expect(result.warnings).toEqual([])
})

test('late at night with today blocked, a review before the exam can use the whole next day', () => {
  const now = new Date('2027-01-13T21:50:00Z')
  const skill = { skill: 'SE', course: 'stats' as const, mastery: 0.4, card: createEmptyCard(now) }
  const { plan, warnings } = reviewSessions([skill], now, [], { examDay: 4, blocked: [2] })
  expect(warnings).toEqual([])
  expect(plan[0]).toMatchObject({ day: 3 })
  expect(plan[0].start).toBeLessThan(1200)
})

test('a busy evening moves a review to the next afternoon, exactly as a late evening does', () => {
  const at = (h: number, m: number, options: Parameters<typeof reviewSessions>[3]) => {
    const now = new Date(Date.UTC(2027, 0, 11, h, m))
    const { plan, warnings } = reviewSessions([{ skill: 'SE', course: 'stats', mastery: 0.41, card: createEmptyCard(now) }], now, [], options)
    return { day: plan[0]?.day, start: plan[0]?.start, warnings }
  }
  const next = { day: 1, start: 910, warnings: [] }
  expect(at(21, 50, { examDay: 2 })).toEqual(next)
  expect(at(21, 50, { examDay: 2, blocked: [0] })).toEqual(next)
  expect(at(21, 30, { blocked: [0] })).toEqual(next)
  expect(at(21, 30, {})).toEqual({ day: 0, start: 1290, warnings: [] })
})

const only = (start: number, dur: number, id = 'a', more = {}) => ({ id, course: 'stats', title: id, day: 0, start, dur, ...more } as (typeof before)[number])
const monday = { type: 'block', from: 0, to: 0 } as const
test('a session may end exactly 10 minutes before the next one', () => {
  const { plan } = squeeze([only(960, 30), { ...only(1000, 30, 'b'), day: 1 }], monday, { blocked: [2, 3, 4, 5, 6], window: [960, 1320] })
  expect(plan.find(s => s.id === 'a')).toMatchObject({ day: 1, start: 960, dur: 30 })
})

test('a session may be cut to exactly the shortest length, and no further', () => {
  const week = [only(960, 30), only(1000, 30, 'b')]
  const at = (close: number) => squeeze(week, monday, { blocked: [2, 3, 4, 5, 6], window: [960, close] }).plan.map(s => [s.day, s.dur])
  expect(at(1000)).toEqual([[1, 15], [1, 15]])
  expect(at(999).filter(([day]) => day === 1)).toHaveLength(1)
})

test('the weakest skill goes first even when other work scores higher', () => {
  const task = { id: 't', title: 't', due: 1, gradeWeight: 50, dependentTopics: 3 }
  const week = [only(960, 15, 'strong', { mastery: 0.9, task }), only(1000, 15, 'weak', { mastery: 0.2 })]
  const { plan } = squeeze(week, monday, { blocked: [2, 3, 4, 5, 6], window: [960, 975] })
  expect(plan.find(s => s.id === 'weak')?.day).toBe(1)
  expect(plan.find(s => s.id === 'strong')?.day).toBe(-1)
})
