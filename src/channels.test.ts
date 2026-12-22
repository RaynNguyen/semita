import { expect, test } from 'vitest'
import { apsOf, channels } from './channels'

test('all 42 AP classes are listed once, with safe links and no repeated channel', () => {
  expect(Object.keys(channels)).toHaveLength(42)
  for (const list of Object.values(channels)) {
    expect(new Set(list.map((c) => c[1])).size).toBe(list.length)
    for (const [name, handle, good] of list) { expect(name && good).toBeTruthy(); expect(handle).toMatch(/^[\w.-]+$/) }
  }
  for (const ap of Object.values(apsOf).flat()) expect(channels[ap].length).toBeGreaterThan(0)
})
