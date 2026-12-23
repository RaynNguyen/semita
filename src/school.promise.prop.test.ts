import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import type { Choice, Site } from './school'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
let answer: unknown = null
vi.stubGlobal('chrome', { runtime: { sendMessage: (_: string, __: unknown, reply: (a: unknown) => void) => reply(answer) } })
const { isoOf, TODAY } = await import('./data')
const { goneKey } = await import('./imports')
const { getState, reset, update } = await import('./state')
const { accept, check, readMessage, toAdd, unplaced } = await import('./school')

// The first number a new student reads is "Found N due dates". It is what pressing the button adds, and later automatic reads never bring in another student.
const runs = (n: number) => ({ numRuns: Number(process.env.RUNS ?? n) })
const titles = ['Lab', 'Essay', 'Quiz']
const item = fc.record({
  course: fc.constantFrom('AP Chemistry', 'Ceramics', 'Pottery'), title: fc.constantFrom(...titles), day: fc.constantFrom(-3, 2, 5, 400),
  mark: fc.constantFrom('', '9/10', 'missing', 'collected'), in: fc.constantFrom<Site[][]>(['schoology'], ['powerschool'], ['schoology', 'powerschool']), section: fc.boolean(),
})
type Item = typeof item extends fc.Arbitrary<infer T> ? T : never
const message = (list: Item[], who: Partial<Record<Site, string>>, at = 1000, prefix = '') => ({ version: 1, ...Object.fromEntries((['schoology', 'powerschool'] as const).filter((s) => who[s]).map((s) => {
  const mine = list.map((w, i) => ({ ...w, i })).filter((w) => w.in.includes(s))
  // Schoology often writes the section after the name. PowerSchool does not.
  const name = (w: Item) => (s === 'schoology' && w.section ? `${w.course}: Section 2` : w.course)
  return [s, { site: 'https://school.test', who: who[s], at, state: 'ok', courses: [...new Set(mine.map(name))].map((n) => ({ name: n, grade: 'A' })),
    work: mine.map((w) => ({ id: s[0] + prefix.length + w.i, title: prefix + w.title, course: name(w), due: isoOf(TODAY + w.day), score: w.mark === '9/10' ? w.mark : '', ...((w.mark === 'missing' || w.mark === 'collected') && { flags: [w.mark] }) })) }]
})) })

/** What the page does: it asks the extension, shows the suggestions, the student changes some, and presses the button. */
async function agree(m: unknown, changes: Choice[]) {
  answer = m
  await check()
  const read = readMessage(m)!, waiting = unplaced(getState(), read)
  const choices = Object.fromEntries(waiting.map((w, i) => [w.name, changes[i] ?? w.suggest]))
  const promised = toAdd(getState(), read, choices), before = getState().deadlines.length
  accept(choices)
  return { promised, added: getState().deadlines.length - before, open: getState().deadlines.slice(before).every((d) => !d.done) }
}
const fresh = (more: object = {}) => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true, ...more }) }
const typed = fc.array(fc.record({ title: fc.constantFrom(...titles), day: fc.constantFrom(2, 5), removed: fc.boolean() }), { maxLength: 3 })

test('the number of due dates promised is the number added, also over work typed in or removed before', async () => {
  await fc.assert(fc.asyncProperty(fc.array(item, { minLength: 1, maxLength: 6 }), typed, fc.array(fc.constantFrom<Choice>('new', 'skip', 'chem'), { maxLength: 3 }), async (list, before, changes) => {
    const own = before.map((t) => ({ day: TODAY + t.day, title: t.title, course: 'chem' as const, removed: t.removed }))
    fresh({ deadlines: own.filter((d) => !d.removed).map(({ removed: _, ...d }) => d), picks: Object.fromEntries(own.filter((d) => d.removed).map((d) => [goneKey(d), 'skip'])) })
    const got = await agree(message(list, { schoology: 'ann', powerschool: 'ann' }), changes)
    expect([got.added, got.open]).toEqual([got.promised, true])
  }), runs(600))
}, 50_000)

test('when the two sites write a course in different capitals, the promise still matches what is added', async () => {
  fresh()
  const work = (course: string, id: string, title: string) => ({ courses: [{ name: course, grade: 'A' }], work: [{ id, title, course, due: isoOf(TODAY + 2) }] })
  const site = (more: object) => ({ site: 'https://school.test', who: 'ann', at: 1000, state: 'ok', ...more })
  const got = await agree({ version: 1, powerschool: site(work('Ceramics', 'p1', 'Glaze')), schoology: site(work('CERAMICS: Section 2', 's1', 'Journal')) }, [])
  expect(got.promised).toBe(got.added)
})

test('later reads bring in nothing from a site nobody agreed to, and nothing of another student', async () => {
  const sites = fc.constantFrom<Site[][]>(['schoology'], ['powerschool'], ['schoology', 'powerschool'])
  const later = fc.array(fc.record({ list: fc.array(item, { minLength: 1, maxLength: 3 }), schoology: fc.constantFrom('', 'ann', 'bob'), powerschool: fc.constantFrom('', 'ann', 'bob') }), { minLength: 1, maxLength: 5 })
  await fc.assert(fc.asyncProperty(fc.array(item, { minLength: 1, maxLength: 4 }), sites, later, async (list, agreed, reads) => {
    fresh()
    await agree(message(list, Object.fromEntries(agreed.map((s) => [s, 'ann']))), [])
    let at = 1000
    for (const r of reads) {
      // Bob's work is named after Bob. Each site says who is signed in there.
      const whose = (s: Site) => message(r.list, { [s]: r[s] }, at, r[s] === 'bob' ? 'B ' : '')
      at += 1000
      answer = { ...whose('schoology'), ...whose('powerschool') }
      await check()
      const got = getState()
      expect([...got.deadlines.map((d) => d.title), ...got.school?.work.map((w) => w.title) ?? []].filter((t) => t.startsWith('B '))).toEqual([])
      if (got.school) expect(Object.keys(got.school.who).filter((s) => !agreed.includes(s as Site))).toEqual([])
      expect(got.deadlines.filter((d) => d.src && !agreed.some((s) => s[0] === d.src![0]))).toEqual([])
    }
  }), runs(300))
}, 50_000)
