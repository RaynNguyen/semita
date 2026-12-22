import type { Question } from './types'

export type Inputs = { n: number; s: number } | { x: number; mu: number; sigma: number } | { n: number; p: number }
export type GeneratedQuestion = Question & { inputs: Inputs }

const keys = ['A', 'B', 'C', 'D'] as const

export function toView({ prompt, choices, inputs }: GeneratedQuestion) {
  const index = choices.findIndex(c => c.correct)
  const { value, mean } = choices[index]
  const result = (raw: number) => (raw === value ? ' = ' : ' ≈ ') + value
  let worked: string
  if ('s' in inputs) {
    const { s, n } = inputs
    worked = `SE = s ÷ √n = ${s} ÷ √${n}` + result(s / Math.sqrt(n))
  } else if ('x' in inputs) {
    const { x, mu, sigma } = inputs
    worked = `z = (x − μ) ÷ σ = (${x} − ${mu}) ÷ ${sigma}` + result((x - mu) / sigma)
  } else {
    const { n, p } = inputs
    worked = `Mean = ${n} × ${p} = ${mean}, SD = √(${n} × ${p} × (1 − ${p}))` + result(Math.sqrt(n * p * (1 - p)))
  }
  return { prompt, worked, correct: keys[index], choices: choices.map((c, i) => ({
    k: keys[i], v: c.value, mean: c.mean, rule: c.rule ?? '', misconceptionId: c.misconceptionId,
  })) }
}
