import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import type { Site } from './school'
import type { Snapshot } from './store'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
const { isoOf, TODAY } = await import('./data')
const { markDone, removeWork } = await import('./due')
const { getState, reset, update } = await import('./state')
const { load } = await import('./store')
const { merge, newer, readMessage } = await import('./school')

// The school is read again and again, one site or both, while the student ticks, moves and removes work. A read never undoes what they did.
const work = fc.array(fc.record({ day: fc.integer({ min: 1, max: 20 }), in: fc.constantFrom<Site[][]>(['schoology'], ['powerschool'], ['schoology', 'powerschool']) }), { minLength: 1, maxLength: 4 })
const pick = fc.nat(3)
const step = fc.oneof(
  { weight: 3, arbitrary: fc.record({ do: fc.constant('read' as const), from: fc.constantFrom<Site[][]>(['schoology'], ['powerschool'], ['schoology', 'powerschool']) }) },
  fc.record({ do: fc.constantFrom('score' as const, 'tick' as const, 'remove' as const, 'topics' as const, 'own' as const), pick }),
  fc.record({ do: fc.constant('move' as const), pick, day: fc.integer({ min: 21, max: 40 }) }),
)
test('reads in any order never undo what the student did, and no work shows twice', async () => {
  await fc.assert(fc.asyncProperty(work, fc.constantFrom<Site[][]>(['schoology'], ['powerschool'], ['schoology', 'powerschool']), fc.array(step, { minLength: 1, maxLength: 12 }), async (list, first, steps) => {
    box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true })
    let at = 1000, owns = 0
    const scored = new Set<number>(), ticked = new Set<number>(), removed = new Set<number>(), moved = new Map<number, number>(), noted = new Set<number>()
    const title = (i: number) => `Work ${i}`, find = (i: number) => getState().deadlines.filter((d) => d.title === title(i)), mine = () => getState().deadlines.filter((d) => d.title.startsWith('Own'))
    const read = (from: Site[]) => readMessage({ version: 1, ...Object.fromEntries(from.map((s) => [s, { site: 'https://school.test', who: s, at, state: 'ok', courses: [{ name: 'AP Chemistry' }],
      work: list.flatMap((w, i) => (w.in.includes(s) ? [{ id: s[0] + i, title: title(i), course: 'AP Chemistry', due: isoOf(TODAY + w.day), score: scored.has(i) && s === 'powerschool' ? '9/10' : '' }] : [])) }])) })!
    const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown
    const week = (s: Snapshot) => plain({ ...s, deadlines: [...s.deadlines].sort((a, b) => a.day - b.day || a.title.localeCompare(b.title)) }) // every page sorts them
    update(merge(getState(), read(first)))
    for (const s of steps) {
      const own = mine()
      if (s.do === 'read') {
        at += 1000
        const r = read(s.from), next = s.from.every((x) => getState().school!.who[x]) ? newer(getState(), r) : r // a site they had not agreed to yet
        update(merge(getState(), next))
        expect(week({ ...getState(), ...merge(getState(), next) }), 'the same read twice changed something').toEqual(week(getState()))
        expect(mine()).toEqual(own)
      } else if (s.do === 'own') update({ deadlines: [...getState().deadlines, { day: TODAY + 3, title: `Own ${owns++}`, course: 'chem' }] })
      else {
        const i = s.pick % list.length, d = find(i)[0]
        if (s.do === 'score') scored.add(i)
        else if (d && s.do === 'tick') { update(markDone(getState(), d, true)); ticked.add(i) }
        else if (d && s.do === 'remove') { update(removeWork(getState(), d)); removed.add(i) }
        else if (d) {
          update({ deadlines: getState().deadlines.map((x) => (x !== d ? x : s.do === 'move' ? { ...x, day: TODAY + s.day, edited: true } : { ...x, topics: ['Chemistry 6.4'] })) })
          if (s.do === 'move') moved.set(i, TODAY + s.day); else noted.add(i)
        }
      }
      list.forEach((_, i) => {
        const now = find(i)
        expect(now.length, `${title(i)} shows twice, or is back after it was removed`).toBeLessThanOrEqual(removed.has(i) ? 0 : 1)
        if (!now.length) return
        if (ticked.has(i)) expect(now[0].done, 'a tick was lost').toBe(true)
        if (moved.has(i)) expect(now[0].day, 'a moved date went back').toBe(moved.get(i))
        if (noted.has(i)) expect(now[0].topics, 'its topics were lost').toEqual(['Chemistry 6.4'])
      })
      expect(plain(load())).toEqual(plain(getState()))
    }
  }), { numRuns: Number(process.env.RUNS ?? 300) })
}, 50_000)
