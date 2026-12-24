import * as fc from 'fast-check'
import { expect, test, vi } from 'vitest'
import { isoOf } from './data'
import { PLAN_INPUT } from './planPrompt'
import { brief, readPlan, takeLabels, upTo, type PlanItem } from './plans'

// The week the plan is read in can be moved, so a plan can be read in any month of any year. It starts as the demo week.
const clock = vi.hoisted(() => ({ monday: Date.parse('2027-01-11') }))
vi.mock('./data', async (load) => ({
  ...await load<typeof import('./data')>(),
  isoOf: (day: number) => new Date(clock.monday + day * 86400000).toISOString().slice(0, 10),
  dayOf: (date: string) => Math.round((Date.parse(date + 'T00:00:00Z') - clock.monday) / 86400000),
}))

// A made-up term is the truth. It is printed the ways teachers write plans, read back with a model that never errs and with one that says nothing, and compared.
const SEED = Number(process.env.SEED ?? 1), RUNS = Number(process.env.RUNS ?? 60)
const LAYOUTS = ['lines', 'list', 'table', 'tsv', 'csv', 'blocks', 'lesson'] as const
const FORMATS = ['Jan 12', '12 January', 'Tue 1/12', '1/12/27', '12/1/27', '12-Jan', '2027-01-12', '1-12-2027', '12.1.27'] as const
const WORDS = ['Brimlet', 'Quorven', 'Sallow', 'Dunwick', 'Marrow', 'Pellin', 'Torvan', 'Ockle']

const one = fc.record({
  gap: fc.integer({ min: 1, max: 3 }), off: fc.integer({ min: 0, max: 5 }).map((n) => n === 0), word: fc.constantFrom(...WORDS),
  hw: fc.integer({ min: 0, max: 2 }), due: fc.integer({ min: 0, max: 3 }), quiz: fc.boolean(), unit: fc.boolean(), project: fc.integer({ min: 0, max: 8 }), split: fc.boolean(),
})
const plans = fc.record({
  classes: fc.array(one, { minLength: 8, maxLength: 40 }), layout: fc.constantFrom(...LAYOUTS), format: fc.constantFrom(...FORMATS),
  today: fc.integer({ min: -7, max: 70 }), blocks: fc.integer({ min: 2, max: 3 }), mine: fc.integer({ min: 0, max: 2 }),
  header: fc.boolean(), named: fc.boolean(), comma: fc.boolean(), long: fc.boolean(), joined: fc.boolean(),
})
type Made = typeof plans extends fc.Arbitrary<infer T> ? T : never

/** The k-th weekday counted from Monday, January 4, 2027. */
const weekdayNo = (k: number) => -7 + Math.floor(k / 5) * 7 + (k % 5)
function write(day: number, format: Made['format']) {
  const d = new Date(isoOf(day) + 'T00:00:00Z'), m = d.getUTCMonth(), n = d.getUTCDate(), name = d.toLocaleString('en', { month: 'long', timeZone: 'UTC' })
  return { 'Jan 12': `${name.slice(0, 3)} ${n}`, '12 January': `${n} ${name}`, 'Tue 1/12': `${d.toLocaleString('en', { weekday: 'short', timeZone: 'UTC' })} ${m + 1}/${n}`, '1/12/27': `${m + 1}/${n}/27`, '12/1/27': `${n}/${m + 1}/27`, '12-Jan': `${n}-${name.slice(0, 3)}`, '2027-01-12': isoOf(day), '1-12-2027': `${m + 1}-${n}-2027`, '12.1.27': `${n}.${m + 1}.27` }[format]
}

type Want = { words: string; token: string; kind: PlanItem['kind']; on: number; day: number; named: boolean; check: boolean }
function print(p: Made) {
  const columns = p.layout === 'blocks' ? p.blocks : 1, mine = p.mine % columns, letters = ['A', 'C', 'E']
  let k = p.classes[0].gap - 1
  const at = p.classes.map((c, i) => { if (i) k += c.gap; return k })
  const dates = Array.from({ length: columns }, (_, b) => at.map((n) => weekdayNo(n + b)))
  const days = dates[mine]
  let holidays = 0
  const off = p.classes.map((c, i) => i > 0 && c.off && (++holidays > 0))
  /** The n-th class with school after class i. */
  const after = (i: number, n: number): number | null => { for (let j = i + 1; j < off.length; j++) if (!off[j] && !--n) return j; return null }
  const want: Want[] = [], list = p.layout === 'list', sheet = p.layout === 'tsv' || p.layout === 'csv' || p.layout === 'blocks' || p.layout === 'lesson'
  const headed = sheet && (p.header || p.layout === 'blocks' || p.layout === 'lesson')
  const rows = p.classes.map((c, i) => {
    const topic = [off[i] ? 'No School' : `${c.word} ${WORDS[i % 8]} part ${i + 1}`], home: string[] = []
    let dueCell = ''
    if (p.long && !off[i]) topic.push(`Bring the ${c.word.toLowerCase()} binder ${i + 1} ${'and keep every page of notes in order '.repeat(5)}`)
    if (off[i]) return { topic, home, dueCell }
    const add = (token: string, words: string, kind: Want['kind'], day: number, named: boolean, check = false) => want.push({ words, token, kind, on: days[i], day, named, check })
    for (let h = 0; h < (c.hw === 2 && (list || sheet) && p.layout !== 'lesson' ? 2 : Math.min(c.hw, 1)); h++) {
      const token = `zq${i}h${h}`, j = c.due ? after(i, c.due) : null, next = after(i, 1)
      const written = j !== null && p.layout !== 'lesson' ? ` due ${write(dates[0][j], p.format)}` : ''
      // Without a column or "Homework:" to say so, nothing calls the line homework.
      const label = p.layout === 'lines' || (p.layout === 'table' && p.named) || (sheet && !headed && p.named)
      home.push(`${label ? 'Homework: ' : ''}read ${token} ${c.word} pages${written}`)
      if (j !== null && p.layout === 'lesson') dueCell = `Lesson ${j + 1}`
      const due = written ? dates[0][j!] : dueCell ? days[j!] : next === null ? days[i] : days[next]
      add(token, `read ${token} ${c.word} pages`, 'homework', due, (label || headed) && !list, !written && !dueCell && (next === null || days[next] - days[i] > 28))
    }
    // Two pieces of work on one line, each dated by itself. A silent model gets one item for such a line, so only the model's reading is checked.
    if (p.joined && home.length === 2) { home.splice(0, 2, home.join('; ')); for (const w of want.slice(-2)) w.named = false }
    if (c.quiz) {
      // In a plan for several blocks, a line can be written once for each block.
      if (columns > 1 && c.split) for (let b = 0; b < columns; b++) topic.push(`${letters[b]} Block: Quiz: ${c.word} zq${i}t${b}`)
      else topic.push(`${c.unit ? 'Unit test' : 'Quiz'}: ${c.word} zq${i}t`)
      const token = columns > 1 && c.split ? `zq${i}t${mine}` : `zq${i}t`
      add(token, `Quiz ${c.word} ${token}`, 'test', days[i], true)
    }
    const j = c.project && c.project < 4 ? after(i, c.project) : null
    // shortcut: a written date is one column's, so plans for several blocks carry none.
    if (j !== null && columns === 1) { topic.push(`Project: ${c.word} zq${i}p due ${write(days[j], p.format)}`); add(`zq${i}p`, `Project ${c.word} zq${i}p`, 'project', days[j], false) }
    return { topic, home, dueCell }
  })
  if (columns > 1) for (const w of want) if (w.kind === 'homework') { const c = p.classes[Number(/\d+/.exec(w.token)![0])]; if (c.due) { const i = days.indexOf(w.on), j = after(i, c.due); if (j !== null) w.day = dates[0][j] } }

  const date = (i: number, b = 0) => write(dates[b][i], p.format)
  let text: string
  if (p.layout === 'lines') text = rows.map((r, i) => [date(i), ...r.topic, ...r.home].join('\n')).join('\n')
  else if (list) text = rows.map((r, i) => [date(i), ...r.topic, ...(r.home.length ? ['Homework:', ...r.home.map((h) => `- ${h}`)] : [])].join('\n')).join('\n')
  else if (p.layout === 'table') text = 'DATE\n\tCLASS\n\tHOMEWORK\n' + rows.map((r, i) => `\t${date(i)}\n\t${r.topic.join('\n')}\n\t${r.home.join('\n')}\n`).join('')
  else {
    const csv = p.layout === 'csv' || (p.layout !== 'tsv' && p.comma), lesson = p.layout === 'lesson'
    const head = [...(lesson ? ['Lesson'] : []), ...(columns > 1 ? letters.slice(0, columns).map((l) => `${l} Block`) : ['Date']), 'Topic', 'Homework', ...(lesson ? ['Homework Due'] : [])]
    const body = rows.map((r, i) => [...(lesson ? [String(i + 1)] : []), ...dates.map((_, b) => date(i, b)), r.topic.join('\n'), r.home.join('\n'), ...(lesson ? [r.dueCell] : [])])
    const cell = (c: string) => ((csv ? /[",\n]/ : /["\n\t]/).test(c) ? `"${c.replaceAll('"', '""')}"` : c)
    text = [...(headed ? [head] : []), ...body].map((r) => r.map(cell).join(csv ? ',' : '\t')).join('\n')
  }
  return { text, days, want, column: columns > 1 ? `${letters[mine]} Block` : '', block: columns > 1 ? letters[mine] : '' }
}

/** What is wrong with the reading of one made plan; nothing when all is well. */
function wrong(p: Made): string[] {
  const { text, days, want, column, block } = print(p), bad: string[] = [], started = performance.now()
  const plan = readPlan(text, column, block)
  if (!plan) return ['not read as a plan']
  const part = brief(plan, p.today, PLAN_INPUT)
  const answer = part.lines.flatMap((l, n) => want.filter((w) => l.text.includes(w.token)).map((w) => `${w.kind === 'test' ? 'T' : w.kind === 'project' ? 'P' : 'H'}|${n + 1}|${w.words}`)).join('\n')
  const said = takeLabels(answer, part), silent = takeLabels('NONE', part), ms = performance.now() - started
  if (ms > 200) bad.push(`took ${Math.round(ms)} ms`)
  // 1) Every class from the last one on, up to where it says it stopped.
  const last = days.filter((d) => d < p.today).at(-1) ?? p.today, from = days.some((d) => d >= p.today) ? last : Math.max(last, p.today - 7)
  const all = days.filter((d) => d >= from), got = part.days.map((d) => d.day)
  if (String(got) !== String(all.slice(0, got.length)) || (!part.cut && got.length !== all.length)) bad.push(`classes ${got.map(isoOf)} of ${all.map(isoOf)}, cut ${part.cut}`)
  const read = want.filter((w) => got.includes(w.on))
  const show = (x?: PlanItem) => x && `${x.kind} ${isoOf(x.day)}${x.check ? ' check' : ''} "${x.quote}"`
  // 2) Found once, on the right day, and nothing made up.
  for (const w of read) {
    const hit = said.filter((x) => x.title.includes(w.token))
    if (hit.length !== 1 || hit[0].kind !== w.kind || hit[0].day !== w.day || !!hit[0].check !== w.check) bad.push(`${w.token}: want ${w.kind} ${isoOf(w.day)}${w.check ? ' check' : ''}, got ${hit.map(show).join('; ') || 'nothing'}`)
  }
  for (const x of said) if (!read.some((w) => x.quote.includes(w.token))) bad.push(`made up: ${show(x)}`)
  // 3) With a silent model, homework that the plan calls homework and every test are still shown, to check.
  for (const w of read) if (w.kind === 'test' || (w.kind === 'homework' && w.named)) {
    const hit = silent.filter((x) => x.quote.includes(w.token))
    if (hit.length !== 1 || hit[0].day !== w.day || !hit[0].check) bad.push(`${w.token} with NONE: want ${w.kind} ${isoOf(w.day)}, got ${hit.map(show).join('; ') || 'nothing'}`)
  }
  return bad
}

/** A plan that writes the day first shows it only with a number over 12. */
const readable = (p: Made) => p.format !== '12/1/27' || print(p).days.some((d) => Number(isoOf(d).slice(8)) > 12)

test.each(LAYOUTS)('random terms written as "%s" lose nothing and misdate nothing', (layout) => {
  return fc.assert(fc.property(plans.filter((p) => readable({ ...p, layout })), (made) => {
    const p = { ...made, layout }, bad = wrong(p)
    if (bad.length) expect(bad.slice(0, 4), print(p).text).toEqual([])
  }), { seed: SEED, numRuns: RUNS })
}, 600_000)

// An answer that stops halfway: what belongs to the days before the last row is what the whole answer gives.
test('an answer that stops halfway gives the same items for the days it finished', () => {
  return fc.assert(fc.property(plans.filter(readable), fc.double({ min: 0, max: 1, noNaN: true }), (p, share) => {
    const { text, want, column, block } = print(p), part = brief(readPlan(text, column, block)!, p.today, PLAN_INPUT)
    const rows = part.lines.flatMap((l, n) => want.filter((w) => l.text.includes(w.token)).map((w) => ({ n, row: `${w.kind === 'test' ? 'T' : w.kind === 'project' ? 'P' : 'H'}|${n + 1}|${w.words}` })))
    const answer = rows.map((r) => r.row).join('\n'), half = answer.slice(0, Math.floor(answer.length * share)), done = upTo(part, half)
    const whole = rows.filter((r) => `${half}\n`.includes(`${r.row.split('|').slice(0, 2).join('|')}|`)).at(-1), stop = whole ? part.lines[whole.n].at!.day : -Infinity
    const early = want.filter((w) => w.on < stop && part.days.some((d) => d.day === w.on))
    const of = (items: PlanItem[]) => early.map((w) => items.filter((x) => x.quote.includes(w.token)).map((x) => `${w.token} ${x.kind} ${x.day} ${x.check ?? ''}`))
    expect(of(takeLabels(half, done)), `${text}\n--- cut after ---\n${half}`).toEqual(of(takeLabels(answer, part)))
    expect(done.days.map((d) => d.day)).toEqual(part.days.map((d) => d.day).filter((d) => d < stop))
  }), { seed: SEED, numRuns: RUNS * 2 })
}, 600_000)

// A school year: any length up to most of a year, any month, read before it, during it and after it.
const lesson = fc.record({ gap: fc.integer({ min: 1, max: 4 }), holiday: fc.integer({ min: 0, max: 60 }).map((n) => (n > 28 || n < 7 ? 0 : n)), hw: fc.boolean(), quiz: fc.boolean(), year: fc.integer({ min: 0, max: 9 }) })
const years = fc.record({
  lessons: fc.array(lesson, { minLength: 6, maxLength: 60 }), start: fc.integer({ min: 0, max: 700 }), read: fc.double({ min: 0, max: 1, noNaN: true }),
  style: fc.constantFrom('Jan 12', '12 January', 'Tue 1/12'), written: fc.constantFrom('none', 'all', 'few'), wrong: fc.option(fc.record({ at: fc.nat(), by: fc.constantFrom(-1, 1) })),
  sheet: fc.boolean(), newestFirst: fc.boolean(), thisWeek: fc.option(fc.nat()),
})
type Year = typeof years extends fc.Arbitrary<infer T> ? T : never
const iso = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10)
const dow = (n: number) => (n + 3) % 7 // 0 is Monday
const epoch = (date: string) => Date.parse(date) / 86400000

function school(p: Year) {
  const real: number[] = []
  let day = epoch('2026-01-05') + p.start
  for (const l of p.lessons) {
    for (let n = l.gap; n > 0; ) if (dow(++day) < 5) n--
    // shortcut: no February 29, which a school year before or after does not have.
    for (day += l.holiday; dow(day) > 4 || iso(day).endsWith('02-29'); ) day++
    if (real.length && day - real[0] > 320) break
    real.push(day)
  }
  const first = real[0], last = real.at(-1)!, today = Math.round(first - 70 + p.read * (last - first + 140))
  const monday = today - dow(today), year = Number(iso(monday).slice(0, 4))
  const wrongAt = p.wrong && p.written !== 'none' ? p.wrong.at % real.length : -1
  const counted: (boolean | undefined)[] = []
  const date = (i: number) => {
    const [y, m, d] = iso(real[i]).split('-').map(Number), name = new Date(real[i] * 86400000).toLocaleString('en', { month: 'long', timeZone: 'UTC' })
    let shown: number | null = p.written === 'all' || (p.written === 'few' && (p.lessons[i].year === 0 || i === wrongAt)) ? y : null
    // shortcut: a year more than one ahead of the clock or two behind it is not read in "1/12/29", so no wrong year goes that far.
    if (shown !== null && i === wrongAt && y + p.wrong!.by <= year + 1 && y + p.wrong!.by >= year - 2) shown += p.wrong!.by
    if (shown !== null) counted[i] = shown === y
    if (p.style === 'Tue 1/12') return `${new Date(real[i] * 86400000).toLocaleString('en', { weekday: 'short', timeZone: 'UTC' })} ${m}/${d}${shown === null ? '' : `/${shown % 100}`}`
    return p.style === 'Jan 12' ? `${name.slice(0, 3)} ${d}${shown === null ? '' : `, ${shown}`}` : `${d} ${name}${shown === null ? '' : ` ${shown}`}`
  }
  const rows = real.map((_, i) => ({ date: date(i), topic: `Brimlet part ${i + 1} q${i}x`, home: [p.lessons[i].hw ? `Homework: read zq${i}h pages` : '', p.lessons[i].quiz ? `Quiz: Marrow zq${i}t` : ''] }))
  const order = p.newestFirst ? [...rows].reverse() : rows
  const block = (r: (typeof rows)[number]) => [r.date, r.topic, ...r.home.filter(Boolean)].join('\n')
  const at = p.thisWeek === null ? 0 : p.thisWeek % rows.length
  const text = p.sheet ? ['Date\tTopic\tHomework\tCheck', ...order.map((r) => [r.date.includes(',') ? `"${r.date}"` : r.date, r.topic, ...r.home].join('\t'))].join('\n')
    : [...(p.thisWeek === null ? [] : ['THIS WEEK', ...rows.slice(at, at + 3).map(block), 'ALL CLASSES']), ...order.map(block)].join('\n')
  // The reader counts every written year, so one that "this week" repeats counts twice. When wrong ones are as many as right ones, nothing can be known.
  const votes = [...counted, ...(!p.sheet && p.thisWeek !== null ? counted.slice(at, at + 3) : [])], rights = votes.filter((v) => v === true).length, wrongs = votes.filter((v) => v === false).length
  // With no year to go by, the school year whose middle is within half a year of this week is meant.
  const far = Math.abs((first + last) / 2 - monday), known = rights > wrongs ? true : rights || wrongs ? null : far < 180 ? true : far > 186 ? false : null
  return { text, real, today, monday, known }
}

test('school years read before, during and after keep every class on its day', () => {
  return fc.assert(fc.property(years, (p) => {
    const { text, real, today, monday, known } = school(p)
    if (known === null) return
    clock.monday = monday * 86400000
    try {
      const plan = readPlan(text)!, got = plan.days.map((d) => d.day + monday), shift = got[0] - real[0]
      const why = `read on ${iso(today)}\n${text}`
      // Nothing to go by: the whole plan is one school year off, never part of it.
      if (!known) { expect(Math.abs(Math.abs(shift) - 365), why).toBeLessThan(2); return }
      expect(got.map(iso), why).toEqual(real.map(iso))
      const now = today - monday, part = brief(plan, now, PLAN_INPUT), before = real.filter((d) => d < today).at(-1) ?? today
      const from = real.some((d) => d >= today) ? before : Math.max(before, today - 7), all = real.filter((d) => d >= from), sent = part.days.map((d) => d.day + monday)
      expect(sent, why).toEqual(all.slice(0, sent.length))
      if (!part.cut) expect(sent, why).toEqual(all)
      const answer = part.lines.flatMap((l, n) => { const m = /zq\d+([ht])/.exec(l.text); return m ? [`${m[1] === 't' ? 'T' : 'H'}|${n + 1}|${m[1] === 't' ? 'Quiz Marrow' : 'read'} ${m[0]}`] : [] }).join('\n')
      const items = takeLabels(answer, part).map((x) => `${/zq\d+[ht]/.exec(x.quote)?.[0]} ${iso(x.day + monday)}${x.check ? ' check' : ''}`)
      const want = sent.flatMap((d) => {
        const i = real.indexOf(d), next = real[i + 1], l = p.lessons[i]
        return [...(l.hw ? [`zq${i}h ${iso(next ?? d)}${next === undefined || next - d > 28 ? ' check' : ''}`] : []), ...(l.quiz ? [`zq${i}t ${iso(d)}`] : [])]
      })
      expect(items.sort(), why).toEqual(want.sort())
    } finally { clock.monday = Date.parse('2027-01-11') }
  }), { seed: SEED, numRuns: RUNS * 3 })
}, 600_000)

// Two blocks in one plan. A token ends in the block it is for, or in S for what both share.
const meeting = fc.record({ form: fc.constantFrom('each', 'stacked', 'D only', 'F only'), fFirst: fc.boolean(), hw: fc.boolean(), quiz: fc.boolean(), exam: fc.boolean() })
const blocks = fc.record({ meetings: fc.array(meeting, { minLength: 4, maxLength: 20 }), layout: fc.constantFrom('F Block Tue Jan 12', 'Jan 12 (F Block)', 'columns'), mine: fc.constantFrom('D', 'F') })
type Two = typeof blocks extends fc.Arbitrary<infer T> ? T : never

function two(p: Two) {
  const day = (i: number, b: string) => weekdayNo(5 + i * 2 + (b === 'F' ? 1 : 0))
  const head = (i: number, b: string) => (p.layout === 'Jan 12 (F Block)' ? `${write(day(i, b), 'Jan 12')} (${b} Block)` : `${b} Block ${write(day(i, b), 'Tue 1/12')}`)
  const want: { token: string; day: number }[] = [], never: string[] = [], own: number[] = []
  const work = (i: number, m: Two['meetings'][number], tag: string) => [`Brimlet part z${i}${tag}p`, ...(m.hw ? [`Homework: read z${i}${tag}h pages`] : []), ...(m.quiz ? [`Quiz: Marrow z${i}${tag}q`] : [])]
  const chunks = p.meetings.map((m, i) => {
    const has = m.form === 'D only' ? ['D'] : m.form === 'F only' ? ['F'] : ['D', 'F'], stacked = m.form === 'stacked' && p.layout !== 'columns'
    const exams = m.exam ? ['D', 'F'].map((b) => `${b} Block exam: room z${i}${b}e`) : []
    for (const b of has) {
      const tag = stacked ? 'S' : b, mine = b === p.mine, tokens = work(i, m, tag).map((l) => /z\d+[DFS][phq]/.exec(l)![0])
      if (mine) { own.push(day(i, b)); want.push(...tokens.map((token) => ({ token, day: day(i, b) }))); if (m.exam) want.push({ token: `z${i}${b}e`, day: day(i, b) }) }
      else if (!stacked) never.push(...tokens)
    }
    if (m.exam) never.push(`z${i}${p.mine === 'D' ? 'F' : 'D'}e`)
    const order = m.fFirst ? [...has].reverse() : has
    if (p.layout === 'columns') return [write(day(i, 'D'), 'Jan 12'), ...['D', 'F'].map((b) => (has.includes(b) ? [...work(i, m, b), ...(m.exam ? [exams[b === 'D' ? 0 : 1]] : [])].join('\n') : ''))].map((c) => (c.includes('\n') ? `"${c}"` : c)).join('\t')
    if (stacked) return [...order.map((b) => head(i, b)), ...work(i, m, 'S'), ...exams].join('\n')
    return order.map((b) => [head(i, b), ...work(i, m, b), ...exams].join('\n')).join('\n')
  })
  // A sheet with one column of dates has one date for both blocks.
  if (p.layout === 'columns') {
    own.splice(0, own.length, ...p.meetings.map((_, i) => day(i, 'D')))
    for (const w of want) w.day = day(Number(/\d+/.exec(w.token)![0]), 'D')
  }
  return { text: [...(p.layout === 'columns' ? ['Date\tD Block\tF Block'] : []), ...chunks].join('\n'), want, never, own }
}

test('nothing of another block reaches the student, and nothing of theirs is lost', () => {
  return fc.assert(fc.property(blocks, (p) => {
    const { text, want, never, own } = two(p)
    // A block is told apart only when the plan names both and the student's own.
    if (p.layout !== 'columns' && !['D', 'F'].every((b) => p.meetings.some((m) => m.form !== `${b === 'D' ? 'F' : 'D'} only`))) return
    if (p.layout === 'columns' && p.meetings.filter((m) => m.form !== `${p.mine === 'D' ? 'F' : 'D'} only`).length * 2 <= p.meetings.length) return
    const plan = readPlan(text, '', p.mine), why = `block ${p.mine}\n${text}`
    expect(plan, why).not.toBeNull()
    const part = brief(plan!, -100, 100_000)
    expect(never.filter((t) => part.text.includes(t)), why).toEqual([])
    expect(want.filter((w) => !part.lines.some((l) => l.text.includes(w.token) && l.at?.day === w.day)).map((w) => `${w.token} on ${isoOf(w.day)}`), why).toEqual([])
    if (p.layout !== 'columns') expect(plan!.days.map((d) => isoOf(d.day)), why).toEqual(own.sort((a, b) => a - b).map(isoOf))
  }), { seed: SEED, numRuns: RUNS * 2 })
}, 600_000)
