import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import type { Deadline } from './data'
import { groupsOf, markDone, removeWork, takeBack } from './due'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

const numRuns = Number(process.env.RUNS ?? 400)
const base = (patch: Partial<Snapshot> = {}): Snapshot => ({ plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 140, ready: true, startPlan: false, explain: 'text', ...patch })

const deadline = fc.record({ title: fc.constantFrom('Lab', 'Essay', 'Quiz'), course: fc.constantFrom('chem' as const, 'lit' as const), day: fc.integer({ min: -5, max: 12 }), done: fc.boolean(), synced: fc.boolean() })
const session = fc.record({ of: fc.nat(5), own: fc.boolean(), day: fc.integer({ min: 0, max: 6 }), limited: fc.boolean(), finished: fc.boolean() })
const week = fc.record({ list: fc.array(deadline, { minLength: 1, maxLength: 5 }), sessions: fc.array(session, { maxLength: 6 }), at: fc.nat(4) }).map(({ list, sessions, at }) => {
  const deadlines = list.map(({ done, synced, ...d }, i): Deadline => ({ ...d, ...(done && { done }), ...(synced && { src: `u${i}` }) }))
  const plan = sessions.map((s, i): Study => {
    const d = deadlines[s.of % deadlines.length]
    return { id: `s${i}`, title: s.own ? 'Reading' : d.title, course: d.course, day: s.day, start: 900 + i * 60, dur: 45, ...(s.limited && { beforeDay: d.day }) }
  })
  const history = plan.filter((_, i) => sessions[i].finished).map(({ id, day, start }) => ({ id, day, start, done: true }))
  return { state: base({ deadlines, plan, history, picks: { Poster: 'lit' } }), d: deadlines[at % deadlines.length] }
})

test('undo puts a ticked or removed piece of work back exactly, and keeps what was added since (PROP-hw-01ab)', async () => {
  await fc.assert(fc.property(week, fc.boolean(), fc.boolean(), ({ state, d }, remove, later) => {
    const after = remove ? removeWork(state, d) : markDone(state, d, true)
    const more: Deadline = { title: 'New', course: 'chem', day: 3 }, extra: Study = { id: 'new', title: 'New', course: 'chem', day: 1, start: 600, dur: 45 }
    const now = { ...state, ...after }
    if (later) Object.assign(now, { deadlines: [...now.deadlines!, more], plan: [...now.plan!, extra], picks: { ...now.picks, Band: 'skip' } })
    const back = { ...now, ...takeBack(now, state, after, d) }
    expect(back.deadlines).toEqual(later ? [...state.deadlines, more] : state.deadlines)
    expect(back.plan).toEqual(later ? [...state.plan, extra] : state.plan)
    expect(back.picks).toEqual(later ? { ...state.picks, Band: 'skip' } : state.picks)
  }), { numRuns })
}, 50_000)

test('every piece of work is in exactly one group on any day of the week (PROP-hw-01c)', async () => {
  await fc.assert(fc.property(fc.array(deadline, { maxLength: 8 }), fc.integer({ min: 0, max: 6 }), (list, today) => {
    const groups = groupsOf(list, today)
    const all = groups.flatMap(([, items]) => items)
    expect([all.length, new Set(all).size]).toEqual([list.length, list.length])
    for (const [name, items] of groups) {
      expect(items.length).toBeGreaterThan(0)
      const days = items.map((x) => x.day)
      expect(days).toEqual([...days].sort((a, b) => name === 'Done' ? b - a : a - b))
      for (const x of items) {
        const gap = x.day - today
        expect(x.done ? 'Done' : gap < 0 ? 'Overdue' : gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : gap <= 7 ? 'Next 7 days' : 'Later').toBe(name)
      }
    }
  }), { numRuns })
}, 50_000)
