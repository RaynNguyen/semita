import { expect, test } from 'vitest'
import { generateQuestion } from './questions'
import { toView } from './view'

test('Practice shows four keyed SE choices with the original mistake tags', () => {
  const q = generateQuestion('se', 42, { n: 36, s: 12 })
  expect(q.choices.map(c => [c.value, c.misconceptionId]).sort()).toEqual([
    [12, 'se.undivided'], [2, null], [0.33, 'se.n'], [2.03, 'se.n-minus-one'],
  ].sort())
  const view = toView(q)
  expect(view.choices.map(c => c.k)).toEqual(['A', 'B', 'C', 'D'])
  expect(view.choices.find(c => c.k === view.correct)?.v).toBe(2)
  expect(view.worked).toBe('SE = s ÷ √n = 12 ÷ √36 = 2')
})

test('Practice substitutes the actual z and binomial inputs', () => {
  const z = toView(generateQuestion('z', 42, { x: 74, mu: 60, sigma: 7 }))
  expect(z.worked).toBe('z = (x − μ) ÷ σ = (74 − 60) ÷ 7 = 2')
  const b = toView(generateQuestion('binomial', 42, { n: 20, p: 0.6 }))
  expect(b.worked).toBe('Mean = 20 × 0.6 = 12, SD = √(20 × 0.6 × (1 − 0.6)) ≈ 2.19')
  expect(b.choices.find(c => c.k === b.correct)).toMatchObject({ mean: 12, v: 2.19 })
})

test('impossible fixed choices are rejected', () => {
  expect(() => generateQuestion('z', 1, { x: 20, mu: 20, sigma: 1 })).toThrow(RangeError)
})
