import type { Asked } from './topics'

/** One question before its choices are mixed: the answer, how to get it, and three wrong answers with the mistake behind each. */
type Drill = { ask: string; answer: string; how: string; wrong: [string, string][] }
type Draw = <T>(from: readonly T[]) => T

const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** Exact short numbers as they are, the rest to three significant digits, so 2.299 shows as 2.30. Under 0.001 it is 2.44 × 10⁻⁴. */
function show(x: number) {
  const r = Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : Number(x.toPrecision(3))
  if (r && Math.abs(r) < 0.001) {
    const [m, e] = Math.abs(r).toExponential(2).split('e-')
    return `${r < 0 ? '−' : ''}${m} × 10⁻${[...e].map((n) => UP[+n]).join('')}`
  }
  const zeros = Math.abs(x - r) < 1e-9 ? 0 : Math.max(0, 2 - Math.floor(Math.log10(Math.abs(r))))
  return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('en-US', { minimumFractionDigits: zeros, maximumFractionDigits: 8 })
}
function usd(x: number) {
  const whole = Math.abs(x - Math.round(x)) < 1e-9
  return (x < 0 && !(whole && Math.round(x) === 0) ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })
}
const range = (from: number, to: number, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_n, i) => Number((from + i * step).toFixed(6)))
const pct = (x: number) => `${show(x)}%`
const signed = (x: number) => (x > 0 ? '+' : '') + show(x)
const billion = (x: number) => `$${x.toLocaleString('en-US', { maximumFractionDigits: 1 })} billion`
/** The number in a choice, such as −1.5 in "t = −1.5". */
const value = (text: string) => {
  const [m, power] = text.split(' × 10⁻')
  return Number(m.replace(/[^\d.−]/g, '').replace('−', '-')) * 10 ** -(power ? UP.indexOf(power[0]) : 0)
}

function perHour(d: Draw, [a, b]: readonly [string, string]): Drill {
  const x = d(range(2, 12)), y = d(range(2, 24))
  return { ask: `In one hour a worker can make ${x} ${a} or ${y} ${b}. What is the opportunity cost of one of the ${a}?`, answer: `${show(y / x)} ${b}`, how: `${y} ${b} ÷ ${x} ${a} = ${show(y / x)} ${b} given up for each one`,
    wrong: [[`${show(x / y)} ${b}`, 'You divided the wrong way round.'], [`${y} ${b}`, 'That is the cost of a whole hour, not of one.'], [`${show(x * y)} ${b}`, 'You multiplied instead of dividing.']] }
}

const drills: Record<string, (d: Draw) => Drill> = {
  'Chemistry 1.1': (d) => {
    const [name, M] = d([['water, H₂O', 18.02], ['carbon dioxide, CO₂', 44.01], ['sodium chloride, NaCl', 58.44], ['calcium carbonate, CaCO₃', 100.09]] as const), m = d(range(10, 95, 5)), n = m / M
    return { ask: `How many moles are in ${m} g of ${name}? The molar mass is ${M} g/mol.`, answer: `${show(n)} mol`, how: `n = mass ÷ molar mass = ${m} ÷ ${M} = ${show(n)} mol`,
      wrong: [[`${show(m * M)} mol`, 'You multiplied by the molar mass instead of dividing.'], [`${show(M / m)} mol`, 'You divided the molar mass by the mass.'], [`${show(n * 6.022)} mol`, 'You multiplied by 6.022, from Avogadro’s number. That counts particles, not moles.']] }
  },
  'Chemistry 3.4': (d) => {
    const n = d(range(0.5, 3, 0.25)), C = d(range(15, 60, 5)), V = d(range(5, 30, 5)), P = (n * 0.08206 * (C + 273)) / V
    return { ask: `${n} mol of an ideal gas fills ${V} L at ${C} °C. What is its pressure? Use R = 0.08206 L·atm/(mol·K).`, answer: `${show(P)} atm`, how: `P = nRT ÷ V = ${n} × 0.08206 × ${C + 273} K ÷ ${V} = ${show(P)} atm`,
      wrong: [[`${show((n * 0.08206 * C) / V)} atm`, 'You left the temperature in °C. The gas law needs kelvin.'], [`${show(P * V * V)} atm`, 'You multiplied by the volume instead of dividing.'], [`${show(P / (n * n))} atm`, 'You divided by the moles instead of multiplying.']] }
  },
  'Chemistry 3.13': (d) => {
    const e = d(range(100, 900, 50)), A = d(range(0.2, 0.9, 0.05)), c = A / e
    return { ask: `A solution in a 1.00 cm cell has an absorbance of ${A}. Its molar absorptivity is ${e} L/(mol·cm). What is its concentration?`, answer: `${show(c)} M`, how: `A = εbc, so c = A ÷ (εb) = ${A} ÷ ${e} = ${show(c)} M`,
      wrong: [[`${show(e / A)} M`, 'You divided the wrong way round.'], [`${show(A * e)} M`, 'You multiplied by ε instead of dividing.'], [`${show(10 ** -A / e)} M`, 'You used the light that passed through, not the absorbance.']] }
  },
  'Chemistry 4.5': (d) => {
    const x = d(range(1.5, 12, 0.75))
    return { ask: `N₂ + 3H₂ → 2NH₃. How many moles of NH₃ form from ${x} mol of H₂ when there is plenty of N₂?`, answer: `${show((x * 2) / 3)} mol`, how: `${x} mol H₂ × (2 mol NH₃ ÷ 3 mol H₂) = ${show((x * 2) / 3)} mol`,
      wrong: [[`${show((x * 3) / 2)} mol`, 'You turned the mole ratio upside down.'], [`${show(x)} mol`, 'You ignored the coefficients.'], [`${show(x * 2)} mol`, 'You used the 2 but forgot to divide by 3.']] }
  },
  'Chemistry 4.6': (d) => {
    const Va = d(range(10, 50, 5)), Vb = d(range(12, 48, 4)), Mb = d(range(0.1, 0.5, 0.05)), Ma = (Mb * Vb) / Va
    return { ask: `It takes ${Vb} mL of ${Mb} M NaOH to neutralize ${Va} mL of HCl. What is the concentration of the HCl?`, answer: `${show(Ma)} M`, how: `Moles match 1 to 1, so M = ${Mb} × ${Vb} ÷ ${Va} = ${show(Ma)} M`,
      wrong: [[`${show((Mb * Va) / Vb)} M`, 'You swapped the two volumes.'], [`${show(Mb)} M`, 'The concentrations match only when the volumes do.'], [`${show((Mb * Vb) / (Va + Vb))} M`, 'You divided by the total volume. The question asks about the HCl before mixing.']] }
  },
  'Chemistry 5.3': (d) => {
    const k = d(range(0.012, 0.09, 0.003)), t = 0.693 / k
    return { ask: `A first-order reaction has k = ${k} s⁻¹. What is its half-life?`, answer: `${show(t)} s`, how: `t½ = 0.693 ÷ k = 0.693 ÷ ${k} = ${show(t)} s`,
      wrong: [[`${show(1 / k)} s`, 'You left out ln 2, which is 0.693.'], [`${show(0.5 / k)} s`, 'You used one half in place of ln 2.'], [`${show(0.693 * k)} s`, 'You multiplied by k instead of dividing.']] }
  },
  'Chemistry 6.4': (d) => {
    const m = d(range(50, 250, 10)), a = d(range(18, 26)), b = a + d(range(5, 30)), q = (x: number) => `${show((m * 4.18 * x) / 1000)} kJ`
    return { ask: `${m} g of water warms from ${a} °C to ${b} °C. How much heat did it take in? c = 4.18 J/(g·°C).`, answer: q(b - a), how: `q = mcΔT = ${m} × 4.18 × ${b - a} = ${show(m * 4.18 * (b - a))} J = ${q(b - a)}`,
      wrong: [[q(b), 'You used the final temperature. ΔT is final minus starting.'], [q(a + b), 'You added the temperatures instead of subtracting.'], [`${show((m * (b - a)) / 1000)} kJ`, 'You left out the specific heat.']] }
  },
  'Chemistry 6.7': (d) => {
    const x = d(range(400, 1600, 20)), y = d(range(410, 1610, 20))
    return { ask: `In a reaction, breaking bonds takes ${x} kJ and forming new bonds releases ${y} kJ. What is ΔH?`, answer: `${signed(x - y)} kJ`, how: `ΔH = bonds broken − bonds formed = ${x} − ${y} = ${signed(x - y)} kJ`,
      wrong: [[`${signed(y - x)} kJ`, 'You subtracted the wrong way round. It is broken minus formed.'], [`${signed(x + y)} kJ`, 'You added them. Forming bonds releases energy.'], [`${signed(-x - y)} kJ`, 'Breaking bonds takes energy in, so it counts as positive.']] }
  },
  'Chemistry 6.9': (d) => {
    const x = d(range(-400, 400, 15)), y = d(range(-395, 395, 15))
    return { ask: `A → B has ΔH = ${signed(x)} kJ. C → B has ΔH = ${signed(y)} kJ. What is ΔH for A → C?`, answer: `${signed(x - y)} kJ`, how: `Reverse the second reaction, so its sign flips, then add: ${show(x)} + ${y > 0 ? `(${show(-y)})` : show(-y)} = ${signed(x - y)} kJ`,
      wrong: [[`${signed(x + y)} kJ`, 'You added without reversing the second reaction.'], [`${signed(y - x)} kJ`, 'You reversed the first reaction. That gives C → A.'], [`${signed(-x - y)} kJ`, 'You reversed both reactions.']] }
  },
  'Chemistry 7.4': (d) => {
    const p = d(range(0.1, 0.9, 0.05)), r = d(range(0.12, 0.96, 0.06))
    return { ask: `N₂O₄ ⇌ 2NO₂. At equilibrium [NO₂] = ${p} M and [N₂O₄] = ${r} M. What is Kc?`, answer: show((p * p) / r), how: `Kc = [NO₂]² ÷ [N₂O₄] = ${p}² ÷ ${r} = ${show((p * p) / r)}`,
      wrong: [[show(p / r), 'You forgot to square [NO₂]. Its coefficient is 2.'], [show(r / (p * p)), 'You put the reactant on top. Products go on top.'], [show((2 * p) / r), 'You multiplied by 2. The coefficient is a power.']] }
  },
  'Chemistry 8.2': (d) => {
    const a = d(range(1.5, 9.5, 0.5)), c = Number((a * 10 ** -d([2, 3, 4])).toPrecision(2)), pH = -Math.log10(c), two = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2)
    return { ask: `What is the pH of ${c.toPrecision(2)} M HCl at 25 °C?`, answer: two(pH), how: `HCl is a strong acid, so [H⁺] = ${c.toPrecision(2)} M. pH = −log(${c.toPrecision(2)}) = ${two(pH)}`,
      wrong: [[two(14 - pH), 'That is the pOH.'], [two(-pH), 'You left out the minus sign.'], [two(-Math.log(c)), 'You used ln instead of log base 10.']] }
  },
  'Chemistry 8.9': (d) => {
    const [name, pKa] = d([['acetic acid', 4.76], ['formic acid', 3.75], ['ammonium', 9.25]] as const), A = d(range(0.1, 0.6, 0.05)), H = d(range(0.1, 0.6, 0.05)), at = (x: number) => (pKa + x).toFixed(2)
    return { ask: `A buffer has ${H} M ${name} (pKa ${pKa}) and ${A} M of its conjugate base. What is its pH?`, answer: at(Math.log10(A / H)), how: `pH = pKa + log([base] ÷ [acid]) = ${pKa} + log(${A} ÷ ${H}) = ${at(Math.log10(A / H))}`,
      wrong: [[at(Math.log10(H / A)), 'You put the acid on top. The base goes on top.'], [at(0), 'pH equals pKa only when acid and base are equal.'], [at(Math.log(A / H)), 'You used ln instead of log base 10.']] }
  },
  'Chemistry 9.3': (d) => {
    const H = d(range(-200, 200, 10)), S = d([...range(-250, -50, 10), ...range(50, 250, 10)]), T = 298, G = H - (T * S) / 1000
    return { ask: `At 298 K a reaction has ΔH = ${signed(H)} kJ and ΔS = ${signed(S)} J/K. What is ΔG?`, answer: `${signed(G)} kJ`, how: `ΔG = ΔH − TΔS = ${show(H)} − 298 × (${show(S / 1000)} kJ/K) = ${signed(G)} kJ`,
      wrong: [[`${signed(H + (T * S) / 1000)} kJ`, 'You added TΔS instead of subtracting it.'], [`${signed(H - T * S)} kJ`, 'ΔS is in joules. Change it to kilojoules first.'], [`${signed(H - S / 1000)} kJ`, 'You left out the temperature. Multiply ΔS by 298 first.']] }
  },
  'Chemistry 9.9': (d) => {
    const n = d([1, 2, 3]), E = d(range(0.34, 1.98, 0.04)), G = (-n * 96485 * E) / 1000
    return { ask: `A cell has E° = ${E} V and moves ${n} mol of electrons. What is ΔG°? F = 96,485 C/mol.`, answer: `${signed(G)} kJ`, how: `ΔG° = −nFE° = −${n} × 96,485 × ${E} = ${show(G * 1000)} J = ${signed(G)} kJ`,
      wrong: [[`${signed(-G)} kJ`, 'You left out the minus sign. A positive E° means a negative ΔG°.'], [`${signed(G * 1000)} kJ`, 'That number is in joules.'], [`${signed(G / (E * E))} kJ`, 'You divided by the voltage instead of multiplying.']] }
  },
  'Chemistry 9.11': (d) => {
    const I = d(range(1.5, 6, 0.5)), min = d(range(20, 90, 10)), g = (e: number, s: number) => `${show((I * min * s * 63.55 * e) / 96485)} g`
    return { ask: `A current of ${I} A runs through Cu²⁺ solution for ${min} minutes. There is plenty of Cu²⁺. What mass of copper forms? Cu is 63.55 g/mol and F = 96,485 C/mol.`, answer: g(0.5, 60), how: `Charge = ${I} × ${min * 60} s. Divide by F for moles of electrons, by 2 for moles of Cu, then × 63.55 = ${g(0.5, 60)}`,
      wrong: [[g(1, 60), 'Each Cu²⁺ needs two electrons.'], [g(0.5, 1), 'You left the time in minutes. An amp is one coulomb each second.'], [g(2, 60), 'You multiplied by 2 electrons instead of dividing.']] }
  },

  'Statistics 1.7': (d) => {
    const a = d(range(10, 40)), i = d(range(6, 24, 2)), b = a + i
    return { ask: `A data set has Q1 = ${a} and Q3 = ${b}. Above what value is a point an outlier by the 1.5 × IQR rule?`, answer: show(b + 1.5 * i), how: `IQR = ${b} − ${a} = ${i}. Upper fence = Q3 + 1.5 × IQR = ${b} + ${show(1.5 * i)} = ${show(b + 1.5 * i)}`,
      wrong: [[show(b + i), 'You added one IQR, not one and a half.'], [show(a + 1.5 * i), 'You started from Q1. The upper fence starts from Q3.'], [show(1.5 * b), 'You multiplied Q3 by 1.5. It is the IQR that gets multiplied.']] }
  },
  'Statistics 2.6': (d) => {
    // These ranges keep P(A or B) at 1 or less.
    const both = d(range(0.1, 0.3, 0.01)), a = d(range(0.35, 0.5, 0.05)), b = d(range(0.4, 0.6, 0.05))
    return { ask: `P(A) = ${a}, P(B) = ${b} and P(A and B) = ${both}. What is P(A given B)?`, answer: show(both / b), how: `P(A | B) = P(A and B) ÷ P(B) = ${both} ÷ ${b} = ${show(both / b)}`,
      wrong: [[show(both / a), 'You divided by P(A). That gives P(B given A).'], [show(both * b), 'You multiplied by P(B) instead of dividing.'], [show(a * b), 'That is P(A and B) if they were independent.']] }
  },
  'Statistics 2.7': (d) => {
    const a = d(range(0.1, 0.45, 0.05)), b = d(range(0.15, 0.5, 0.05))
    return { ask: `A and B are independent, with P(A) = ${a} and P(B) = ${b}. What is P(A or B)?`, answer: show(a + b - a * b), how: `P(A or B) = P(A) + P(B) − P(A)P(B) = ${a} + ${b} − ${show(a * b)} = ${show(a + b - a * b)}`,
      wrong: [[show(a + b), 'You counted the overlap twice.'], [show(a * b), 'That is P(A and B).'], [show(a + b - 2 * a * b), 'That leaves out the times when both happen.']] }
  },
  'Statistics 2.9': (d) => {
    const p = d(range(0.1, 0.6, 0.05)), w = d(range(5, 40, 5)), l = d(range(2, 12)), lose = l * (1 - p)
    return { ask: `A game pays $${w} with probability ${p}. Otherwise you lose $${l}. What is the expected value of one play?`, answer: usd(w * p - lose), how: `E(X) = ${w} × ${p} + (−${l}) × ${show(1 - p)} = ${usd(w * p - lose)}`,
      wrong: [[usd(w * p), 'You left out the times you lose.'], [usd(w * p + lose), 'A loss counts as negative.'], [usd(w * p - l), 'You lose only some of the time, so the loss needs its own probability.']] }
  },
  'Statistics 2.10': (d) => {
    const n = d(range(10, 80, 5)), p = d(range(0.1, 0.9, 0.05)), v = n * p * (1 - p)
    return { ask: `X is binomial with n = ${n} and p = ${p}. What is its standard deviation?`, answer: show(Math.sqrt(v)), how: `σ = √(np(1 − p)) = √(${n} × ${p} × ${show(1 - p)}) = ${show(Math.sqrt(v))}`,
      wrong: [[show(v), 'That is the variance. Take the square root.'], [show(Math.sqrt(n * p)), 'You left out (1 − p).'], [show(n * p), 'That is the mean.']] }
  },
  'Statistics 2.11': (d) => {
    const m = d(range(40, 90)), s = d(range(3, 12)), x = m + d([-1, 1]) * d(range(2, 3 * s))
    return { ask: `A normal distribution has mean ${m} and standard deviation ${s}. What is the z-score of ${x}?`, answer: show((x - m) / s), how: `z = (x − μ) ÷ σ = (${x} − ${m}) ÷ ${s} = ${show((x - m) / s)}`,
      wrong: [[show((m - x) / s), 'You subtracted the wrong way round.'], [show((x - m) / (s * s)), 'You divided by the variance.'], [show(x - m), 'You stopped before dividing by σ.']] }
  },
  'Statistics 3.2': (d) => {
    const p = d(range(0.1, 0.9, 0.05)), n = d(range(50, 400, 25)), v = p * (1 - p)
    return { ask: `The true proportion is ${p}. What is the standard deviation of p̂ in random samples of ${n}?`, answer: show(Math.sqrt(v / n)), how: `σ = √(p(1 − p) ÷ n) = √(${show(v)} ÷ ${n}) = ${show(Math.sqrt(v / n))}`,
      wrong: [[show(v / n), 'You forgot the square root.'], [show(Math.sqrt(v) / n), 'You divided by n outside the square root.'], [show(Math.sqrt(v)), 'You left out the sample size.']] }
  },
  'Statistics 3.3': (d) => {
    const p = d(range(0.2, 0.8, 0.05)), n = d(range(100, 900, 20)), se = Math.sqrt((p * (1 - p)) / n)
    return { ask: `In a random sample of ${n}, p̂ = ${p}. What is the margin of error of a 95% confidence interval? Use z* = 1.96.`, answer: show(1.96 * se), how: `z* × √(p̂(1 − p̂) ÷ n) = 1.96 × √(${p} × ${show(1 - p)} ÷ ${n}) = ${show(1.96 * se)}`,
      wrong: [[show(se), 'That is the standard error. Multiply it by z*.'], [show(2 * 1.96 * se), 'That is the width of the whole interval.'], [show(1.96 * Math.sqrt(p * (1 - p))), 'You left out the sample size.']] }
  },
  'Statistics 3.7': (d) => {
    const p0 = d(range(0.3, 0.7, 0.1)), p = Number((p0 + d([-1, 1]) * d(range(0.02, 0.08, 0.01))).toFixed(2)), n = d(range(100, 400, 100)), se = Math.sqrt((p0 * (1 - p0)) / n)
    return { ask: `H₀: p = ${p0}. A random sample of ${n} gives p̂ = ${p}. What is the test statistic?`, answer: `z = ${show((p - p0) / se)}`, how: `z = (p̂ − p₀) ÷ √(p₀(1 − p₀) ÷ n) = (${p} − ${p0}) ÷ ${show(se)} = ${show((p - p0) / se)}`,
      wrong: [[`z = ${show((p0 - p) / se)}`, 'You subtracted the wrong way round.'], [`z = ${show((p - p0) / Math.sqrt(p0 * (1 - p0)))}`, 'You left out the sample size.'], [`z = ${show(p / se)}`, 'You did not subtract p₀.']] }
  },
  'Statistics 4.1': (d) => {
    const s = d(range(4, 30)), n = d(range(10, 90, 5))
    return { ask: `A population has σ = ${s}. What is the standard deviation of x̄ in random samples of ${n}?`, answer: show(s / Math.sqrt(n)), how: `σ ÷ √n = ${s} ÷ √${n} = ${show(s / Math.sqrt(n))}`,
      wrong: [[show(s / n), 'You divided by n. Divide by its square root.'], [show(s), 'Averages vary less than single values.'], [show((s * s) / n), 'That is the variance of x̄.']] }
  },
  'Statistics 4.2': (d) => {
    const [n, t] = d([[10, 2.262], [16, 2.131], [20, 2.093], [25, 2.064], [30, 2.045]] as const), s = d(range(3, 24)), se = s / Math.sqrt(n)
    return { ask: `A random sample of ${n} from a normally distributed population has s = ${s}. What is the margin of error of a 95% confidence interval for the mean? Use t* = ${t}.`, answer: show(t * se), how: `t* × s ÷ √n = ${t} × ${s} ÷ √${n} = ${show(t * se)}`,
      wrong: [[show(se), 'That is the standard error. Multiply it by t*.'], [show((t * s) / n), 'You divided by n. Divide by its square root.'], [show(t * s), 'You left out the sample size.']] }
  },
  'Statistics 4.5': (d) => {
    const m = d(range(40, 90)), x = m + d([-1, 1]) * d(range(1, 6)), s = d(range(4, 15)), n = d(range(12, 60, 4)), t = (x - m) / (s / Math.sqrt(n))
    return { ask: `H₀: μ = ${m}. A random sample of ${n} from a normally distributed population has x̄ = ${x} and s = ${s}. What is the test statistic?`, answer: `t = ${show(t)}`, how: `t = (x̄ − μ₀) ÷ (s ÷ √n) = (${x} − ${m}) ÷ ${show(s / Math.sqrt(n))} = ${show(t)}`,
      wrong: [[`t = ${show(-t)}`, 'You subtracted the wrong way round.'], [`t = ${show((x - m) / s)}`, 'You divided by s. Divide by s ÷ √n.'], [`t = ${show(((x - m) * n) / s)}`, 'You used n. The standard error needs its square root.']] }
  },
  'Statistics 5.4': (d) => {
    const a = d(range(5, 30)), b = d(range(1.5, 6, 0.5)), x = d(range(2, 12)), fit = a + b * x, y = fit + d([-1, 1]) * d(range(1.5, 7, 0.5))
    return { ask: `A regression line is ŷ = ${a} + ${b}x. One point is (${x}, ${y}). What is its residual?`, answer: show(y - fit), how: `ŷ = ${a} + ${b} × ${x} = ${fit}. Residual = y − ŷ = ${y} − ${fit} = ${show(y - fit)}`,
      wrong: [[show(fit - y), 'You subtracted the wrong way round. It is actual minus predicted.'], [String(fit), 'That is the predicted value.'], [String(y - b * x), 'You left out the intercept.']] }
  },

  'Microeconomics 1.4': (d) => perHour(d, d([['loaves', 'shirts'], ['chairs', 'baskets'], ['pizzas', 'cakes']] as const)),
  'Microeconomics 2.3': (d) => {
    const p = d(range(4, 25)), q = d(range(3, 40))
    return { ask: `The price rises by ${p}% and the quantity demanded falls by ${q}%. What is the price elasticity of demand, as a positive number?`, answer: show(q / p), how: `%ΔQ ÷ %ΔP = ${q} ÷ ${p} = ${show(q / p)}, so demand is ${q > p ? 'elastic' : q < p ? 'inelastic' : 'unit elastic'}`,
      wrong: [[show(p / q), 'You divided the wrong way round. Quantity goes on top.'], [show(q * p), 'You multiplied instead of dividing.'], [show(Math.abs(q - p)), 'You subtracted. Elasticity is a ratio.']] }
  },
  'Microeconomics 2.6': (d) => {
    const P = d(range(3, 15)), b = d(range(2, 8)), e = d(range(2, 6)), c = d(range(5, 30)), a = c + (b + e) * P
    return { ask: `Demand is Qd = ${a} − ${b}P. Supply is Qs = ${c} + ${e}P. What is the equilibrium price?`, answer: usd(P), how: `${a} − ${b}P = ${c} + ${e}P, so ${a - c} = ${b + e}P and P = ${usd(P)}`,
      wrong: [[usd(a - b * P), 'That is the equilibrium quantity.'], [usd((a + c) / (b + e)), 'You added the constants. Subtract them.'], [usd((a - c) / b), 'You left out the slope of supply.']] }
  },
  'Microeconomics 3.2': (d) => {
    const q = d(range(10, 60, 5)), dq = d(range(2, 10)), T = d(range(200, 900, 20)), dT = d(range(30, 240, 6))
    return { ask: `Output rises from ${q} to ${q + dq} units and total cost rises from $${T} to $${T + dT}. What is the marginal cost of each extra unit?`, answer: usd(dT / dq), how: `MC = change in total cost ÷ change in output = ${dT} ÷ ${dq} = ${usd(dT / dq)}`,
      wrong: [[usd((T + dT) / (q + dq)), 'That is the average total cost.'], [usd(dT), 'That is the cost of all the extra units together.'], [usd(dq / dT), 'You divided the wrong way round.']] }
  },
  'Microeconomics 3.4': (d) => {
    const R = d(range(120, 300, 5)), x = d(range(50, 110, 5)), i = d(range(15, 80, 5)), k = (v: number) => usd(v * 1000)
    return { ask: `A firm has total revenue of ${k(R)} this year. It pays ${k(x)} in explicit costs and has ${k(i)} in implicit costs. What is its economic profit?`, answer: k(R - x - i), how: `Revenue − explicit − implicit costs = ${k(R)} − ${k(x)} − ${k(i)} = ${k(R - x - i)}`,
      wrong: [[k(R - x), 'That is the accounting profit. Take away the implicit costs too.'], [k(R - i), 'You left out the explicit costs.'], [k(R - x + i), 'Implicit costs are costs. Subtract them.']] }
  },
  'Microeconomics 3.5': (d) => {
    const P = d(range(12, 40)), c = P + d(range(-10, 10)), q = d(range(20, 200, 10))
    return { ask: `At its profit-maximizing output of ${q} units, a firm has price $${P} and average total cost $${c}. What is its profit?`, answer: usd((P - c) * q), how: `(P − ATC) × Q = (${P} − ${c}) × ${q} = ${usd((P - c) * q)}`,
      wrong: [[usd(P * q), 'That is the total revenue.'], [usd(P - c), 'That is the profit on one unit.'], [usd(c * q), 'That is the total cost.']] }
  },
  'Microeconomics 5.3': (d) => {
    const u = d(range(4, 20)), p = d(range(3, 12)), w = d(range(15, 80, 5))
    return { ask: `One more worker adds ${u} units a day. Each sells for $${p}, and the daily wage is $${w}. The firm sells in a perfectly competitive market. What is the worker’s marginal revenue product?`, answer: usd(u * p), how: `MRP = marginal product × price = ${u} × ${p} = ${usd(u * p)}`,
      wrong: [[usd(u * p - w), 'You took off the wage. MRP is what the worker adds to revenue.'], [usd(w), 'That is the marginal cost of hiring.'], [usd(u * w), 'You used the wage in place of the price.']] }
  },

  'Macroeconomics 1.3': (d) => perHour(d, d([['bikes', 'phones'], ['tables', 'lamps'], ['coats', 'hats']] as const)),
  'Macroeconomics 2.3': (d) => {
    const e = d(range(80, 180, 5)), u = d(range(4, 20)), o = d(range(30, 90, 5))
    return { ask: `A country has ${e} million people with jobs, ${u} million looking for work and ${o} million not looking. What is the unemployment rate?`, answer: pct((u / (u + e)) * 100), how: `Unemployed ÷ labor force = ${u} ÷ (${e} + ${u}) = ${pct((u / (u + e)) * 100)}`,
      wrong: [[pct((u / e) * 100), 'The labor force includes the unemployed too.'], [pct((u / (u + e + o)) * 100), 'People not looking for work are not in the labor force.'], [pct(((u + o) / (u + e + o)) * 100), 'People not looking for work do not count as unemployed.']] }
  },
  'Macroeconomics 2.4': (d) => {
    const a = d(range(110, 260, 5)), b = a + d(range(3, 30))
    return { ask: `The CPI goes from ${a} to ${b} in a year. What is the inflation rate?`, answer: pct(((b - a) / a) * 100), how: `(${b} − ${a}) ÷ ${a} × 100 = ${pct(((b - a) / a) * 100)}`,
      wrong: [[pct(b - a), 'That is the change in points, not in percent.'], [pct(((b - a) / b) * 100), 'You divided by the new CPI. Divide by the old one.'], [pct(b - 100), 'That is the price rise since the base year.']] }
  },
  'Macroeconomics 2.6': (d) => {
    const N = d(range(400, 2000, 20)), f = d(range(105, 160, 5))
    return { ask: `Nominal GDP is ${billion(N)} and the GDP deflator is ${f}. What is real GDP?`, answer: billion((N / f) * 100), how: `Real GDP = nominal ÷ deflator × 100 = ${show(N)} ÷ ${f} × 100 = ${billion((N / f) * 100)}`,
      wrong: [[billion((N * f) / 100), 'You multiplied by the deflator instead of dividing.'], [billion(N - (f - 100)), 'You subtracted the price change. It is a percentage, not dollars.'], [billion((N * (200 - f)) / 100), 'You took that percent off nominal GDP. Divide by the deflator.']] }
  },
  'Macroeconomics 3.2': (d) => {
    const m = d([0.5, 0.6, 0.75, 0.8, 0.9]), G = d(range(10, 120, 10)), times = show(1 / (1 - m))
    return { ask: `The marginal propensity to consume is ${m}. The government spends ${billion(G)} more. By how much can real GDP rise at most?`, answer: billion(G / (1 - m)), how: `Multiplier = 1 ÷ (1 − MPC) = ${times}. ${times} × ${billion(G)} = ${billion(G / (1 - m))}`,
      wrong: [[billion((G * m) / (1 - m)), 'You used the tax multiplier. Spending starts with the full amount.'], [billion(G / m), 'You divided by the MPC. Divide by 1 − MPC.'], [billion(G), 'You left out the multiplier.']] }
  },
  'Macroeconomics 4.2': (d) => {
    const n = d(range(3, 14, 0.5)), i = d(range(1, 12, 0.5))
    return { ask: `A loan has a nominal interest rate of ${n}%, and inflation is ${i}%. What is the real interest rate?`, answer: pct(n - i), how: `Real = nominal − inflation = ${n}% − ${i}% = ${pct(n - i)}`,
      wrong: [[pct(n + i), 'You added inflation. Subtract it.'], [pct(i - n), 'You subtracted the wrong way round.'], [pct(n), 'That is the nominal rate.']] }
  },
  'Macroeconomics 4.4': (d) => {
    const D = d(range(1000, 9000, 500)), r = d([5, 10, 20, 25]), x = r / 100
    return { ask: `Someone deposits ${usd(D)} in cash. The reserve requirement is ${r}% and banks lend all they can. How much can the whole banking system add in new loans at most?`, answer: usd((D * (1 - x)) / x), how: `Excess reserves = ${usd(D * (1 - x))}. Times the money multiplier, 1 ÷ ${x} = ${show(1 / x)}: ${usd((D * (1 - x)) / x)}`,
      wrong: [[usd(D / x), 'You used the whole deposit. The bank must keep its required reserves.'], [usd(D * (1 - x)), 'That is what the first bank can lend.'], [usd(D * x), 'That is the required reserves.']] }
  },
  'Macroeconomics 5.3': (d) => {
    const V = d(range(2, 8)), Y = d(range(200, 900, 50)), M = d(range(150, 900, 50)), P = (M * V) / Y
    return { ask: `The money supply is $${M} billion, velocity is ${V} and real output is ${Y} billion units. By MV = PY, what is the price level?`, answer: show(P), how: `P = MV ÷ Y = ${M} × ${V} ÷ ${Y} = ${show(P)}`,
      wrong: [[show(M / (V * Y)), 'You divided by the velocity. It belongs with the money supply.'], [show(Y / (M * V)), 'You turned the fraction upside down.'], [show(M / Y), 'You left out the velocity.']] }
  },
  'Macroeconomics 6.2': (d) => {
    const r = d(range(0.5, 0.95, 0.05)), x = d(range(20, 300, 10))
    return { ask: `$1 buys €${r.toFixed(2)}. How many dollars does a €${x} jacket cost?`, answer: usd(x / r), how: `€${x} ÷ €${r.toFixed(2)} for each dollar = ${usd(x / r)}`,
      wrong: [[usd(x * r), 'You multiplied by the rate. That turns dollars into euros.'], [usd(x), 'You did not change the currency.'], [usd(x * (2 - r)), 'You added the difference as a percent. Divide by the rate.']] }
  },
}

export const drillTopics = Object.keys(drills)

/** Four questions with new numbers. Each has four different choices, and code works out every one. */
export function drill(key: string, random = Math.random): Asked[] {
  const draw: Draw = (from) => from[Math.floor(random() * from.length)]
  const out = new Map<string, Asked>()
  while (out.size < 4) {
    const { ask, answer, how, wrong } = drills[key](draw)
    // A wrong choice within 3% of the answer could be a rounding difference, so those numbers are drawn again.
    const near = wrong.some(([text]) => Math.abs(value(text) - value(answer)) < Math.abs(value(answer)) * 0.03)
    if (near || out.has(ask) || new Set([answer, ...wrong.map(([text]) => text)]).size < 4) continue
    const rest = [{ text: answer, mistake: '' }, ...wrong.map(([text, mistake]) => ({ text, mistake }))]
    const choices = (['A', 'B', 'C', 'D'] as const).map((k) => ({ k, ...rest.splice(Math.floor(random() * rest.length), 1)[0] }))
    out.set(ask, { prompt: ask, quote: how, correct: choices.find((c) => !c.mistake)!.k, choices, by: 'code' })
  }
  return [...out.values()]
}
