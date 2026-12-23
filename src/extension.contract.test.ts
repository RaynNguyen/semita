import { beforeEach, expect, test, vi } from 'vitest'
import background from '../extension/background.js?raw'
import manifest from '../extension/manifest.json?raw'
import fixture from './extension.fixture.json'

// One message, both ends: what the extension stores (hand written here, as read.js writes it) goes through background.js to the page.
// An installed copy of the extension does not update itself, so the page must keep reading this shape.
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) })
vi.stubGlobal('addEventListener', () => {})
vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 0, 18, 9))
const { getState, reset, update } = await import('./state')
const { load } = await import('./store')
const { merge, readMessage } = await import('./school')
const { ask, EXTENSION } = await import('./extension')

const origin = new URL(JSON.parse(manifest).externally_connectable.matches[0]).origin
type Listener = (message: unknown, sender: object, reply: (answer: unknown) => void) => unknown
let external: Listener, kept: Record<string, unknown>
const none = { addListener: () => {} }, plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const chrome = {
  runtime: {
    onInstalled: none, onMessage: none,
    onMessageExternal: { addListener: (f: Listener) => { external = f } },
    sendMessage: (id: string, message: unknown, reply: (answer: unknown) => void) => { if (id === EXTENSION) external(plain(message), { origin, frameId: 0 }, (a) => reply(plain(a))) },
  },
  permissions: { onAdded: none, onRemoved: none, getAll: async () => ({ origins: [] }), remove: async () => true },
  storage: { local: {
    get: async (keys: string[]) => plain(Object.fromEntries(keys.filter((k) => k in kept).map((k) => [k, kept[k]]))),
    set: async (more: object) => { Object.assign(kept, more) },
    remove: async (keys: string[]) => { for (const k of keys) delete kept[k] },
  } },
}
new Function('chrome', background)(chrome)
vi.stubGlobal('chrome', chrome)
const get = () => ask('get')
beforeEach(() => { box.clear(); reset(); update({ courses: [{ id: 'chem', name: 'AP Chemistry' }], deadlines: [], ready: true }); kept = plain({ ...fixture.stored, left: 1, force: true }) })

test('asking gives the two sites as stored, and nothing else in storage', async () => {
  expect(await get()).toStrictEqual({ version: 1, ...fixture.stored })
})

test('the page reads the message as written down, and the week it makes can be saved', async () => {
  const read = readMessage(await get())!
  expect(read).toStrictEqual(fixture.read)
  update(merge(getState(), read))
  expect(getState().deadlines.length).toBeGreaterThan(0)
  expect(load()).toEqual(getState())
})

test('fields the page does not know change nothing', async () => {
  const m = plain(await get()) as Record<string, any>
  for (const o of [m, m.powerschool, m.powerschool.courses[0], m.powerschool.work[0], m.schoology.materials['900'].items[0]]) o.newer = { field: 1 }
  expect(readMessage(m)).toStrictEqual(fixture.read)
})

test('another version is refused, and a state the page does not know counts as an error', async () => {
  const m = await get() as Record<string, any>
  expect([null, [], {}, { ...m, version: 2 }, { ...m, version: '1' }, { ...m, version: undefined }].map(readMessage)).toEqual(Array(6).fill(null))
  expect(readMessage({ ...m, powerschool: { ...m.powerschool, state: 'new' } })!.state.powerschool).toBe('error')
})

test('only the top page of the site gets an answer, and only to the two questions', () => {
  const reply = vi.fn()
  const answers = [
    external({ type: 'get' }, { origin: 'https://evil.test', frameId: 0 }, reply),
    external({ type: 'forget' }, { origin: 'https://evil.test', frameId: 0 }, reply),
    external({ type: 'get' }, { origin, frameId: 1 }, reply),
    external({ type: 'forget' }, { origin, frameId: 1 }, reply),
    external({ type: 'everything' }, { origin, frameId: 0 }, reply),
  ]
  expect([answers, reply.mock.calls.length, Object.keys(kept).sort()]).toEqual([Array(5).fill(undefined), 0, ['force', 'left', 'powerschool', 'schoology']])
})

test('asking to forget empties the storage and leaves the time it was done', async () => {
  expect(await ask('forget')).toStrictEqual({ version: 1 })
  expect(Object.keys(kept)).toEqual(['left'])
})
