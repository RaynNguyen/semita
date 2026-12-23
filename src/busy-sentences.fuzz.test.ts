import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { checkBusy, parseBusy, parseHours } from './busy'
import { TODAY } from './data'
import { load, save, type Snapshot } from './store'

const box = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } } as Storage
const numRuns = Number(process.env.RUNS ?? 3000)

const piece = fc.constantFrom('I\'m', 'I’m', 'im', 'I\'ll be', 'busy', 'away', 'free', 'not', 'never', 'Monday', 'tue', 'Fri', 'Sunday', 'today', 'tomorrow', 'weekend', 'next 0 days', 'next 2 days',
  'next 99999999999 days', 'from', 'to', 'and', '-', '–', '4', '25', '4:60', '12am', 'after 7pm', 'Chemistry', '📚', 'مشغول', 'bận', '\u0000')
const cased = fc.tuple(piece, fc.boolean()).map(([p, up]) => up ? p.toUpperCase() : p)
const sentence = fc.oneof(
  { weight: 4, arbitrary: fc.array(fc.tuple(cased, fc.constantFrom(' ', ' ', '  ', '', '\n')), { minLength: 1, maxLength: 7 }).map((list) => list.map(([p, gap]) => p + gap).join('')) },
  fc.string({ unit: 'binary' }),
)
const base: Snapshot = { plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 7, ready: true, startPlan: false, explain: 'text' }

test('no sentence breaks the busy box, and free, not and never change nothing (FUZZ-plan-01)', async () => {
  await fc.assert(fc.property(sentence, (text) => {
    const block = parseBusy(text), hours = parseHours(text)
    if (block) expect(checkBusy(block)).toEqual(block)
    if (hours) {
      expect(hours.day >= TODAY && hours.day <= 6 && hours.start >= 0 && hours.start < 1440 && hours.dur > 0 && hours.start + hours.dur <= 1440, JSON.stringify(hours)).toBe(true)
      save({ ...base, events: [hours] })
      expect(load()!.events).toEqual([hours])
    }
    if (/\b(free|not|never)\b/i.test(text)) expect([block, hours]).toEqual([null, null])
  }), { numRuns })
}, 50_000)

test('whatever the model answers, only days from today to Sunday come out', async () => {
  const near = fc.oneof(fc.integer({ min: -10, max: 500 }), fc.double(), fc.constant(undefined))
  const answer = fc.oneof(fc.anything(), fc.record({ type: fc.constantFrom('block', 'deadline', 'x'), from: near, to: near, date: near }))
  await fc.assert(fc.property(answer, (a) => {
    const c = checkBusy(a)
    if (c?.type === 'block') expect(Number.isInteger(c.from) && Number.isInteger(c.to) && c.from >= TODAY && c.from <= c.to && c.to <= 6, JSON.stringify(c)).toBe(true)
  }), { numRuns })
}, 50_000)

test('a very long sentence is turned down quickly', () => {
  for (const p of ['busy ', 'next 2 days ', ' ', '4 to ', 'I\'m ', 'Friday, ']) {
    const text = p.repeat(Math.ceil(100_000 / p.length))
    const t = performance.now()
    expect([parseBusy(text), parseHours(text)]).toEqual([null, null])
    expect(performance.now() - t, p).toBeLessThan(1000)
  }
})
