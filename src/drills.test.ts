import { expect, test } from 'vitest'
import { drill, drillTopics } from './drills'
import { topicOf } from './topics'

let seed = Number(process.env.SEED ?? 7)
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32 }

/** Each answer worked out again from the numbers in the question's own words, in the order they appear. */
const again: Record<string, (...n: number[]) => number> = {
  'Chemistry 1.1': (g, M) => g / M,
  'Chemistry 3.4': (n, V, C, R) => (n * R * (C + 273)) / V,
  'Chemistry 3.13': (b, A, e) => A / (e * b),
  'Chemistry 4.5': (x) => x / 1.5,
  'Chemistry 4.6': (Vb, Mb, Va) => (Vb * Mb) / Va,
  'Chemistry 5.3': (k) => Math.log(2) / k,
  'Chemistry 6.4': (m, a, b, c) => (m * c * (b - a)) / 1000,
  'Chemistry 6.7': (broken, formed) => broken - formed,
  'Chemistry 6.9': (ab, cb) => ab - cb,
  'Chemistry 7.4': (no2, n2o4) => no2 ** 2 / n2o4,
  'Chemistry 8.2': (c) => -Math.log(c) / Math.LN10,
  'Chemistry 8.9': (acid, pKa, base) => pKa - Math.log10(acid / base),
  'Chemistry 9.3': (T, H, S) => H - T * (S / 1000),
  'Chemistry 9.9': (E, n, F) => -(n * F * E) / 1000,
  'Chemistry 9.11': (I, min, M, F) => ((I * min * 60) / F / 2) * M,
  'Statistics 1.7': (q1, q3) => q3 + 1.5 * (q3 - q1),
  'Statistics 2.6': (_a, b, both) => both / b,
  'Statistics 2.7': (a, b) => 1 - (1 - a) * (1 - b),
  'Statistics 2.9': (win, p, lose) => win * p - lose * (1 - p),
  'Statistics 2.10': (n, p) => Math.sqrt(n * p * (1 - p)),
  'Statistics 2.11': (m, s, x) => (x - m) / s,
  'Statistics 3.2': (p, n) => Math.sqrt(p * (1 - p)) / Math.sqrt(n),
  'Statistics 3.3': (n, p, _level, z) => z * Math.sqrt((p - p * p) / n),
  'Statistics 3.7': (p0, n, p) => ((p - p0) * Math.sqrt(n)) / Math.sqrt(p0 * (1 - p0)),
  'Statistics 4.1': (s, n) => Math.sqrt((s * s) / n),
  'Statistics 4.2': (n, s, _level, t) => t * Math.sqrt((s * s) / n),
  'Statistics 4.5': (m, n, x, s) => ((x - m) * Math.sqrt(n)) / s,
  'Statistics 5.4': (a, b, x, y) => y - a - b * x,
  'Microeconomics 1.4': (x, y) => y / x,
  'Microeconomics 2.3': (p, q) => q / p,
  'Microeconomics 2.6': (a, b, c, e) => (a - c) / (b + e),
  'Microeconomics 3.2': (q0, q1, t0, t1) => (t1 - t0) / (q1 - q0),
  'Microeconomics 3.4': (r, x, i) => r - (x + i),
  'Microeconomics 3.5': (q, p, c) => p * q - c * q,
  'Microeconomics 5.3': (u, p) => u * p,
  'Macroeconomics 1.3': (x, y) => y / x,
  'Macroeconomics 2.3': (e, u) => 100 - (100 * e) / (e + u),
  'Macroeconomics 2.4': (a, b) => 100 * (b / a - 1),
  'Macroeconomics 2.6': (n, d) => n / (d / 100),
  'Macroeconomics 3.2': (m, g) => g / (1 - m),
  'Macroeconomics 4.2': (n, i) => n - i,
  'Macroeconomics 4.4': (d, r) => d / (r / 100) - d,
  'Macroeconomics 5.3': (m, v, y) => (m * v) / y,
  'Macroeconomics 6.2': (_one, r, x) => x / r,
}
/** Numbers as a reader sees them. Digits inside a name or a formula, such as CO₂, 2NO₂ or 3H₂, do not count. */
const plain = (text: string) => text.replace(/([\d.]+) × 10⁻([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_all, m, e) => (Number(m) * 10 ** -[...e].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')).toFixed(12))
const numbers = (text: string) => [...plain(text).replace(/N₂.*?NH₃\. |N₂O₄ ⇌ 2NO₂\. |Q[13] = /g, '').matchAll(/(−?)\$?(\d[\d,]*(?:\.\d+)?)/g)].map((m) => Number(m[2].replaceAll(',', '')) * (m[1] ? -1 : 1))

test.each(drillTopics)('%s: 400 sets of questions have one right answer, checked a second way', (key) => {
  expect(topicOf(key), 'a real topic').toBeDefined()
  for (let i = 0; i < 400; i++) for (const q of drill(key, random)) {
    expect(new Set(q.choices.map((c) => c.text)).size).toBe(4)
    expect(q.choices.filter((c) => !c.mistake).map((c) => c.k)).toEqual([q.correct])
    const value = (text: string) => numbers(text)[0], right = value(q.choices.find((c) => !c.mistake)!.text)
    for (const c of q.choices) if (c.mistake) expect(Math.abs(value(c.text) - right), `${q.prompt}: ${c.text} is too close to ${right}`).toBeGreaterThanOrEqual(Math.abs(right) * 0.03 - 1e-9)
    expect(q.prompt + q.quote + q.choices.map((c) => c.text).join()).not.toMatch(/NaN|Infinity|undefined|e[-+]\d|\d\.\d{9}/)
    // A minus between two numbers in a formula is a subtraction, not a sign.
    const want = again[key](...numbers(q.prompt.replace(/(\d) − /g, '$1 and '))), got = numbers(q.choices.find((c) => c.k === q.correct)!.text)[0]
    expect(Math.abs(got - want), `${q.prompt} → ${got}, not ${want}`).toBeLessThanOrEqual(Math.max(Math.abs(want) * 0.0051, 0.0051))
  }
})
