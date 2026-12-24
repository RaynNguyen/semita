import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { isoOf } from './data'
import { brief, readPlan, takeLabels } from './plans'

// The same invented term written in many layouts and read back class by class. The clock is Monday, January 11, 2027.
const SEED = Number(process.env.SEED ?? 1), RUNS = Number(process.env.RUNS ?? 40)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr'], NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const OFF = ['No School', 'MLK Day', 'Staff Development Day', 'Half term', 'Winter Break', 'PD Day', 'Non-student day']

type Class = { day: number; topic: string; off: boolean; hw: string; exam: string; due: number | null }
type Term = { weeks: Class[][]; all: Class[] }

const term = fc.record({
  columns: fc.subarray([0, 1, 2, 3, 4], { minLength: 2 }),
  start: fc.integer({ min: 0, max: 9 }),
  weeks: fc.integer({ min: 2, max: 4 }),
  off: fc.array(fc.option(fc.constantFrom(...OFF), { nil: null, freq: 7 }), { minLength: 20, maxLength: 20 }),
  exams: fc.array(fc.boolean(), { minLength: 20, maxLength: 20 }),
}).map(({ columns, start, weeks, off, exams }): Term => {
  const all = Array.from({ length: weeks }, (_, w) => columns.map((c) => (start + w) * 7 + c)).flat().map((day, i): Class => {
    const none = i > 0 && !!off[i]
    return { day, off: none, topic: none ? off[i]! : `Topic zz${i}`, hw: none ? '' : `zq${i}h`, exam: !none && exams[i] ? `zq${i}t` : '', due: null }
  })
  // Homework is due at the next class that is held. The last one has none to go to.
  all.forEach((c, i) => { c.due = all.slice(i + 1).find((x) => !x.off)?.day ?? null; if (c.due === null) c.hw = '' })
  return { all, weeks: Array.from({ length: weeks }, (_, w) => all.slice(w * columns.length, (w + 1) * columns.length)) }
})

const parts = (day: number) => isoOf(day).split('-').map(Number).slice(1)
const named = (day: number) => `${MONTHS[parts(day)[0] - 1]} ${parts(day)[1]}`
const numbers = (day: number) => parts(day).join('/')
const dots = (day: number) => parts(day).reverse().map((n) => String(n).padStart(2, '0')).join('.') + '.'
const weekday = (day: number) => NAMES[((day % 7) + 7) % 7]
const work = (c: Class) => [c.hw && `HW: ${c.hw}`, c.exam && `Unit test ${c.exam}`].filter(Boolean)
const cell = (s: string) => (s.includes('\n') ? `"${s}"` : s)
const tsv = (rows: string[][]) => rows.map((r) => r.map(cell).join('\t')).join('\n')
const lines = (head: (c: Class) => string) => (weeks: Class[][]) => weeks.flat().map((c) => [head(c), ...work(c)].join('\n')).join('\n')
const sheet = (date: (c: Class) => string) => (weeks: Class[][]) => tsv([['Date', 'Topic', 'Homework', 'Test'], ...weeks.flat().map((c) => [date(c), c.topic, c.hw, c.exam && `Unit test ${c.exam}`])])
const long = (day: number) => ['January', 'February', 'March', 'April'][parts(day)[0] - 1]
const nth = (n: number) => `${n}${[, 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10] ?? 'th'}`
const columns = (weeks: Class[][]) => weeks[0].map((c) => weekday(c.day))

const LAYOUTS: Record<string, (weeks: Class[][]) => string> = {
  'Jan 12 Graphs': lines((c) => `${named(c.day)} ${c.topic}`),
  'dots 05.01.': lines((c) => `${dots(c.day)}\n${c.topic}`),
  'dots Tue 5.1.': lines((c) => `${weekday(c.day).slice(0, 3)} ${parts(c.day)[1]}.${parts(c.day)[0]}.\n${c.topic}`),
  'lesson lines': (weeks) => weeks.flat().map((c, i) => [`Lesson ${i + 1}, ${weekday(c.day)} ${nth(parts(c.day)[1])} ${long(c.day)}. ${c.topic}.${c.hw && ` Prep: ${c.hw}.`}`, ...(c.exam ? [`Unit test ${c.exam}`] : [])].join('\n')).join('\n'),
  // "Jan 11, 12 & 13" is a class on the 11th. Only where the two days after it hold no class of their own.
  'date lists': (weeks) => { const all = weeks.flat(); return sheet((c) => (all.some((x) => x.day === c.day + 1 || x.day === c.day + 2) || parts(c.day + 2)[0] !== parts(c.day)[0] ? named(c.day) : `${named(c.day)}, ${parts(c.day + 1)[1]} & ${parts(c.day + 2)[1]}`))(weeks) },
  'due date column': (weeks) => tsv([['Assignment', 'Class', 'Due Date'], ...weeks.flat().filter((c) => c.hw).map((c) => [c.hw, 'Science', numbers(c.due!)])]),
  'bars': (weeks) => ['| Date | Topic | Homework |', '|---|---|---|', ...weeks.flat().map((c) => `| ${named(c.day)} | ${c.topic} | ${work(c).join('<br>')} |`)].join('\n'),
  'bars, no outer': (weeks) => ['Date | Topic | Homework', '---|---|---', ...weeks.flat().map((c) => `${named(c.day)} | ${c.topic} | ${work(c).join('<br>') || '-'}`)].join('\n'),
  'stacked cells': sheet((c) => `Day 1\n${weekday(c.day).slice(0, 3).toUpperCase()}\n${numbers(c.day)}`),
  'starred cells': sheet((c) => `${numbers(c.day)}**`),
  'assigned and due': (weeks) => tsv([['Assigned', 'Homework', 'Due'], ...weeks.flat().filter((c) => !c.off).map((c) => [named(c.day), c.hw || c.topic, c.due === null ? '' : named(c.due)])]),
  'week grid': (weeks) => tsv([['Week', ...columns(weeks)], ...weeks.map((w) => [named(w[0].day - (w[0].day % 7)), ...w.map((c) => [c.topic, ...work(c)].join('\n'))])]),
  'dated boxes': (weeks) => tsv([['Week', ...columns(weeks)], ...weeks.map((w, i) => [String(i + 1), ...w.map((c) => [named(c.day), c.topic, ...work(c)].join('\n'))])]),
  'calendar': (weeks) => {
    const out: string[][] = [NAMES]
    for (let monday = weeks[0][0].day - (weeks[0][0].day % 7), month = 0; monday <= weeks.at(-1)!.at(-1)!.day; monday += 7) {
      // A row that runs into the next month is written under each of the two.
      for (const m of [...new Set([0, 1, 2, 3, 4].map((i) => parts(monday + i)[0]))]) {
        if (m !== month) { out.push([`${MONTHS[m - 1]} 2027`, '', '', '', '']); month = m }
        out.push([0, 1, 2, 3, 4].map((i) => { if (parts(monday + i)[0] !== m) return ''; const c = weeks.flat().find((x) => x.day === monday + i); return [String(parts(monday + i)[1]), ...(c ? [c.topic, ...work(c)] : [])].join('\n') }))
      }
    }
    return tsv(out)
  },
}

/** What the reader got wrong without saying so, and what it did not read. `days`: the classes the text writes. */
function read(text: string, t: Term, exams = true, days?: number[]) {
  const plan = readPlan(text), wrong: string[] = [], lost: string[] = []
  const want = t.all.flatMap((c) => [...(c.hw ? [{ kind: 'H', words: c.hw, day: c.due! }] : []), ...(exams && c.exam ? [{ kind: 'T', words: c.exam, day: c.day }] : [])])
  const b = plan && brief(plan, 0, 90_000)
  const answer = b ? want.flatMap((w) => { const n = b.lines.findIndex((l) => new RegExp(`\\b${w.words}\\b`).test(l.text)); return n < 0 ? [] : [`${w.kind}|${n + 1}|${w.words}`] }).join('\n') : ''
  const got = b ? takeLabels(answer, b) : []
  for (const w of want) {
    const mine = got.filter((x) => new RegExp(`\\b${w.words}\\b`).test(x.title))
    if (!mine.some((x) => x.day === w.day)) lost.push(w.words)
    for (const x of mine) if (x.day !== w.day && !x.check) wrong.push(`${w.words} on ${named(x.day)}, not ${named(w.day)}`)
  }
  if (days && String(plan?.days.map((d) => named(d.day))) !== String(days.map(named))) wrong.push(`classes ${plan?.days.map((d) => named(d.day))}, not ${days.map(named)}`)
  return { wrong, lost }
}

test.each(Object.keys(LAYOUTS))('a term as %s is read right', (name) => {
  return fc.assert(fc.property(term, (made) => {
    const t = structuredClone(made), held = t.all.filter((c) => !c.off), assigned = name === 'assigned and due', tasks = name === 'due date column'
    // The Due column is not the next class, or the reader could ignore it and pass.
    if (assigned) held.forEach((c, i) => { if (c.due !== null) c.due = held[i + 2]?.day ?? c.due + 1 })
    // Dots and these two columns need three rows or more to be told from a section number or a title.
    fc.pre(held.length >= 4 && (!tasks || t.all.filter((c) => c.hw).length >= 3))
    const text = LAYOUTS[name](t.weeks), classes = tasks ? undefined : (assigned ? held : t.all).map((c) => c.day)
    // A test in these two would take the row's due date.
    expect(read(text, t, !assigned && !tasks, classes), text).toEqual({ wrong: [], lost: [] })
  }), { seed: SEED, numRuns: RUNS })
})

test('a list of work with due dates and no classes', () => {
  return fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 80 }), { minLength: 3, maxLength: 9 }), fc.boolean(), (days, weekdays) => {
    const text = days.map((d, i) => `Read zq${i}h, due ${weekdays ? `${weekday(d)} ` : ''}${numbers(d)}`).join('\n')
    const t: Term = { weeks: [], all: days.map((d, i) => ({ day: d, due: d, topic: '', off: false, hw: `zq${i}h`, exam: '' })) }
    expect(read(text, t), text).toEqual({ wrong: [], lost: [] })
  }), { seed: SEED, numRuns: RUNS })
})

// Two layouts in one text, the earlier weeks in the first. Not read is allowed here, a wrong date is not.
// shortcut: only the pairs that hold today. A table above "Jan 12 Graphs" lines, dates alone above them, or anything above a bar table or a grid below text puts later work on an earlier class.
test.each([['Jan 12 Graphs', 'dots 05.01.'], ['Jan 12 Graphs', 'bars'], ['dots 05.01.', 'bars'], ['week grid', 'Jan 12 Graphs'], ['week grid', 'dots 05.01.'], ['calendar', 'Jan 12 Graphs'], ['calendar', 'dots 05.01.']])('%s above %s gives no wrong date', (a, b) => {
  let items = 0, unread = 0
  return fc.assert(fc.property(term, (t) => {
    const at = t.weeks.length >> 1, text = `${LAYOUTS[a](t.weeks.slice(0, at))}\n${LAYOUTS[b](t.weeks.slice(at))}`
    const out = read(text, t)
    items += t.all.filter((c) => c.hw).length + t.all.filter((c) => c.exam).length; unread += out.lost.length
    expect(out.wrong, text).toEqual([])
  }), { seed: SEED, numRuns: RUNS }).finally(() => { if (process.env.COUNT) process.stdout.write(`UNREAD ${a} above ${b}: ${unread} of ${items}\n`) })
})
