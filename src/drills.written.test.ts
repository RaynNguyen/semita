import { expect, test } from 'vitest'
import { drill, drillTopics } from './drills'

// drills.test.ts compares values; this is how the numbers are written.
let seed = 7
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32 }
const many = (key: string) => Array.from({ length: 100 }, () => drill(key, random)).flat()

test('a very small number is written as a power of ten, never as a string of zeros', () => {
  const choices = drillTopics.flatMap(many).flatMap((q) => q.choices.map((c) => c.text))
  expect(choices.filter((t) => /0\.000\d/.test(t))).toEqual([])
  expect(choices.some((t) => t.includes(' × 10⁻'))).toBe(true)
}, 30000)

test('concentrations keep two significant digits, and powers of ten two decimals', () => {
  for (const q of many('Chemistry 8.2')) expect(q.prompt).toMatch(/of 0\.0*[1-9]\d M/)
  const mantissas = many('Chemistry 3.13').flatMap((q) => q.choices.flatMap((c) => [...c.text.matchAll(/([\d.]+) × 10⁻/g)].map((m) => m[1])))
  expect(mantissas.length).toBeGreaterThan(0)
  expect(mantissas.filter((m) => !/^\d\.\d\d$/.test(m))).toEqual([])
})
