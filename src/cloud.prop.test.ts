import * as fc from 'fast-check'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { recordKey } from './cloud'
import { computer, open, reversed, server, type Week } from './cloud.fake'

vi.mock('./auth', () => ({ client: async () => { throw new Error('not used') } }))
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })
const runs = (n: number) => ({ numRuns: Number(process.env.RUNS ?? n) })
type Computer = ReturnType<typeof computer>
type Tab = Awaited<ReturnType<typeof open>>

/** What Settings does: the week is emptied here, saved empty, and sent. */
const removeAll = async (c: Computer, tab: Tab) => { c.device.week.reset(); c.device.week.create(); tab.changed(); await tab.flush().catch(() => {}) }
const step = (does: readonly string[], on: number) => fc.array(fc.record({ do: fc.oneof({ weight: 3, arbitrary: fc.constantFrom('edit', 'sync') }, { weight: 2, arbitrary: fc.constantFrom(...does) }), on: fc.nat(on) }), { maxLength: 30, size: 'max' })
const common = ['look', 'offline', 'online', 'lose', 'reopen', 'week', 'delete'] as const
async function act(c: Computer, tab: Tab, what: string, id: () => string): Promise<Tab> {
  if (what === 'edit') { c.edit(id()); tab.changed() }
  else if (what === 'sync' || what === 'look') await tab.sync(what === 'look')
  else if (what === 'offline' || what === 'online') c.net.online = what === 'online'
  else if (what === 'lose') c.net.loseReply = true
  else if (what === 'week') c.nextWeek()
  else if (what === 'delete') await removeAll(c, tab)
  else if (what === 'reopen') { vi.clearAllTimers(); return open(c) }
  return tab
}

test('one student on one browser: online always ends as what they last had', async () => {
  await fc.assert(fc.asyncProperty(fc.boolean(), step(common, 0), async (online, script) => {
    const db = server(), c = computer(db)
    c.net.online = online
    let tab = await open(c), mine: string[] = [], n = 0, last = -1
    for (const s of script) {
      if (s.do === 'delete') mine = []
      tab = await act(c, tab, s.do, () => { const id = `e${n++}`; mine.push(id); return id })
      expect(tab.getState().at).not.toBe('conflict')
      const { rev } = JSON.parse(c.storage.get(recordKey)!) as { rev: number }
      expect(rev, 'the remembered number went back, or past the server').toSatisfy((r: number) => r >= last && r <= (db.rows.get('a')?.rev ?? -1))
      last = rev
    }
    c.net.online = true; c.net.loseReply = false
    await tab.sync(true); await tab.sync(true)
    expect(db.items()).toEqual(mine)
    const other = computer(db)
    await open(other)
    expect(other.items()).toEqual(mine)
  }), runs(600))
}, 50_000)

test('three devices and a second tab: nothing disappears unasked, and what was deleted stays deleted', async () => {
  let quiet = 0
  await fc.assert(fc.asyncProperty(step([...common, 'keepMine', 'keepTheirs'], 3), async (script) => {
    const db = server(), computers = [computer(db), computer(db), computer(db)]
    const at = [0, 1, 2, 0], tabs: Tab[] = [] // the fourth tab is a second one on the first computer
    for (const i of at) tabs.push(await open(computers[i]))
    const made: string[] = [], gone = new Set<string>()
    let conflict = false
    for (const s of script) {
      const c = computers[at[s.on]], tab = tabs[s.on]
      if (s.do === 'delete') c.items().forEach((id) => gone.add(id))
      if (s.do === 'keepMine' || s.do === 'keepTheirs') { if (tab.getState().at === 'conflict') await tab.choose(s.do === 'keepMine' ? 'this device' : 'other device').catch(() => {}) }
      else if (s.do === 'reopen') tabs[s.on] = await open(c)
      else tabs[s.on] = await act(c, tab, s.do, () => { const id = `e${made.length}`; made.push(id); return id })
      conflict ||= tabs.some((t) => t.getState().at === 'conflict')
    }
    for (const c of computers) { c.net.online = true; c.net.loseReply = false }
    for (const i of [0, 1, 2, 3, 0, 1, 2, 3]) await tabs[i].sync(true)
    conflict ||= tabs.some((t) => t.getState().at === 'conflict')
    const files = computers.flatMap((c) => c.downloads.flatMap((d) => (JSON.parse(d) as Week).items))
    const asked = tabs.flatMap((t, i) => (t.getState().at === 'conflict' ? computers[at[i]].items() : []))
    expect(made.filter((id) => ![...db.items(), ...files, ...asked, ...gone].includes(id)), 'work was lost').toEqual([])
    if (conflict) return
    quiet++
    for (const c of computers) expect(c.items()).toEqual(db.items())
    expect(db.items().filter((id) => gone.has(id)), 'deleted work came back').toEqual([])
  }), runs(600))
  expect(quiet).toBeGreaterThan(Number(process.env.RUNS ?? 600) / 10)
}, 50_000)

test('two students on one computer never get each other’s work, online or offline', async () => {
  await fc.assert(fc.asyncProperty(step([...common, 'switch', 'switch after wiping'], 0), async (script) => {
    const db = server(), c = computer(db)
    let who = 'a', n = 0
    c.storage.set('semita.owner', who)
    let tab = await open(c)
    for (const s of script) {
      if (s.do.startsWith('switch')) {
        vi.clearAllTimers()
        if (s.do !== 'switch') c.storage.clear()
        who = who === 'a' ? 'b' : 'a'
        c.net.user = who; c.storage.set('semita.owner', who)
        tab = await open(c)
      } else tab = await act(c, tab, s.do, () => `${who}${n++}`)
      expect([...db.items('a'), ...(who === 'a' ? c.items() : [])].filter((id) => id[0] === 'b')).toEqual([])
      expect([...db.items('b'), ...(who === 'b' ? c.items() : [])].filter((id) => id[0] === 'a')).toEqual([])
    }
  }), runs(400))
}, 50_000)

test('a week is a change to send only when its content differs, whatever the order of its fields', async () => {
  await fc.assert(fc.asyncProperty(fc.dictionary(fc.string(), fc.jsonValue()), fc.jsonValue(), async (more, extra) => {
    const db = server(), c = computer(db)
    const week = JSON.parse(JSON.stringify({ ...more, weekStart: 1, items: ['x'] })) as Week
    db.write('a', week)
    const tab = await open(c)
    c.put(week); expect(tab.unsent()).toBe(false)
    c.put(reversed(week) as Week); expect(tab.unsent()).toBe(false)
    c.put({ ...week, items: ['x', JSON.stringify(extra)] }); expect(tab.unsent()).toBe(true)
  }), runs(500))
})

test('the online limit is exactly 1,000,000 bytes, in any alphabet', async () => {
  const size = (w: object) => new TextEncoder().encode(JSON.stringify(w)).length
  for (const letter of ['a', 'ả', 'ñ']) for (const over of [-3, 0, 1, 3]) {
    const db = server(), c = computer(db), tab = await open(c), room = 1_000_000 - size({ weekStart: 1, items: [''] })
    const wide = Math.floor((room - 10) / size([letter]) ) // enough of the letter to matter, then plain ones up to the size
    const text = letter.repeat(wide), rest = 1_000_000 + over - size({ weekStart: 1, items: [text] })
    c.put({ weekStart: 1, items: [text + 'a'.repeat(rest)] })
    expect(size(JSON.parse(c.storage.get('week')!))).toBe(1_000_000 + over)
    await tab.sync()
    expect([tab.getState().at, db.items().length], `${letter} ${over}`).toEqual(over > 0 ? ['error', 0] : ['saved', 1])
    c.put({ weekStart: 1, items: ['short'] }); await tab.sync()
    expect(db.items()).toEqual(['short'])
  }
}, 30_000)

test('work deleted on one device does not come back from another whose own save got no reply', async () => {
  const db = server(), phone = computer(db), laptop = computer(db)
  const a = await open(phone), b = await open(laptop)
  laptop.net.loseReply = true; laptop.edit('essay'); await b.sync() // it landed, but the laptop does not know
  await a.sync(true); await removeAll(phone, a)
  await b.sync(true); await a.sync(true)
  expect([b.getState().at, db.items(), phone.items()]).toEqual(['conflict', [], []]) // it cannot tell, so it asks
})

test('a lost reply to a save that matched the last one does not become a conflict after the week rolls', async () => {
  const db = server(), c = computer(db)
  const a = await open(c)
  c.net.online = false
  c.edit('essay'); await a.sync()
  await removeAll(c, a) // back to what was last saved
  c.nextWeek(); c.net.online = true; c.net.loseReply = true
  const b = await open(c) // the empty week lands, the reply does not, then the week rolls
  c.edit('lab'); await b.sync(true); await b.sync(true)
  expect(b.getState().at).not.toBe('conflict')
  expect(db.items()).toEqual(['lab'])
})
