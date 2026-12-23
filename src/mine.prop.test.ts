import * as fc from 'fast-check'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Snapshot } from './store'

// Monday morning: the week moves on by itself, and nothing the student still needs may go missing.
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
afterEach(() => { vi.useRealTimers(); vi.doUnmock('./mode') })
const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown
const keys = ['Chemistry 6.1', 'Chemistry 6.4', 'Statistics 4.1', 'Statistics 4.2'], skills = ['A', 'B', 'Standard error']
const course = fc.constantFrom('chem' as const, 'stats' as const, 'lit' as const)
const slot = fc.record({ day: fc.nat(6), n: fc.nat(4), dur: fc.integer({ min: 15, max: 60 }), course, topic: fc.option(fc.constantFrom(...keys), { nil: undefined }), skill: fc.option(fc.constantFrom(...skills), { nil: undefined }), review: fc.boolean(), done: fc.boolean(), beforeDay: fc.option(fc.integer({ min: -3, max: 20 }), { nil: undefined }) })
const week = fc.record({
  slots: fc.uniqueArray(slot, { maxLength: 12, selector: (s) => `${s.day}/${s.n}` }),
  cards: fc.uniqueArray(fc.constantFrom(...skills)), known: fc.uniqueArray(fc.constantFrom(...keys)), carded: fc.uniqueArray(fc.constantFrom(...keys)), later: fc.uniqueArray(fc.constantFrom(...keys)), late: fc.integer({ min: -10, max: 40 }),
  events: fc.array(fc.record({ day: fc.nat(35), start: fc.integer({ min: 480, max: 1300 }), dur: fc.integer({ min: 5, max: 200 }) }), { maxLength: 6 }),
  deadlines: fc.array(fc.record({ day: fc.integer({ min: -40, max: 60 }), course, done: fc.boolean() }), { maxLength: 6 }), blocked: fc.uniqueArray(fc.nat(6)),
})

describe.each([['the private copy or the demo', false], ['an account', true]])('in %s', (_, ACCOUNT) => {
  test('a new week keeps what matters and can be saved', async () => {
    vi.resetModules()
    if (ACCOUNT) vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 16) })
    vi.doMock('./mode', () => ({ ME: null, ACCOUNT, REAL: ACCOUNT, SIGN_IN: true }))
    const { rollWeek } = await import('./mine'), { load, save } = await import('./store'), { isDone } = await import('./progress'), { CLOCK, NOW, setCourses, TODAY } = await import('./data')
    const { createEmptyCard } = await import('ts-fsrs')
    const courses = [{ id: 'chem' as const, name: 'AP Chemistry' }, { id: 'stats' as const, name: 'AP Statistics' }, { id: 'lit' as const, name: 'World Literature' }]
    setCourses(courses)
    await fc.assert(fc.asyncProperty(week, fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 3 }), async (w, a, b) => {
      const card = createEmptyCard(new Date(NOW.getTime() + w.late * 86400_000))
      const ids = new Set<string>()
      const plan = w.slots.map((s, i) => {
        const old = `review-stats-${s.skill}`, id = s.review && s.skill && !ids.has(old) ? old : `s${i}`; ids.add(id)
        return { id, title: s.topic ? `${s.topic} x` : `Session ${i}`, course: s.course, day: s.day, start: 900 + s.n * 70, dur: s.dur, ...(s.topic && { topic: s.topic }), ...(s.skill && !s.topic && { skill: s.skill }), ...(s.beforeDay !== undefined && { beforeDay: s.beforeDay }) }
      })
      const state: Snapshot = {
        plan, answers: [], history: plan.filter((_, i) => w.slots[i].done).map(({ id, day, start }) => ({ id, day, start, done: true })), blocked: w.blocked, mastery: {}, testDay: 20, ready: true, startPlan: false, explain: 'text', courses, aps: ['Chemistry', 'Statistics'],
        cards: Object.fromEntries(w.cards.map((k) => [k, card])), deadlines: w.deadlines.map((d, i) => ({ day: d.day, title: `Due ${i}`, course: d.course, ...(d.done && { done: true }) })), events: w.events.map((e) => ({ ...e, title: 'Busy' })), later: w.later,
        topics: Object.fromEntries(keys.map((k) => [k, { ...(w.known.includes(k) && { known: true }), ...(w.carded.includes(k) && { card }) }])),
      }
      const n = a + b, next = rollWeek(state, n)
      box.clear(); save(next)
      expect(plain(load())).toEqual(plain(next))

      const done = state.plan.filter((s) => isDone(state, s)).map((s) => s.id), left = state.plan.filter((s) => !isDone(state, s)).map((s) => s.id), now = next.plan.map((s) => s.id)
      expect(left.filter((id) => !now.includes(id)), 'unfinished work went missing').toEqual([])
      expect(new Set(now).size, 'the same session twice').toBe(now.length)
      expect(next.plan.filter((s) => done.includes(s.id)).map((s) => s.id), 'finished work is back').toEqual([])
      expect(next.plan.filter((s) => isDone(next, s)).map((s) => s.title), 'counts as done before anyone did it').toEqual([])
      const placed = next.plan.filter((s) => s.day >= 0), over = (x: { day: number; start: number; dur: number }, y: { day: number; start: number; dur: number }) => x.day === y.day && x.start < y.start + y.dur && y.start < x.start + x.dur
      placed.forEach((s, i) => {
        expect(s.day > TODAY || (s.day === TODAY && s.start >= CLOCK), `${s.title} is in the past`).toBe(true)
        expect([...placed.slice(i + 1), ...next.events!].filter((x) => over(s, x)), `${s.title} is on top of something`).toEqual([])
      })
      expect(next.deadlines.map((d) => [d.title, d.day])).toEqual(state.deadlines.map((d) => ({ ...d, day: d.day - 7 * n })).filter((d) => d.day >= (d.done ? 0 : TODAY - 28)).map((d) => [d.title, d.day]))
      const twice = rollWeek(rollWeek(state, a), b), facts = ({ deadlines, events, history, blocked, testDay }: Snapshot) => plain({ deadlines, events, history, blocked, testDay })
      expect(facts(twice)).toEqual(facts(next))
    }), { numRuns: Number(process.env.RUNS ?? 200) })
  }, 50_000)
})
