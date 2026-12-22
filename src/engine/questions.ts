import type { GeneratedQuestion, Inputs } from './view'
import type { Choice, Pretest, Diagnosis, Question, Template } from './types'

const round = (x: number) => Math.round(x * 100) / 100

export function generateQuestion(template: Template, seed: number, fixed?: Inputs): GeneratedQuestion {
  function draw(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed / 2 ** 32 * count)
  }
  const choices: Choice[] = []
  let inputs: Inputs
  let prompt: string
  let mean: number | undefined
  function correct(value: number) {
    choices.push({ value: round(value), mean, correct: true, misconceptionId: null, rule: null })
  }
  function mistake(id: string, rule: string, raw: number) {
    const value = round(raw)
    if (choices.length < 4 && choices.every(c => c.value !== value))
      choices.push({ value, mean, correct: false, misconceptionId: template + '.' + id, rule })
  }

  if (template === 'se') {
    inputs = fixed ?? { n: 9 + draw(17), s: 4 + draw(12) }
    if (!('s' in inputs) || !Number.isInteger(inputs.n) || inputs.n < 2 || !(inputs.s > 0))
      throw new RangeError('Expected a sample size above one and positive s')
    const { n, s } = inputs
    prompt = `A random sample of ${n} has s = ${s}. What is the estimated standard error of the mean?`
    correct(s / Math.sqrt(n))
    mistake('undivided', 'Forgot to divide', s)
    mistake('n', 'Divided by n', s / n)
    mistake('n-minus-one', 'Used √(n − 1)', s / Math.sqrt(n - 1))
    mistake('variance', 'Used the variance of the mean', s ** 2 / n)
  } else if (template === 'z') {
    if (fixed) inputs = fixed
    else {
      const mu = 40 + draw(41), sigma = 2 + draw(9)
      inputs = { mu, sigma, x: mu + (draw(2) ? 1 : -1) * (1 + draw(15)) }
    }
    if (!('x' in inputs) || !(inputs.sigma > 0)) throw new RangeError('Expected x, μ and positive σ')
    const { x, mu, sigma } = inputs
    prompt = `What is the z-score for x = ${x} when μ = ${mu} and σ = ${sigma}?`
    correct((x - mu) / sigma)
    mistake('sign', 'Flipped the sign', -(x - mu) / sigma)
    mistake('variance', 'Divided by variance', (x - mu) / sigma ** 2)
    mistake('reversed', 'Subtracted x from μ', (mu - x) / sigma)
    mistake('center', 'Forgot to subtract μ', x / sigma)
  } else {
    // np ≥ 6 and p ≥ 0.6 keep all three SD mistakes distinct.
    inputs = fixed ?? { n: 10 + draw(41), p: (6 + draw(3)) / 10 }
    if (!('p' in inputs) || !Number.isInteger(inputs.n) || inputs.n < 1 || !(inputs.p > 0 && inputs.p < 1))
      throw new RangeError('Expected positive trials and probability between zero and one')
    const { n, p } = inputs
    mean = round(n * p)
    prompt = `For a binomial variable with n = ${n} and p = ${p}, what are the mean and standard deviation, in that order?`
    correct(Math.sqrt(n * p * (1 - p)))
    mistake('complement', 'Used √(np)', Math.sqrt(n * p))
    mistake('variance', 'Forgot the square root', n * p * (1 - p))
    mistake('squared-p', 'Used np²', n * p * p)
  }
  if (choices.length !== 4 || choices.some(c => !Number.isFinite(c.value)))
    throw new RangeError('Inputs must produce four distinct finite choices')
  for (let i = choices.length - 1; i > 0; i--) {
    const j = draw(i + 1)
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return { template, prompt, choices, inputs }
}

export function diagnose(question: Question, pickedChoice: Choice): Diagnosis {
  const picked = question.choices.find(c => c.value === pickedChoice.value && c.mean === pickedChoice.mean)
  if (!picked) throw new RangeError('Unknown choice')
  const answer = question.choices.find(c => c.correct)!
  return { misconceptionId: picked.misconceptionId, rule: picked.rule,
    distance: round(Math.abs(picked.value - answer.value)) }
}

export function pickPretest(templates: readonly Template[], beforeDay: number, seed: number): Omit<Pretest, 'questions'> & { questions: GeneratedQuestion[] } {
  if (!templates.length) throw new RangeError('Provide the next unit’s templates')
  const questions: GeneratedQuestion[] = []
  const pool = [...new Set(templates)]
  for (let i = 0; i < 3; i++) {
    if (!pool.length) pool.push(...new Set(templates))
    const [template] = pool.splice((seed >>> 0) % pool.length, 1)
    questions.push(generateQuestion(template, seed))
    seed = (seed + 0x9e3779b9) >>> 0
  }
  return { id: 'pretest-' + beforeDay, course: 'stats', title: 'Next unit pretest',
    day: -1, start: -1, dur: 15, beforeDay, questions }
}
