import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { dot, tone } from './data'

const css = readFileSync('src/index.css', 'utf8')
const [light, dark] = [...css.matchAll(/--bg: #[^}]*/g)].map(([block]) => Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6}|var\(--\w+\))/g)].map((m) => [m[1], m[2]])))
for (const c of [light, dark]) for (const k in c) if (c[k][0] !== '#') c[k] = c[c[k].slice(6, -1)]
const bright = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: string, b: string) => { const [x, y] = [bright(a), bright(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

const washes = ['stats', 'chem', 'lit', 'span', 'calc', 'econ', 'accent', 'ok', 'why', 'miss']
test.each([['light', light], ['dark', dark]])('%s colors can be read', (_, c) => {
  const text: [string, string][] = [
    ...['ink', 'muted', 'accent', 'miss', 'why', 'ok'].flatMap((t) => ['bg', 'surface', 'surface-2'].map((b): [string, string] => [t, b])),
    ...washes.map((t): [string, string] => [t, `${t}-wash`]), ['on-accent', 'accent'], ['muted', 'accent-wash'], ['muted', 'miss-wash'],
  ]
  const shapes: [string, string][] = [['edge', 'bg'], ['edge', 'surface'], ...washes.slice(0, 6).map((t): [string, string] => ['why', `${t}-wash`]),
    ...washes.slice(0, 6).flatMap((t) => ['bg', 'surface', `${t}-wash`].map((b): [string, string] => [`${t}-dot`, b]))]
  const faint = [...text.map((p) => [...p, 4.5] as const), ...shapes.map((p) => [...p, 3] as const)].filter(([a, b, least]) => !(contrast(c[a], c[b]) >= least)).map(([a, b]) => `${a} on ${b} ${contrast(c[a], c[b]).toFixed(2)}`)
  expect(faint).toEqual([])
})

test('dark mode is charcoal, not black', () => { expect(bright(dark.bg)).toBeGreaterThan(0.008) })

// Courses a student adds are c1 to c12, and there is no --c1. An outline that built the name from the id lost its color.
test('course colors come from the shared classes, and each one exists', () => {
  const used = [...Object.values(tone), ...Object.values(dot)].flatMap((x) => x.split(' ')).map((x) => x.replace(/^(bg|text|border)-/, ''))
  expect(used.filter((name) => !light[name] || !dark[name])).toEqual([])
  for (const file of ['Planner', 'Dashboard', 'PlannerPopover']) expect(readFileSync(`src/${file}.tsx`, 'utf8')).not.toContain('var(--${')
})
