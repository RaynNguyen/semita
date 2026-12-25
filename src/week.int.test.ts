import { afterAll, expect, test, vi } from 'vitest'

const memory = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } } as Storage
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
afterAll(() => { vi.useRealTimers() })

/** A page opened by an account at this time: everything reads the saved week afresh. */
async function open(now: Date) {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['Date'], now })
  const state = await import('./state'), busy = await import('./busy'), progress = await import('./progress'), store = await import('./store'), topics = await import('./topics')
  return { ...state, ...busy, ...progress, ...store, ...topics }
}
const plain = (x: unknown) => JSON.parse(JSON.stringify(x))
const overlaps = (plan: { day: number; start: number; dur: number }[]) => plan.filter((a, i) => plan.some((b, j) => j > i && a.day >= 0 && a.day === b.day && a.start < b.start + b.dur && b.start < a.start + a.dur))

test('a busy week is the same when reopened, and each new Monday rolls it once and loses no work', async () => {
  let page = await open(new Date(2027, 0, 13, 10))
  page.update({ courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'lit', name: 'World Literature' }] })
  for (const d of [{ day: 4, title: 'Lab report', course: 'chem' as const }, { day: 6, title: 'Essay', course: 'lit' as const }]) {
    page.update({ deadlines: [...page.getState().deadlines, d] })
    page.update({ plan: page.planTime(page.getState(), d)! })
  }
  const unit = ['6.1', '6.2', '6.3', '6.4'].map((n) => ({ id: 'topic-' + n, title: n, topic: page.keyOf('Chemistry', n), course: 'chem' as const, day: -1, start: -1, dur: 30 }))
  page.update({ plan: page.planTopics(page.getState(), unit).plan, later: ['Chemistry 6.5', 'Chemistry 6.6'] })

  const hours = page.parseHours('busy tomorrow 4 to 6')!
  expect(hours).toMatchObject({ day: 3, start: 960, dur: 120 })
  page.update({ events: [hours], plan: page.addHours(page.getState(), [hours]).plan })
  const friday = page.parseBusy('busy Friday')!
  expect(friday).toEqual({ type: 'block', from: 4, to: 4 })
  page.update({ plan: page.squeezeWeek(page.getState(), [4], page.getState().testDay).plan, blocked: [4] })
  expect(page.getState().plan.filter((s) => s.day === 4 || (s.day === 3 && s.start < 1080 && s.start + s.dur > 960))).toEqual([])

  const shown = plain(page.getState())
  page = await open(new Date(2027, 0, 13, 20))
  expect(plain(page.getState()), 'the week shown is the week saved').toEqual(shown)

  const done = page.getState().plan.find((s) => s.day >= 0)!
  page.update({ history: page.toggleDone(page.getState(), done) })
  const kept = page.getState().plan.filter((s) => s.id !== done.id).map((s) => s.id)
  expect(kept).toHaveLength(5)
  const saved = new Map(memory)

  for (const [monday, days] of [[18, 7], [39, 28]]) { // the next Monday, and Monday Feb 8
    memory.clear(); saved.forEach((v, k) => memory.set(k, v))
    page = await open(new Date(2027, 0, monday, 8))
    page.roll()
    const week = page.getState(), ids = week.plan.map((s) => s.id)
    for (const id of kept) expect(ids.filter((x) => x === id), id).toHaveLength(1)
    expect(ids).not.toContain(done.id)
    const extra = week.plan.filter((s) => !kept.includes(s.id))
    expect(extra.filter((s) => !s.id.startsWith('review-') && !['Chemistry 6.5', 'Chemistry 6.6'].includes(s.topic!))).toEqual([])
    expect(overlaps(week.plan)).toEqual([])
    expect(week.plan.filter((s) => !(s.day === -1 || (s.day >= 0 && s.day <= 6 && (s.day > 0 || s.start >= 480)))), 'in this week, not before now').toEqual([])
    expect(week.blocked).toEqual([])
    expect(week.deadlines.map((d) => d.day)).toEqual([4 - days, 6 - days])
    expect(plain(page.load())).toEqual(plain(week))

    page = await open(new Date(2027, 0, monday, 18))
    page.roll()
    expect(plain(page.getState()), 'rolled once').toEqual(plain(week))
  }
})
