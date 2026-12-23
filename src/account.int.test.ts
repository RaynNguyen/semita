import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

// The real sign-in, saving, week and extension code together. Only the network, the browser and the extension are stand-ins.
type Row = { rev: number; data: Record<string, unknown>; updated_at: string }
type Session = { user: { id: string; email: string } }
const net = vi.hoisted(() => ({ rows: new Map<string, Row>(), writes: [] as string[], online: true, lose: false, hold: null as Promise<void> | null, held: 0, session: null as null | object, client: null as unknown }))
vi.mock('./me', () => ({ ME: null }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => net.client }))

type Device = { storage: Map<string, string>; session: Session | null; locks: boolean }
const device = (locks = true): Device => ({ storage: new Map(), session: null, locks })
let here: Device, events: Record<string, ((e: object) => void)[]>, told: ((event: string, session: Session | null) => void)[], log: string[], extension: ((type: string) => unknown) | null
const reload = vi.fn()

async function send(q: { op: string; value?: { data: Row['data']; rev?: number; user_id?: string }; where: Record<string, unknown> }) {
  const me = here.session?.user.id
  if (net.hold) { net.held++; await net.hold }
  if (!net.online) return { data: null, error: { code: '', message: '' }, status: 0 }
  const refuse = (code: string, status = 400) => ({ data: null, error: { code, message: code }, status })
  if (!me) return refuse('42501', 401)
  const row = net.rows.get(me), copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
  if (q.op === 'select') return { data: row && q.where.user_id === me ? [copy(row)] : [], error: null, status: 200 }
  if (q.op === 'insert') { if (q.value!.user_id !== me) return refuse('42501', 403); if (row) return refuse('23505', 409) }
  if (q.op === 'update') { if (!row || q.where.user_id !== me || q.where.rev !== row.rev) return { data: [], error: null, status: 200 }; if (q.value!.rev !== row.rev + 1) return refuse('40001') }
  const rev = q.op === 'insert' ? 1 : row!.rev + 1
  net.rows.set(me, { rev, data: copy(q.value!.data), updated_at: new Date().toISOString() }); net.writes.push(`${q.op} ${me} ${rev}`)
  if (net.lose) { net.lose = false; return { data: null, error: { code: '', message: '' }, status: 0 } }
  return { data: [{ rev }], error: null, status: 200 }
}
net.client = {
  auth: {
    exchangeCodeForSession: async (who: string) => { here.session = { user: { id: who, email: `${who}@example.com` } }; return { data: { session: here.session }, error: null } },
    getSession: async () => ({ data: { session: here.session }, error: null }),
    signOut: async () => { log.push('signOut'); here.session = null; told.forEach((f) => f('SIGNED_OUT', null)); return { error: null } },
    onAuthStateChange: (f: (typeof told)[number]) => { told.push(f) },
  },
  from: () => {
    const q = { op: 'select', where: {} } as Parameters<typeof send>[0]
    const b: Record<string, unknown> = { select: () => b, retry: () => b, insert: (v: never) => { q.op = 'insert'; q.value = v; return b }, update: (v: never) => { q.op = 'update'; q.value = v; return b }, eq: (k: string, v: unknown) => { q.where[k] = v; return b }, abortSignal: () => send(q) }
    return b
  },
}

/** Lets everything that waits only on promises finish. Timers move when a test says so. */
const settle = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)) }
const pass = async (ms: number) => { await settle(); vi.advanceTimersByTime(ms); await settle() }
const fire = async (name: string, e: object = {}) => { events[name]?.forEach((f) => f(e)); await settle() }
/** Opens the site on a device, as a fresh page. The page that was open before is gone. */
async function open(d: Device, search = '') {
  const now = Date.now(); vi.clearAllTimers(); vi.setSystemTime(now); vi.resetModules() // clearing also winds the clock back
  here = d; events = {}; told = []; log = []
  const listen = (name: string, f: (e: object) => void) => { (events[name] ??= []).push(f) }
  const s = d.storage
  vi.stubGlobal('localStorage', { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => { s.set(k, String(v)) }, removeItem: (k: string) => { s.delete(k) }, key: (i: number) => [...s.keys()][i] ?? null, get length() { return s.size } })
  vi.stubGlobal('location', { search, hash: '', pathname: '/', origin: 'https://site.test', reload })
  vi.stubGlobal('history', { replaceState: () => {} })
  vi.stubGlobal('navigator', d.locks ? { locks: { request: (_: string, f: () => unknown) => f() } } : {})
  vi.stubGlobal('document', { addEventListener: listen, visibilityState: 'visible', hidden: false })
  vi.stubGlobal('addEventListener', listen)
  vi.stubGlobal('chrome', extension ? { runtime: { sendMessage: (_: string, m: { type: string }, reply: (a: unknown) => void) => { log.push(m.type); const a = extension!(m.type); if (a !== undefined) reply(a) } } } : undefined)
  const auth = await import('./auth'), state = await import('./state'), cloud = await import('./cloud'), school = await import('./school'), data = await import('./data'), store = await import('./store')
  await settle()
  return { auth, cloud, school, data, store, ...state }
}
/** Signs in and opens the week, as the two page loads after Google do. */
async function enter(d: Device, who: string) {
  await open(d, `?code=${who}`)
  const page = await open(d)
  const ok = await page.cloud.startCloud()
  await settle()
  return { ...page, ok }
}
const saved = (who = 'a') => net.rows.get(who)?.data as { deadlines: { title: string }[]; courses?: { name: string }[]; weekStart?: string; school?: object; grades?: object; plan: object[] } | undefined
const work = (title: string, day = 4) => ({ day, title, course: 'chem' as const })
const left = (d: Device) => [...d.storage.keys()].filter((k) => k !== 'semita.study' && k !== 'semita.theme')
const at = (day: number, hour: number) => vi.setSystemTime(new Date(2027, 0, day, hour))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); at(11, 16)
  Object.assign(net, { rows: new Map(), writes: [], online: true, lose: false, hold: null, held: 0 }); extension = null; reload.mockClear()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe.each([['with', true], ['without', false]])('a whole week, %s browser locks', (_, locks) => {
  test('it survives sign-in, saving, a second device and a new Monday', async () => {
    const laptop = device(locks), phone = device(locks)
    await open(laptop, '?code=a')
    expect([laptop.storage.get('semita.owner'), laptop.storage.get('semita.signedIn'), reload.mock.calls.length]).toEqual(['a', '1', 1])
    let page = await open(laptop)
    expect(await page.cloud.startCloud()).toBe(true)
    expect(net.writes).toEqual(['insert a 1'])

    const { answerTopic } = await import('./topics')
    const question = { prompt: 'p', quote: 'q', correct: 'A' as const, choices: (['A', 'B'] as const).map((k) => ({ k, text: k, mistake: '' })) }
    page.update({ ready: true, courses: [{ id: 'chem', name: 'AP Chemistry' }, { id: 'c1', name: 'Ceramics' }], deadlines: [work('Lab report')], picks: { 'Study hall': 'skip' },
      events: [{ title: 'Match', day: 2, start: 960, dur: 60, own: true }], topics: { 'Chemistry 6.4': { notes: 'n', questions: [question] } } })
    page.update(answerTopic(page.getState(), 'Chemistry 6.4', 0, true))
    await pass(1400); expect(net.writes).toHaveLength(1)
    await pass(200); expect(net.writes).toEqual(['insert a 1', 'update a 2'])
    const week = page.getState()

    let other = await enter(phone, 'a')
    expect(other.getState()).toEqual(week)
    expect(other.getState().topics!['Chemistry 6.4'].card!.due).toBeInstanceOf(Date)
    expect(net.writes).toHaveLength(2)

    at(18, 8)
    const tablet = device(locks); await open(tablet, '?code=a') // its first page of the new week
    for (const d of [phone, tablet, laptop]) {
      page = await open(d); await page.cloud.startCloud(); await pass(5000)
      expect([page.getState().weekStart, page.getState().deadlines[0].day]).toEqual(['2027-01-18', -3])
      expect(net.writes, 'a new week alone is not a change to send').toHaveLength(2)
    }
    page.update({ deadlines: [...page.getState().deadlines, work('Essay')] }); await pass(1600)
    expect(net.writes).toHaveLength(3)
    const now = page.getState()
    other = { ...await open(phone), ok: await (await import('./cloud')).startCloud() }; await pass(5000)
    expect(other.getState()).toEqual(now)
    expect(net.writes).toHaveLength(3)
  })
})

describe('"Delete everything"', () => {
  /** What Settings does. */
  const remove = async (page: Awaited<ReturnType<typeof open>>) => { page.reset(); page.update({}); return page.cloud.flush().then(() => 'deleted', () => 'not online yet') }
  const start = async () => { const d = device(), page = await enter(d, 'a'); page.update({ deadlines: [work('Old')] }); await pass(1600); return { d, page } }
  test('a week that was saved online is emptied there too', async () => {
    const { page } = await start()
    expect(await remove(page)).toBe('deleted')
    expect(saved()!.deadlines).toEqual([])
  })
  test('after a first save whose reply was lost, it is deleted or says it is not', async () => {
    const d = device(); await open(d, '?code=a')
    const page = await open(d); page.update({ deadlines: [work('Old')] }); net.lose = true
    await page.cloud.startCloud(); await settle()
    expect(saved()!.deadlines).toHaveLength(1)
    const said = await remove(page); await fire('online'); await pass(2000)
    expect(said === 'deleted' && saved()!.deadlines.length > 0).toBe(false)
  })
  test('on a new device that is offline, it does not say it is done, and asks before the online week goes', async () => {
    await start()
    const d = device(); await open(d, '?code=a'); net.online = false
    const page = await open(d); await page.cloud.startCloud(); await settle()
    expect(await remove(page)).toBe('not online yet')
    net.online = true; await fire('online'); await pass(2000)
    expect(await page.cloud.flush().then(() => 'sent', (e) => e.message)).toMatch(/Choose which one/)
    expect(saved()!.deadlines).toHaveLength(1)
  })
})

describe('signing out leaves nothing of this student', () => {
  const start = async () => {
    const d = device(); d.storage.set('semita.study', '{}'); d.storage.set('semita.theme', 'dark')
    const page = await enter(d, 'a'); page.update({ deadlines: [work('Private')] }); await pass(1600); reload.mockClear()
    return { d, page }
  }
  const held = () => { let go = () => {}; net.hold = new Promise((r) => { go = r }); return () => { net.hold = null; go() } }
  test('a change still being sent is waited for', async () => {
    const { d, page } = await start(), go = held()
    page.update({ deadlines: [work('Newer')] }); await pass(1600)
    const out = page.auth.signOut(); await settle()
    expect(reload).not.toHaveBeenCalled()
    go(); await out
    expect([left(d), reload.mock.calls.length, saved()!.deadlines[0].title]).toEqual([[], 1, 'Newer'])
  })
  test('an extension that never answers does not hold it up', async () => {
    extension = (type) => type === 'forget' ? undefined : null
    const { d, page } = await start()
    await page.auth.signOut()
    expect([log.indexOf('forget') < log.indexOf('signOut') && log.includes('forget'), left(d), reload.mock.calls.length]).toEqual([true, [], 1])
  })
  test('a newer week that arrives after the page was told to reload is not written back', async () => {
    const { d, page } = await start()
    const row = net.rows.get('a')!; net.rows.set('a', { ...row, rev: 3, data: { ...row.data, deadlines: [work('From the phone')] } })
    const go = held(); void page.cloud.pull(); await settle()
    expect(net.held).toBe(1)
    await page.auth.signOut(true); go(); await pass(5000)
    expect(left(d)).toEqual([])
  })
  test('"Sign out anyway" with a change on its way writes nothing back, and the next student gets nothing', async () => {
    const { d, page } = await start(), go = held()
    page.update({ deadlines: [work('Secret')] }); await pass(1600)
    await page.auth.signOut(true); go(); await pass(5000)
    expect(left(d)).toEqual([])
    const next = await enter(d, 'b')
    expect(JSON.stringify([next.getState(), saved('b')])).not.toMatch(/Secret|Private/)
    expect(saved('b')!.deadlines).toEqual([])
  })
})

describe('what the school extension read', () => {
  const site = (from: string, who: string, when: number, more: object) => ({ site: `https://${from}.test`, who, name: 'Student A', at: when, state: 'ok', missed: [], courses: [{ name: 'AP Chemistry', terms: [{ term: 'Q1', grade: 'A 95' }] }], ...more })
  let when = 1000, who = 'aa11', gone = false
  const reply = (type: string) => {
    if (type === 'forget') { gone = true; return { version: 1 } }
    return gone ? { version: 1 } : { version: 1, powerschool: site('ps', who, when, { work: [{ id: 'p1', title: 'Lab report', course: 'AP Chemistry', due: '2027-01-15' }], history: [] }), schoology: site('sg', 'bb22', when, { work: [{ id: 's9', title: 'Lab report', course: 'AP Chemistry', due: '2027-01-15' }] }) }
  }
  test('it waits for a yes, is planned, saved once, and only ever for the right student', async () => {
    when = 1000; who = 'aa11'; gone = false; extension = reply
    const d = device(), page = await enter(d, 'a'), { planTime } = await import('./busy'), { sessionOf } = await import('./due')
    page.update({ ready: true, courses: [{ id: 'chem', name: 'AP Chemistry' }] }); await pass(1600)
    const before = net.writes.length
    await page.school.check(); await pass(2000)
    expect([page.getState().deadlines, page.getState().school, net.writes.length]).toEqual([[], undefined, before])

    page.school.accept({})
    expect(page.getState().deadlines.map((x) => [x.title, x.day, x.src])).toEqual([['Lab report', 4, 's9']])
    const lab = page.getState().deadlines[0]
    page.update({ plan: planTime(page.getState(), lab)! })
    expect(sessionOf(page.getState(), lab)!.day).toBeLessThan(4)
    await pass(1600)
    expect(net.writes).toHaveLength(before + 1)
    expect(JSON.stringify(net.rows.get('a'))).not.toContain('Student A')

    // Another computer read later than this one.
    page.school.startSchool(); await settle()
    const row = net.rows.get('a')!, data = structuredClone(row.data) as ReturnType<typeof page.getState>
    data.school!.at = { powerschool: 3000, schoology: 3000 }; data.deadlines[0].day = 6
    net.rows.set('a', { ...row, rev: row.rev + 1, data: data as unknown as Row['data'] }); when = 2000
    await fire('visibilitychange'); await pass(2000)
    expect([page.getState().deadlines[0].day, net.writes.length]).toEqual([6, before + 1])

    // Another student signs in to PowerSchool on this computer.
    who = 'cc33'; when = 4000
    const same = page.getState()
    await page.school.check(); page.school.accept({}); await pass(2000)
    expect([page.getState(), net.writes.length]).toEqual([same, before + 1])

    who = 'aa11'; log = []
    await page.school.disconnectSchool(); await pass(1600)
    expect(log).toEqual(['forget', 'get'])
    expect([page.getState().school, page.getState().grades, saved()!.school, saved()!.grades]).toEqual([undefined, undefined, undefined, undefined])
    expect([saved()!.deadlines.length, saved()!.courses!.length, saved()!.plan.length]).toEqual([1, 1, 1])
    gone = false; when = 5000
    await page.school.check(); await pass(2000)
    expect(page.getState().school).toBeUndefined()
  })
})
