import { expect, test } from 'vitest'
import { diagnose, generateQuestion } from './questions'

const templates = ['se', 'z', 'binomial'] as const

test('seeded questions have one answer and three diagnosable mistakes', () => {
  for (const template of templates) for (let i = 0; i < 200; i++) {
    const seed = i * 2654435761
    const q = generateQuestion(template, seed)
    expect(q).toEqual(generateQuestion(template, seed))
    expect(q.choices).toHaveLength(4)
    expect(new Set(q.choices.map(c => Math.round(c.value * 100))).size).toBe(4)
    expect(q.choices.filter(c => c.correct)).toHaveLength(1)
    for (const c of q.choices) {
      const result = diagnose(q, c)
      if (c.correct) expect(result.distance).toBe(0)
      else {
        expect(c.misconceptionId).toBeTruthy()
        expect(c.rule).toBeTruthy()
        expect(result).toMatchObject({ misconceptionId: c.misconceptionId, rule: c.rule })
        expect(result.distance).toBeGreaterThanOrEqual(0.01)
      }
    }
  }
})
