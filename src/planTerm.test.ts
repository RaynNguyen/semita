import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import { isoOf, type Deadline } from './data'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, type PlanItem } from './plans'
import { addPlan, newWork } from './planWork'
import type { Snapshot } from './store'

// A made-up term: one student reads one teacher's plan on several Mondays. The clock is the only thing faked.
const clock = vi.hoisted(() => ({ today: 0 }))
vi.mock('./data', async (original) => Object.defineProperty({ ...await original<object>() }, 'TODAY', { get: () => clock.today, enumerable: true }))

// Titles that share no word, so that two of them are never one piece of work. Two weekly ones, and the rest come once.
const titles = ['Vocab quiz', 'Delta Math', 'Rates essay', 'Cell poster', 'Osmosis report', 'Sonnet recital', 'Unit exam', 'Fjord map', 'Ledger sheet', 'Prism lab']
const tests = new Set(['Vocab quiz', 'Unit exam'])
const weekly = 2, TERM = 70
type Piece = { title: string; day: number }
type State = Snapshot
const empty: State = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text', weekStart: '2027-01-11' }
const plan = readPlan('Jan 12\nPoems\n')!, part = brief(plan, 0, PLAN_INPUT)

/** The teacher's rule: a title once a day, and one test a day, as the reader gives it. */
const fits = (all: readonly Piece[], p: Piece) => !all.some((q) => q !== p && q.day === p.day && (q.title === p.title || (tests.has(q.title) && tests.has(p.title))))

const day = fc.integer({ min: 0, max: TERM }), pick = fc.nat(1000)
const change = fc.oneof(
  { weight: 3, arbitrary: fc.record({ kind: fc.constant('move' as const), which: pick, by: fc.integer({ min: -10, max: 20 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('add' as const), title: fc.nat(titles.length - 1), day }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('remove' as const), which: pick }) },
)
const week = fc.record({
  changes: fc.array(change, { maxLength: 5 }),
  left: fc.array(pick, { maxLength: 2 }), done: fc.array(pick, { maxLength: 3 }), typed: fc.option(day, { nil: undefined }),
})
const term = fc.record({
  start: fc.array(fc.record({ title: fc.integer({ min: weekly, max: titles.length - 1 }), day }), { maxLength: 6 }),
  first: fc.array(fc.integer({ min: 0, max: 6 }), { minLength: weekly, maxLength: weekly }),
  weeks: fc.array(week, { minLength: 2, maxLength: 7 }),
})

function live({ start, first, weeks }: typeof term extends fc.Arbitrary<infer T> ? T : never) {
  let teacher: Piece[] = [], state = empty
  const add = (p: Piece) => { if (fits(teacher, p)) teacher.push(p) }
  first.forEach((from, t) => { for (let d = from; d <= TERM; d += 7) add({ title: titles[t], day: d }) })
  for (const s of start) add({ title: titles[s.title], day: s.day })
  const typed: Deadline[] = [], leftOut: Piece[] = [], claimed: Piece[] = [] // dates the app took to be a done or left-out piece, moved
  const swapped: Piece[] = [] // tests that took the day of another in one week: to the app, the same test worded differently
  let last: PlanItem[] = []
  weeks.forEach((w, n) => {
    const today = clock.today = n * 7
    for (const c of n ? w.changes : []) {
      const ahead = teacher.filter((p) => p.day >= today), p = c.kind !== 'add' ? ahead[c.which % ahead.length] : undefined
      if (c.kind === 'add') add({ title: titles[c.title], day: Math.max(today, c.day) })
      else if (p && c.kind === 'remove') teacher = teacher.filter((q) => q !== p)
      else if (p && c.kind === 'move') { const to = { title: p.title, day: Math.max(today, p.day + c.by) }; if (fits(teacher.filter((q) => q !== p), to)) p.day = to.day }
    }
    if (w.typed !== undefined) { const d: Deadline = { day: today + w.typed % 20, title: `Dentist form ${n}`, course: 'lit' }; typed.push(d); state = { ...state, deadlines: [...state.deadlines, d] } }

    // The reading holds the last class before today too.
    const items: PlanItem[] = teacher.filter((p) => p.day >= today - 4).sort((a, b) => a.day - b.day).map((p) => ({ kind: tests.has(p.title) ? 'test' : 'homework', title: p.title, day: p.day, quote: p.title }))
    const list = newWork(state, 'lit', items), no = [...new Set(w.left.flatMap((i) => list[i % (list.length || 1)] ?? []))], yes = list.filter((x) => !no.includes(x))
    const before = state.deadlines
    state = { ...state, ...addPlan(state, 'lit', plan, part, items, yes, no, {}, n) }
    leftOut.push(...no.map((x) => ({ title: x.title, day: x.day })))
    const now = state.deadlines
    const off = (d: Piece) => !teacher.some((p) => p.title === d.title && p.day === d.day)
    // Each new claim needs a done, left-out or earlier claimed piece of that title, gone from its date and at most two weeks away.
    const fresh = titles.flatMap((title) => teacher.filter((p) => p.title === title && state.picks?.[`gone/lit/${isoOf(p.day)}/${title.toLowerCase()}`] && ![...leftOut, ...claimed].some((l) => l.title === title && l.day === p.day)))
    for (const p of fresh) {
      const from = [...before.filter((d) => d.done), ...leftOut, ...claimed].filter((d) => d.title === p.title && off(d) && Math.abs(d.day - p.day) <= 14)
      expect(from.length, `${p.title} on ${p.day} taken for done with nothing that could have moved`).toBeGreaterThan(0)
    }
    claimed.push(...fresh.map((p) => ({ ...p })))

    // What was offered and taken is what changed.
    const moves = yes.filter((x) => x.was)
    expect(new Set(moves.map((x) => x.was)).size, 'one row moves once').toBe(moves.length)
    expect(now.length - before.length, 'rows added').toBe(yes.length - moves.length)
    expect(now.filter((d) => !before.includes(d)).map((d) => `${d.day} ${d.title}`).sort(), 'rows changed').toEqual(yes.map((x) => `${x.day} ${x.title}`).sort())
    for (const x of moves) expect(x.was!.done, 'done work never moves').toBeFalsy()
    for (const d of typed) expect(now, 'typed work is untouched').toContain(d)

    for (const p of teacher.filter((p) => tests.has(p.title) && p.day >= today && !now.some((d) => d.day === p.day && d.title === p.title))) {
      if (now.some((d) => d.day === p.day && tests.has(d.title) && last.some((i) => i.day === d.day && i.title === d.title))) swapped.push({ ...p })
    }
    last = items
    for (const title of titles) {
      const ahead = teacher.filter((p) => p.title === title && p.day >= today), rows = now.filter((d) => d.title === title)
      let missing = 0
      for (const p of ahead) {
        const count = rows.filter((d) => d.day === p.day).length
        expect(count, `${title} on ${p.day} is there twice`).toBeLessThan(2)
        if (!count && ![...leftOut, ...claimed, ...swapped].some((l) => l.title === title && l.day === p.day)) missing++
      }
      expect(missing, `${title}: lost without a word`).toBe(0)
    }

    // Reading the same plan again offers nothing and moves nothing.
    expect(newWork(state, 'lit', items), 'read again').toEqual([])
    for (const i of w.done) {
      const open = state.deadlines.filter((d) => !d.done && !typed.includes(d))
      const hit = open[i % (open.length || 1)]
      if (hit) state = { ...state, deadlines: state.deadlines.map((d) => (d === hit ? { ...d, done: true } : d)) }
    }
    expect(newWork(state, 'lit', items), 'read again after ticking').toEqual([])
  })
}

test('over a term of changes, Homework holds each piece of work once, on its date', async () => {
  await fc.assert(fc.property(term, live), { seed: Number(process.env.SEED ?? 20261224), numRuns: Number(process.env.RUNS ?? 500) })
}, 60_000)
