import { expect, test } from 'vitest'
import { squeeze } from './planner'
import { diagnose, generateQuestion, pickPretest } from './questions'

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


test('pretest uses only the upcoming unit and fits before instruction', () => {
  const pretest = pickPretest(templates, 3, 42)
  expect(pretest.questions.map(q => q.template).sort()).toEqual([...templates].sort())
  const { plan } = squeeze([pretest], { type: 'block', from: 0, to: 1 })
  expect(plan[0]).toMatchObject({ day: 2, questions: pretest.questions })
  const single = pickPretest(['z'], 3, 42)
  expect(new Set(single.questions.map(q => q.prompt)).size).toBe(3)
  expect(single.questions.every(q => q.template === 'z')).toBe(true)
  expect(() => pickPretest([], 3, 42)).toThrow(RangeError)
})
