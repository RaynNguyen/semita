import * as fc from 'fast-check'
import { expect, vi } from 'vitest'
import type { Course } from './data'
import type { Study } from './engine/types'
import type { Snapshot } from './store'

// Random weeks of use, on the demo's Monday or on any real date. Whatever a student does, in whatever order, these must hold after every step.
const memory = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } } as Storage

/** The planner's modules read the date once, so each date loads them afresh. */
export async function machine(now?: Date) {
  vi.resetModules()
  if (now) {
    vi.useFakeTimers({ toFake: ['Date'], now })
    vi.doMock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
  }
  const { applyEmail } = await import('./applyEmail')
  const { addHours, catchUp, makeRoom, missSession, planTime, planTopics, planWeek, replanWeek, squeezeWeek, undoCatchUp, weekChoices } = await import('./busy')
  const data = await import('./data') // the day limit is read through the module: a step changes it
  const { CLOCK, dayMinutes, deadlines, demoWeek, given, isoOf, setCourses, setHours, TODAY } = data
  const { addSession, moveSession, removeSession } = await import('./engine/edits')
  const { isDone, recordAnswer, toggleDone } = await import('./progress')
  const { key, load, save } = await import('./store')
  const { answerTopic, keyOf, maps, makeTest, statusAt } = await import('./topics')
  const { markDone, removeWork, takeBack } = await import('./due')
  const { markKnown, markUnknown } = await import('./topics')
  if (now) setCourses(['chem', 'stats', 'econ', 'lit', 'span', 'calc'].map((id) => ({ id: id as Course, name: given[id as keyof typeof given] })))

  const start: Snapshot = { plan: demoWeek, answers: [], cards: {}, history: [], blocked: [], deadlines, mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'diagram', events: [] }
  const day = fc.integer({ min: 0, max: 6 }), pick = fc.nat(40), minute = fc.integer({ min: 168, max: 264 }).map((n) => n * 5)
  const action = fc.oneof(
    fc.record({ do: fc.constant('squeeze' as const), days: fc.uniqueArray(day, { maxLength: 6 }), testDay: fc.integer({ min: 1, max: 9 }) }),
    fc.record({ do: fc.constant('miss' as const), pick }),
    fc.record({ do: fc.constant('unit' as const), ap: fc.constantFrom('Chemistry', 'Microeconomics', 'Statistics'), unit: fc.nat(5) }),
    fc.record({ do: fc.constant('time' as const), pick }),
    fc.record({ do: fc.constant('add' as const), day, minute, dur: fc.integer({ min: 1, max: 24 }).map((n) => n * 5) }),
    fc.record({ do: fc.constant('move' as const), pick, day, minute }),
    fc.record({ do: fc.constant('remove' as const), pick }),
    fc.record({ do: fc.constant('finish' as const), pick }),
    fc.record({ do: fc.constant('events' as const), events: fc.array(fc.record({ title: fc.constant('Match'), day, start: minute, dur: fc.integer({ min: 5, max: 400 }) }), { maxLength: 4 }) }),
    fc.record({ do: fc.constant('hours' as const), day, start: minute, dur: fc.integer({ min: 15, max: 400 }) }),
    fc.record({ do: fc.constant('lock' as const), pick }),
    fc.record({ do: fc.constant('replan' as const) }),
    fc.record({ do: fc.constant('catchup' as const) }),
    fc.record({ do: fc.constant('week' as const), n: fc.integer({ min: 1, max: 6 }), dur: fc.integer({ min: 3, max: 18 }).map((n) => n * 5) }),
    fc.record({ do: fc.constant('limits' as const), dayLimit: fc.integer({ min: 30, max: 300 }), opensAt: fc.tuple(fc.integer({ min: 0, max: 1439 }), fc.integer({ min: 0, max: 1439 })) }),
    fc.record({ do: fc.constant('answer' as const), right: fc.boolean() }),
    fc.record({ do: fc.constant('practice' as const), correct: fc.boolean(), sure: fc.boolean() }),
    fc.record({ do: fc.constant('email' as const), day: fc.integer({ min: 0, max: 20 }), kind: fc.constantFrom('new' as const, 'moved' as const, 'cancelled' as const), what: fc.constantFrom(['Unit 4 test', 'stats'] as const, ['Lab 3 report', 'chem'] as const, ['Vocab quiz', 'span'] as const, ['Poster', 'lit'] as const) }),
    fc.record({ do: fc.constant('test' as const), a: fc.nat(8), b: fc.nat(8), day: fc.integer({ min: 1, max: 30 }) }),
    fc.record({ do: fc.constant('tick' as const), pick, undo: fc.boolean() }),
    fc.record({ do: fc.constant('drop' as const), pick, undo: fc.boolean() }),
    fc.record({ do: fc.constant('known' as const), n: fc.constantFrom('6.1', '6.4'), known: fc.boolean() }),
  )
  type Action = typeof action extends fc.Arbitrary<infer T> ? T : never
  let ids = 0
  const topic = 'Chemistry 6.4'
  const question = { prompt: 'p', quote: 'q', correct: 'A' as const, choices: (['A', 'B', 'C', 'D'] as const).map((k) => ({ k, text: k, mistake: '' })) }

  function run(s: Snapshot, a: Action): Snapshot {
    const at = (n: number) => s.plan[n % s.plan.length]
    if (a.do === 'squeeze') return { ...s, plan: squeezeWeek(s, a.days, a.testDay).plan, blocked: a.days, testDay: a.testDay }
    if (a.do === 'miss') { const x = s.plan.length && at(a.pick); return x && x.day >= 0 && x.day <= TODAY && !isDone(s, x) ? { ...s, plan: missSession(s, x.id).plan } : s }
    if (a.do === 'unit') {
      const u = maps[a.ap]![a.unit % maps[a.ap]!.length]
      const before = Math.max(...dayMinutes(s.plan))
      const { plan } = planTopics(s, u.topics.map((t) => ({ id: `n${ids++}`, title: t.n, topic: keyOf(a.ap, t.n), course: a.ap === 'Chemistry' ? 'chem' : a.ap === 'Statistics' ? 'stats' : 'econ', day: -1, start: -1, dur: 30 })))
      expect(Math.max(...dayMinutes(plan)), 'planning a unit overfilled a day').toBeLessThanOrEqual(Math.max(before, data.DAY_LIMIT))
      return { ...s, plan }
    }
    if (a.do === 'time') { const d = s.deadlines[a.pick % (s.deadlines.length || 1)]; return d ? { ...s, plan: planTime(s, d) ?? s.plan } : s }
    if (a.do === 'add') { const r = addSession(s.plan, { id: `n${ids++}`, title: 'x', course: 'lit', day: a.day, start: a.minute, dur: a.dur }, s.blocked, s.events); return r.ok ? { ...s, plan: r.plan } : s }
    if (a.do === 'move') { const x = s.plan.length && at(a.pick); const r = x && !isDone(s, x) && moveSession(s.plan, x.id, { day: a.day, start: a.minute }, s.blocked, s.events); return r && r.ok ? { ...s, plan: r.plan } : s }
    if (a.do === 'remove') { const r = s.plan.length ? removeSession(s.plan, at(a.pick).id) : null; return r?.ok ? { ...s, plan: r.plan } : s }
    if (a.do === 'finish') { const x = s.plan.length && at(a.pick); return x && x.day >= 0 && x.day <= TODAY ? { ...s, history: toggleDone(s, x) } : s }
    if (a.do === 'events') { const n = { ...s, events: a.events }; return { ...n, plan: makeRoom(n).plan } }
    if (a.do === 'hours') { const e = { title: 'Busy', own: true as const, day: a.day, start: a.start, dur: a.dur }; return { ...s, events: [...s.events ?? [], e], plan: addHours(s, [e]).plan } }
    if (a.do === 'lock') return { ...s, plan: s.plan.map((x, i) => { if (i !== a.pick % (s.plan.length || 1) || x.day < 0) return x; const { locked, ...rest } = x; return locked ? rest : { ...rest, locked: true as const } }) }
    if (a.do === 'replan') {
      const seen = JSON.stringify(s), { plan } = replanWeek(s)
      expect(JSON.stringify(s), 'a preview changed the week').toBe(seen)
      return { ...s, plan }
    }
    if (a.do === 'catchup') {
      const patch = catchUp(s)
      if (!now) expect(patch, 'the demo caught up').toBeNull()
      if (!patch) return s
      const next = { ...s, ...patch }
      expect(catchUp(next), 'ran twice in one day').toBeNull()
      expect(next.plan.length).toBe(s.plan.length)
      const missed = (y: Study) => y.day >= 0 && y.day < TODAY && !y.locked && !isDone(s, y)
      const className = (y: Study) => y.topic && !y.title.startsWith('Review') ? y.topic.slice(0, y.topic.lastIndexOf(' ')) : null
      // A class with a moved topic may trade the times of its topics still ahead.
      const traded = new Set(next.plan.flatMap((x) => { const was = s.plan.find((y) => y.id === x.id)!; return missed(was) && x.day !== was.day && className(was) ? [className(was)] : [] }))
      for (const x of next.plan) {
        const was = s.plan.find((y) => y.id === x.id)!
        const trades = traded.has(className(was)) && (was.day > TODAY || (was.day === TODAY && was.start >= CLOCK)) && !was.locked && !isDone(s, was)
        if (JSON.stringify(x) !== JSON.stringify(was)) expect(missed(was) || trades, `${x.title} is not missed work`).toBe(true)
      }
      expect(undoCatchUp(next)).toEqual({ plan: s.plan, caughtUp: patch.caughtUp })
      const { caughtUp: _, ...again } = next // a later step stands for another day
      return again
    }
    if (a.do === 'week') {
      const picked = weekChoices(s).slice(0, a.n).map((c) => ({ ...c, dur: a.dur })), r = planWeek(s, picked)
      expect(r.added + r.waits, 'a pick was neither planned nor waiting').toBe(picked.length)
      expect(r.plan.length - s.plan.length).toBe(r.added)
      return { ...s, plan: r.plan, later: r.later }
    }
    if (a.do === 'limits') { const patch = { dayLimit: a.dayLimit, opensAt: a.opensAt }; setHours(patch); return { ...s, ...patch } }
    if (a.do === 'answer') { const n = s.topics?.[topic]?.questions ? s : { ...s, topics: { ...s.topics, [topic]: { ...s.topics?.[topic], notes: 'n', questions: [question] } } }; return { ...n, ...answerTopic(n, topic, 0, a.right) } }
    if (a.do === 'practice') return { ...s, ...recordAnswer(s, { correct: a.correct, sure: a.sure }) }
    if (a.do === 'email') return { ...s, ...applyEmail(s, { kind: a.kind, title: a.what[0], course: a.what[1], date: a.kind === 'cancelled' ? null : isoOf(a.day), quote: 'q' }) }
    if (a.do === 'tick' || a.do === 'drop') {
      const d = s.deadlines[a.pick % (s.deadlines.length || 1)]
      if (!d) return s
      const after = a.do === 'tick' ? markDone(s, d, !d.done) : removeWork(s, d), next = { ...s, ...after }
      if (!a.undo) return next
      const back = { ...next, ...takeBack(next, s, after, d) }
      expect(back.deadlines, 'undo brought back something else').toEqual(s.deadlines)
      return back
    }
    if (a.do === 'known') return { ...s, ...(a.known ? markKnown : markUnknown)(s, [keyOf('Chemistry', a.n)]) }
    try { return { ...s, deadlines: [...s.deadlines, makeTest('Chemistry', `6.${a.a + 1}`, `6.${a.b + 1}`, a.day)] } } catch { return s }
  }

  const over = (x: { day: number; start: number; dur: number }, y: { day: number; start: number; dur: number }) => x.day >= 0 && x.day === y.day && x.start < y.start + y.dur && y.start < x.start + x.dur
  function check(old: Snapshot, s: Snapshot, a: Action) {
    const overlaps = (p: Study[]) => p.flatMap((x, i) => p.slice(i + 1).filter((y) => over(x, y)).map((y) => `${x.title}/${y.title}`))
    expect(overlaps(s.plan), 'two sessions at once').toEqual([])
    expect(new Set(s.plan.map((x) => x.id)).size, 'repeated id').toBe(s.plan.length)
    // Done or removed work, and a topic already known, free their own unfinished sessions.
    const frees = a.do === 'remove' || a.do === 'known' || ((a.do === 'tick' || a.do === 'drop') && !a.undo)
    if (!frees) expect(old.plan.filter((x) => !s.plan.some((y) => y.id === x.id)).map((x) => x.title), 'a session vanished').toEqual([])
    for (const x of old.plan) if (isDone(old, x)) { const y = s.plan.find((z) => z.id === x.id); if (y) expect([y.day, y.start], 'finished work moved').toEqual([x.day, x.start]) }
    for (const x of s.plan) {
      expect(x.dur).toBeGreaterThan(0)
      if (x.day >= 0) expect(x.start >= 0 && x.start + x.dur <= 1440, 'outside the day').toBe(true)
      const was = old.plan.find((y) => y.id === x.id)
      const moved = !was || was.day !== x.day || was.start !== x.start
      if (moved && x.day >= 0 && a.do !== 'add' && a.do !== 'move') expect(x.day > TODAY || (x.day === TODAY && x.start >= CLOCK), `${x.title} was planned in the past`).toBe(true)
      // Only the student moves a locked session; missing it unlocks it first.
      if (was?.locked && a.do !== 'move' && !(a.do === 'miss' && !x.locked)) expect([x.day, x.start, x.dur], `${x.title} was locked and moved`).toEqual([was.day, was.start, was.dur])
      if (was && (a.do === 'replan' || a.do === 'lock' || a.do === 'catchup')) expect(x.dur, `${x.title} changed length`).toBe(was.dur)
      if (moved && a.do === 'replan' && x.day >= 0) expect(dayMinutes(s.plan)[x.day], `${x.title} overfilled a day`).toBeLessThanOrEqual(data.DAY_LIMIT)
      if (moved) expect(isDone(s, x), `${x.title} counts as done before anyone did it`).toBe(false)
      if (moved && x.day >= 0) {
        expect(s.blocked.includes(x.day), `${x.title} landed on a busy day`).toBe(false)
        expect((s.events ?? []).some((e) => over(x, e)), `${x.title} landed on an event`).toBe(false)
      }
    }
    expect(['new', 'started', 'known']).toContain(statusAt(s, topic))
    save(s)
    expect(JSON.parse(memory.get(key)!).plan).toEqual(JSON.parse(JSON.stringify(s.plan)))
    expect(JSON.parse(JSON.stringify(load())), 'the save is not the week').toEqual(JSON.parse(JSON.stringify(s)))
  }

  /** Runs one random week, checking after every step. */
  const play = (actions: Action[]) => {
    memory.clear()
    setHours()
    let s = start
    for (const a of actions) { const next = run(s, a); check(s, next, a); s = next }
  }
  return fc.asyncProperty(fc.array(action, { minLength: 1, maxLength: 14 }), async (actions) => play(actions))
}
export const runs = (n: number) => ({ numRuns: Number(process.env.RUNS ?? n), ...(process.env.SEED && { seed: Number(process.env.SEED) }) })
