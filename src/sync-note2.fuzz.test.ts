import * as fc from 'fast-check'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { recordKey } from './cloud'
import { computer, server } from './cloud.fake'
vi.mock('./auth', () => ({ client: async () => ({}) }))

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const junk = fc.oneof(fc.constantFrom<unknown>(undefined, '', 5, {}, null, 'x'.repeat(1000)), fc.anything())
// A note naming another student is left out: removing that week is on purpose.
const note = fc.oneof(
  fc.string(),
  fc.anything().map((v) => JSON.stringify(v) ?? 'undefined'),
  fc.record({ user: fc.constantFrom<unknown>('a', 5, null), rev: fc.constantFrom<unknown>(1, 0, -1, 1.5, 1e300, '1', undefined), base: junk, sent: junk }).map((r) => JSON.stringify(r) ?? 'x'),
).filter((s) => { try { const r = JSON.parse(s); return !(typeof r?.user === 'string' && r.user !== 'a') } catch { return true } })

test('junk in the sync note never costs this device its week, and never sends for ever', async () => {
  await fc.assert(fc.asyncProperty(note, async (text) => {
    vi.clearAllTimers()
    const db = server(), c = computer(db)
    db.write('a', { weekStart: 1, items: ['there'] })
    c.edit('here')
    c.storage.set('semita.owner', 'a'); c.storage.set(recordKey, text)
    await c.tab().start(() => {})
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(c.items()).toContain('here')
    expect(c.net.writes).toBeLessThan(10)
  }), { numRuns: Number(process.env.RUNS ?? 300) })
}, 50_000)
