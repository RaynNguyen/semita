import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { recordKey } from './cloud'
import { computer, open, server } from './cloud.fake'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

// The fingerprint is stored on every signed-in device. If an update computes it differently,
// a device with no changes looks changed and is asked to choose a week. Never change this text.
test('a device that saved with an earlier version still takes the newer week without asking', async () => {
  const db = server(), c = computer(db)
  db.write('a', { weekStart: 1, items: ['x', 'y'] })
  db.rows.get('a')!.rev = 5
  c.put({ weekStart: 1, items: ['x'] })
  c.storage.set('semita.owner', 'a')
  c.storage.set(recordKey, '{"user":"a","rev":4,"base":"29:1913362880186811","sent":""}')
  const tab = await open(c)
  expect(tab.getState().at).toBe('saved')
  expect(c.items()).toEqual(['x', 'y'])
  expect([c.net.writes, c.downloads.length]).toEqual([0, 0])
})
