import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { computer, open, server } from './cloud.fake'

vi.mock('./auth', () => ({ client: async () => { throw new Error('not used') } }))
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

// Found by cloud.prop.test.ts with seed -911327179.
test('a save whose reply was lost, taken back by the student: another device’s newer week asks, and does not bring it back', async () => {
  const db = server(), mine = computer(db), other = computer(db), a = await open(mine), b = await open(other)
  mine.net.loseReply = true
  mine.edit('e0'); a.changed(); await a.sync() // lands, but this device never hears so
  await b.sync(true); other.edit('e1'); b.changed(); await b.sync(true)
  mine.net.loseReply = false
  mine.device.week.reset(); mine.device.week.create(); a.changed(); await a.sync()
  expect(mine.items()).toEqual([])
  expect(a.getState().at).toBe('conflict')
  expect(db.items()).toEqual(['e0', 'e1'])
})
