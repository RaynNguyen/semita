import { dayOf, isoOf } from './data'
import { spellWeeks } from './planWeeks'

// A teacher's daily plan: code cuts it into numbered lines, the model only says which lines are work, and code reads the dates from those lines.

export type PlanDay = { day: number; next: number | null; lines: string[] } // day 0 = this Monday; `next` = the class after it
export type Dates = { mid: number; dayFirst: boolean } // the middle of the plan's school year, and whether 9/3 is 9 March
export type Plan = { top: string[]; days: PlanDay[]; dates: Dates; two: boolean; second: boolean; blocks: string[]; names: string[]; order: number[]; unread: number[] } // `unread`: dates in a table that were not taken as a class; `two`: lessons have a date for each of two blocks; `names`: what a sheet's columns are called in its lines; `order`: the class days as the text has them
export type PlanItem = { kind: 'homework' | 'test' | 'project'; title: string; day: number; quote: string; check?: true | 'date' } // `check`: the model did not name it, or its date is a guess

const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?'
const WDAY = '(?:mon|tues?|wed(?:s|nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\b'
const ONE = `(?:(20\\d\\d)-(\\d\\d)-(\\d\\d)|${MON} (\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MON}|(\\d{1,2})/(\\d{1,2}))(?:st|nd|rd|th)?(?:(?:,? |/)(20\\d\\d))?(?!\\d)`
const DATE = `(?:${WDAY}\\.?,? +)?${ONE}(?: ?(?:/|-|–|&|and|to) ?(?:${WDAY}\\.?,? +)?(?:${MON} )?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?: ${MON})?)?`
// "Lesson 3, Jan 12", "Day 1 MON 1/11", "Date: Jan 12", "D Block (Jan 12)"
const LEAD = '(?:(?:(?:lesson|class|session|meeting|lecture|day|period) ?#?\\d{1,3}[A-Z]?|date|#\\d{1,3}|[A-H] (?:block|day)|block [A-H])\\b[ ,:.(–-]*)?'
const HEAD = new RegExp(`^${LEAD}${DATE}(?=$|[ :.,()*–-])`, 'i'), ANY = new RegExp(`(?<![\\d/.-])${DATE}`, 'gi'), WEEKDAY = new RegExp(`\\b${WDAY}`, 'gi')
const BEHIND = new RegExp(`^,? ?\\(?${WDAY}\\.?\\)?`, 'i') // "Jan 13 Wed", "13 Jan (Wed)", but "Jan 16 SAT" is the exam
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const monthOf = (word: string) => months.indexOf(word.toLowerCase().slice(0, 3)) + 1
const weekday = (day: number) => ((day % 7) + 7) % 7

/** The day number of a month and day, in the year that puts it closest to `mid`. */
function near(month: number, date: number, mid: number): number | null {
  const year = Number(isoOf(mid).slice(0, 4))
  const days = [year - 1, year, year + 1].flatMap((y) => {
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`, t = new Date(iso + 'T00:00:00Z')
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(iso) ? [dayOf(iso)] : []
  })
  return days.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? null
}

const NOW: Dates = { mid: 0, dayFirst: false }
/** One or two days from a match of DATE: "Tue 8 Sep", "Dec 8/9", "Nov 30/Dec 1". */
function daysOf([, , m0, d0, mon, d1, d2, mon2, sm, sd, year, monB, dB, monC]: RegExpMatchArray, { mid, dayFirst }: Dates = NOW): number[] {
  const [month, date] = m0 ? [Number(m0), Number(d0)] : mon ? [monthOf(mon), Number(d1)] : mon2 ? [monthOf(mon2), Number(d2)] : Number(sm) > 12 || (dayFirst && !year && Number(sd) < 13) ? [Number(sd), Number(sm)] : [Number(sm), Number(sd)]
  const first = near(month, date, mid)
  if (first === null) return []
  const other = dB ? near(monB ? monthOf(monB) : monC ? monthOf(monC) : month, Number(dB), mid) : null
  return other !== null && other > first && other - first < 8 ? [first, other] : [first]
}

// A date at the start of a line or a cell: a class, and not the exam of last year in a sentence.
const START = '(?<=^|[\\t"]|,(?! ))[ *•●○-]*(?:(?:week|wk)\\b[ \\d:of–-]{0,12}?)?' + LEAD
const HEADS = new RegExp(START + DATE, 'gim'), NUMBERS = new RegExp(`${START}(?:${WDAY}\\.?,? +)?(\\d{1,2})([/.-])(\\d{1,2})(?!\\d)(\\2(?:20)?\\d\\d(?!\\d))?`, 'gim')
/** Whether a plan writes 9 March as 9/3. Its classes are days apart, not months. Without such dates "9 Mar" shows it (but "9-Mar" is how any sheet writes it), and so do numbers over 12. */
function dayFirst(text: string) {
  const heads = [...text.matchAll(NUMBERS)].filter((m) => m[2] === '/' || m[4]).map((m) => [Number(m[1]), Number(m[3])])
  const apart = (first: boolean) => heads.reduce(({ sum, last }, [a, b]) => {
    const [month, date] = first ? [b, a] : [a, b]; if (month > 12 || date > 31) return { sum: sum + 31, last }
    const at = month * 30.4 + date, gap = Math.abs(at - (last ?? at)); return { sum: sum + Math.min(gap, 365 - gap), last: at as number | null }
  }, { sum: 0, last: null as number | null }).sum
  if (apart(true) !== apart(false)) return apart(true) < apart(false)
  let n = 0
  for (const [, a, mark, b, year] of text.matchAll(/(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})(?!\d)(\2(?:20)?\d\d(?!\d))?/g)) if (mark === '/' || year) n += mark === '.' || (+a > 12 && +b < 13) ? 1 : +b > 12 && +a < 13 ? -1 : 0
  // "Groups of 2 may share" is no date.
  for (const m of text.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MON}|${MON} \\d{1,2}(?!\\d)`, 'gi'))) if (m[2] !== 'may') n += m[1] ? 1 : -1
  return n > 0
}

/** The middle of the school year a plan is for. Most plans write no year, but no stretch without a class is longer than the one between two school years, and the school year closest to today is meant. Years that are written beside classes decide. `classes` are in the order of the text. */
function middle(text: string, classes: number[], dayFirst: boolean) {
  const all = [...new Set(classes)].sort((a, b) => a - b); all.push(all[0] + 365)
  const gaps = all.slice(1).map((d, i) => ({ size: d - all[i], sum: d + all[i], start: d })), most = Math.max(...gaps.map((g) => g.size))
  // Of two long stretches, like those around "May 10 AP Exam" in a plan for the autumn, it is the one that leaves the classes in the order they are written.
  const turns = (start: number) => { const at = classes.map((d) => (((d - start) % 365) + 365) % 365), up = at.filter((d, i) => i && d > at[i - 1]).length; return Math.min(up, at.filter((d, i) => i && d < at[i - 1]).length) }
  const long = gaps.filter((g) => g.size > most * 0.6).sort((a, b) => b.size - a.size).slice(0, 5), [{ sum }] = long.length > 1 ? long.map((g) => ({ ...g, turns: turns(g.start) })).sort((a, b) => a.turns - b.turns || b.size - a.size) : long
  const mid = Math.round(sum / 2 + (sum < 0 ? 182.5 : -182.5))
  // A year further in the line, as in "Term A, part 01: 9/10/2025", counts when the plan does it again and again.
  const written = (dates: RegExp) => [...text.matchAll(dates)].filter((m) => m[1] ?? m[10]), first = written(HEADS), any = first.length ? first : written(ANY), years = first.length || any.length > 2 ? any : [], right = (c: number) => years.filter((m) => { const [d] = daysOf(m, { mid: c, dayFirst }); return d !== undefined && isoOf(d).startsWith((m[1] ?? m[10])!) }).length
  return [mid, mid - 365, mid + 365].reduce((a, b) => (right(b) > right(a) ? b : a))
}

/** The date a line starts with, and what follows it. */
function heading(line: string, dates = NOW): { days: number[]; rest: string; mark: boolean } | null {
  const m = HEAD.exec(line), days = m ? daysOf(m, dates) : []
  if (!m || !days.length) return null
  const after = line.slice(m[0].length).replace(BEHIND, (w) => (/SAT\b/.test(w) ? w : ''))
  return { days, rest: after.replace(/^[\s:.,)*–-]+/, ''), mark: /^[\s)*]*[:–-]/.test(after) }
}

/** No email address, and no name written like "Ms. Lee", leaves the page. */
const tidy = (s: string) => s.replace(/https?:\/\/\S+|[^\s@]{1,64}@[^\s@]+\.\w+/g, '').replace(/[\uFEFF\u200B]|\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/^[\s*•●○▪■◦⬇–-]+/, '')
  .replace(/\b(?:Ms|Mr|Mrs|Mx|Dr|Prof)\b\.? ?\p{Lu}[\p{L}'’-]*/gu, 'the teacher').replace(/\s+/g, ' ').trim()
const filler = /^(?:\d{1,3}[A-Z]?|class|date|description|(?:homework|hw|hwk|hmwk|home learning)[^:\d]{0,20}:?|(?:homework|hw|hwk|hmwk|home learning|prep)\W{0,3}(?:no(?:ne|thing| homework)?|n\/?a)\.?|n\/?a|none|[-/]|the teacher.{0,10}|\(?(?:[a-h\d]|odd|even) days?\)?|from day 1:?|past classes.{0,3})$/i
const LABEL = '(?:quiz(?:zes)?|tests?|exams?|assessments?|deadlines?|due|projects?|homework|hw)'
const EMPTY = new RegExp(`^${LABEL}(?:[\\s/&,–-]+${LABEL})*:\\s*(?:n/?a|none|[-–])\\.?$|^${LABEL}(?:[\\s/&,–-]+${LABEL})+:$`, 'i') // "Test / Due: none", "Test / Quiz:"
const HOME = /^(?:(?:homework|hw|hwk|hmwk|home learning|tarea)\b|prep:)/i
const NONE = /^(?:(?:homework|hw|hwk|hmwk|home learning|tarea)\W*)?(?:no|none|nothing|n\/a|no (?:new |more )?(?:homework|hw|home learning|tarea)(?: (?:today|tonight|due|assigned|this week(?:end)?))?)\W*$/i // "HW: No homework", and not "No homework, quiz Friday"
const EXAM = /\b(?:test(?! (?:tiles?|tubes?|strips?|runs?|drive))|quiz(?!-)|exams?|midterms?|assessment)\b/i

/** Rows of a sheet: a CSV file, or cells copied from one with tabs between them. Quoted cells hold commas and new lines. */
function rows(text: string, tab: boolean) {
  const out: string[][] = [[]], mark = tab ? '\t' : ','
  for (const [, quoted, plain, end] of text.matchAll(tab ? /(?:"((?:[^"]|"")*)"|([^\t\n\r]*))(\t|\r?\n|$)/g : /(?:"((?:[^"]|"")*)"|([^",\n\r]*))(,|\r?\n|$)/g)) {
    out.at(-1)!.push(quoted === undefined ? plain : quoted.replace(/""/g, '"'))
    if (end === '') break
    if (end !== mark) out.push([])
  }
  return out
}

/** "Mar 8-19 Mock exams" and the exams listed under it, written where a class date stands. A line with its own date is one of them. */
function examPeriod(cell = '', own: (line: string) => string, dates: Dates) {
  const [first = '', ...more] = cell.split('\n').map(own).filter((l) => l && !filler.test(l)), m = HEAD.exec(first)
  if (!m?.[12] || !/-|–| to /.test(m[0]) || !/\bexams?\b/i.test(cell)) return null
  return { days: daysOf(m, dates).slice(0, 1), lines: [first, ...more.map((l) => (l.match(ANY) && !EXAM.test(l) ? `Exam: ${l}` : l))] }
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const oneOff = (a: string, b: string) => {
  if (a.length === b.length) return [...a].filter((c, i) => c !== b[i]).length === 1
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  return [...l].some((_, i) => l.slice(0, i) + l.slice(i + 1) === s)
}
/** "Ovt 12" between Oct 8 and Oct 14 is Oct 12. A typo keeps its first letter, and these words are not typos. */
function misspelt(cell: string, after: number, before: number, mid: number) {
  const [, word, date] = /^([a-z]{3,})\.? (\d{1,2})$/i.exec(tidy(cell)) ?? [], w = word?.toLowerCase()
  if (!w || /^(?:act|alg|apt|day|map|mark|mat|max|sec|sem|set)s?$/.test(w)) return null
  const fits = MONTHS.flatMap((m, i) => (m[0] === w[0] && (oneOff(w, m) || oneOff(w, m.slice(0, 3))) ? [i + 1] : [])).filter((m) => { const day = near(m, Number(date), mid); return day !== null && day > after && day < before })
  return fits.length === 1 ? `${months[fits[0] - 1]} ${date}` : null
}

/** A table drawn with bars, "| Jan 12 | Cells |", as cells with tabs between them. */
function bars(text: string) {
  const lines = text.split(/\r?\n/), row = (l: string) => /^\s*\|.*\||\S +\| +\S/.test(l)
  if (lines.filter(row).length < 3) return text
  const cell = (c: string) => { const s = c.trim().replace(/<br ?\/?>/gi, '\n'); return s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s }
  return lines.filter((l) => !/^[\s:|-]*-{3}[\s:|-]*$/.test(l)).map((l) => (row(l) ? l.trim().replace(/^\||\|$/g, '').split('|').map(cell).join('\t') : l)).join('\n')
}

/** Every full date the way the rules above know it: "18-Jan-27" as "18 Jan 2027"; "18/1/27", "18-1-27" and "18.1.27" as "1/18/2027". */
function plainDates(text: string, first = dayFirst(text)) {
  const now = Number(isoOf(0).slice(2, 4)), year = `(?:20)?(${now - 2}|${now - 1}|${now}|${now + 1})(?!\\d|[/.-]\\d)`
  const full = new RegExp(`(?<![\\d/.-])(\\d{1,2})([/.-])(\\d{1,2})\\2${year}`, 'g')
  // "Tue 5.1." or "05.01." is 5 January where three lines or more open that way. "5.1 Limits" is a section.
  const dots = new RegExp(`(^|[\\t"])( *${WDAY}\\.?,? +\\d{1,2}\\.\\d{1,2}(?!\\d)\\.?| *(?:0\\d\\.\\d\\d|\\d\\d\\.0\\d)\\.(?!\\d))`, 'gim')
  const dotted = (text.match(new RegExp(`(?:^|[\\t"]|,(?! )) *(?:${WDAY}\\.?,? +)?\\d{1,2}\\.\\d{1,2}\\.(?:20)?\\d\\d(?!\\d)`, 'gim'))?.length ?? 0) > 2
  const stands = new RegExp(`(?:^|[\\t\\n"]|,(?! ))(?: *${WDAY}\\.?,?)? *$|\\b(?:until|till|by|on|due|for|from|to|before|bis):? *$`, 'i')
  const spell = (all: string, d: string, m: string) => (+d > 0 && +d < 32 && +m > 0 && +m < 13 ? `${+d} ${months[+m - 1]}` : all)
  const plain = (text.match(dots)?.length ?? 0) < 3 ? text : text.replace(dots, (all) => all.replace(/(\d{1,2})\.(\d{1,2})\.?/, spell))
    // Inside a line "page 3.5." is no date, "until 3.5." and "03.05." are.
    .replace(/(\b(?:until|till|by|on|due|for|from|to|before|bis) +|[–-] *)?(?<![\d.])(\d{1,2})\.(\d{1,2})\.(?!\d)/gi, (all, word: string | undefined, d: string, m: string) => (word || (d + m).length === 4 ? (word ?? '') + spell(all.slice(word?.length ?? 0), d, m) : all))
  return plain.replace(/(?<![\d/.-])(20\d\d)[/.-](\d{1,2})[/.-](\d{1,2})(?!\d|[/.-]\d)/g, (_, y, m, d) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`)
    // "Read 2.3.26" is a section: with dots and a short year it is a date only where a date stands, or in a plan that writes its dates so.
    .replace(full, (all, a: string, mark: string, b: string, y: string, at: number, whole: string) => (mark !== '.' || dotted || (a + b).length === 4 || all.length > 8 || stands.test(whole.slice(Math.max(0, at - 20), at)) ? `${first ? `${b}/${a}` : `${a}/${b}`}/20${y}` : all))
    .replace(new RegExp(`(?<![\\d/.-])(\\d{1,2})-(${MON})(?:-${year})?`, 'gi'), (_, d, m, _m, y) => `${d} ${m}${y ? ` 20${y}` : ''}`)
}

/** Lines for one block, "G Block exam: 9:00" or "Homework G Block: read": the student's own lose the name and the others go. Only when the text names two blocks or more this way, the student's among them. */
const group = /^((?:[Hh]omework|HW)[ (:–-]+(?:for )?)?([A-H](?:(?: ?[/,&+] ?| and )?[A-H])*) Blocks?\b[\s):–-]*/
function linesFor(block: string, text: string) {
  const turned = (l: string) => tidy(l).replace(/^((?:homework|HW)[ (:–-]+(?:for )?)?block ([A-H])\b/i, '$1$2 Block') // "Block D"
  const named = new Set(text.split(/[\t\n\r",]+/).flatMap((l) => { const s = turned(l); return (group.exec(s) ?? group.exec((heading(s)?.rest ?? '').replace(/^\W+/, '')))?.[2] ?? [] }))
  const on = /^[A-H]$/.test(block) && named.size > 1 && [...named].some((g) => g.includes(block))
  return (line: string) => {
    const l = turned(line), m = on && group.exec(l); if (!m) return tidy(line)
    const others = l.slice(m[0].length).match(/\b[A-H](?:(?: ?[/,&+] ?| and )?[A-H])* Blocks?\b/g) ?? []
    if (others.length) return [m[2], ...others].some((g) => g.replace('Block', '').includes(block)) ? l : ''
    return m[2].includes(block) ? (m[1] ? 'Homework: ' : '') + l.slice(m[0].length).replace(/^\(([^()]*)\)/, '$1') : ''
  }
}

/** "Due: Friday" or "F due 29 Jan / B due 27 Jan" and nothing else. */
const onlyDue = (l: string) => {
  const rest = l.replace(ANY, '').replace(WEEKDAY, '').replace(/\bnext (?:class|lesson)\b/i, '')
  return /\bdue\b/i.test(l) && rest !== l && !/[\p{L}\d]{2}/u.test(rest.replace(/\b\d{1,2}(?::\d\d)? ?[ap]m\b|\b(?:due|on|by|at|before|the|class|lesson|blocks?|midnight)\b/gi, ''))
}

/** The rows above a table, a line each: "Unit 1 Test" belongs with the "Jan 20" beside it. A cell of several lines is a note. */
const above = (list: string[][], own: (line: string) => string) => list.flatMap((r) => [r.filter((c) => !c.includes('\n')).map(own).filter(Boolean).join(' '), ...r.filter((c) => c.includes('\n')).flatMap((c) => c.split('\n').map(own))]).filter(Boolean)

function sheet(text: string, tab: boolean, block: string, own: (line: string) => string, dates: Dates): Plan | null {
  const all = rows(text, tab), dated = (c = '') => { const h = heading(own(c), dates); return h && (h.rest.replace(WEEKDAY, '').replace(/\band\b|[\d\s,&()–-]/g, '').length < 12 || (h.rest.length < 30 && /\b(?:test|quiz|exam|midterm|assessment)$/i.test(h.rest))) ? h : null }
  // A file with commas has as many cells in every row. In a document only some lines have a comma, "Monday, January 11" among them.
  const full = all.filter((r) => r.length > 1 || r[0]), width = Math.max(...full.map((r) => r.length))
  if (!tab && full.filter((r) => r.length === width).length < full.length * 0.8) return null
  const counts = new Map<number, number>()
  for (const r of all) r.forEach((c, i) => { if (dated(c)) counts.set(i, (counts.get(i) ?? 0) + 1) })
  let cols = [...counts].filter(([, n]) => n >= 3 && n >= Math.max(...counts.values()) / 2).map(([i]) => i).sort((a, b) => a - b)
  if (!cols.length) return null
  // In the column of dates, a date with a note under it in the same cell is a class too. A holiday note is left as it was.
  const noted = (c = '') => {
    const [first = '', ...note] = c.split('\n').map(own).filter(Boolean), h = note.length ? heading(first, dates) : null
    if (!h || h.rest.replace(WEEKDAY, '').replace(/[\s,()&.–-]/g, '') || note.join(' ').search(OFF) >= 0) return null
    return { days: h.days, lines: note.filter((l) => EXAM.test(l) && !/schedule/i.test(l)) }
  }
  const at = (c?: string) => dated(c) ?? noted(c)
  const from = all.findIndex((r) => cols.some((c) => at(r[c]))), named = all.slice(0, from).findLastIndex((r) => r.filter((c) => tidy(c)).length > 1 && cols.some((c) => tidy(r[c] ?? '')))
  const top = named < 0 ? from - 1 : named, head = (all[top] ?? []).map(tidy) // other rows can stand between the names and the first date
  // "Assigned | Homework | Due": the second date is when the row's work is due. With a due date alone, a row is a piece of work.
  const dueCol = cols.find((c) => /\bdue\b/i.test(head[c] ?? '')); if (cols.length > 1) cols = cols.filter((c) => c !== dueCol)
  const blocks = cols.length > 1 ? cols.map((c, i) => head[c] || `Date ${i + 1}`) : []
  const col = cols[Math.max(0, blocks.indexOf(block))], second = !blocks.length && block === '2'
  // A misspelt month would drop the whole class.
  const read = all.map((r) => at(r[col])?.days[0])
  all.forEach((r, i) => {
    const after = read.slice(0, i).findLast((d) => d !== undefined), before = read.slice(i + 1).find((d) => d !== undefined)
    if (read[i] === undefined && after !== undefined && before !== undefined) r[col] = misspelt(r[col] ?? '', after, before, dates.mid) ?? r[col]
  })
  // "Homework due: Lesson 21" means the date of row 21.
  const number = head.findIndex((h, i) => /^(lesson|class|day|no\.?|#)$/i.test(h) && all.slice(from).every((r) => !at(r[col]) || /^\s*(\d+[A-Z]?)?\s*$/i.test(r[i] ?? '')))
  // Row 21 can be split into 21D and 21F, and a number can come twice after the teacher renumbered: it is the next one after the class.
  const lessonDay = (n: string, after: number) => all.flatMap((r) => (r[number]?.trim().replace(/[A-Z]$/i, '') === n ? at(r[col])?.days.at(second ? -1 : 0) ?? [] : [])).filter((d) => d > after).sort((a, b) => a - b)[0] ?? null
  // "Lesson work / Homework" holds more than homework.
  const home = /homework|\bhw\b|\bhome ?(?:learning|study)|^prep$|\bnext (?:class|lesson|session|time)\b/i
  const names = head.map((h) => (home.test(h) && !h.split(/[/&+]|\band\b/i).some((s) => !home.test(s) && /\b(?:activit|class ?work|in[- ]class|topic|lesson|agenda|notes|content)/i.test(s)) ? 'HW' : h.split(' ').slice(0, 2).join(' ').replace(/(?:[\s/&–-]|\band)+$/i, '')))
  const refused: number[] = [] // a date with more beside it than a class date has: the student is told, unless it is a day off
  const days = all.slice(top + 1).flatMap((r, row) => {
    const exams = examPeriod(r[col], own, dates), when = exams ?? at(r[col]), early = top + 1 + row < from
    const cell = when ? '' : own(r[col] ?? ''), missed = heading(cell, dates)
    if (missed && cell.search(OFF) < 0 && r.some((c, i) => i !== col && tidy(c))) refused.push(missed.days[second ? missed.days.length - 1 : 0])
    if (!when && !early) return []
    const lines: string[] = !when ? [] : 'lines' in when ? [...when.lines] : EXAM.test(when.rest) ? [when.rest] : []
    let given: number | null = null, last = 0
    // The date is written the plan's way.
    const due = (day: number) => { const on = short(day).slice(4); return ` (due ${dates.dayFirst ? on.split('/').reverse().join('/') : on})` }
    r.forEach((c, i) => {
      // Of two columns with one name, the later is the work given that day. A column can be for another block.
      if (cols.includes(i) || i === dueCol || i === number || (head[i] && head.lastIndexOf(head[i]) > i) || !own(`${head[i]}: x`)) return
      const cell = c.split('\n').map(own).filter((l) => l && !filler.test(l)).reduce<string[]>((all, l) => (names[i] === 'HW' && all.length && (onlyDue(l) || /^(?:\(|and\b)/i.test(l)) ? [...all.slice(0, -1), `${all.at(-1)} ${l}`] : [...all, l]), []), by = /^lesson (\d+)[A-Z]?$/i.exec(cell.join(' '))
      if (by) { const day = lessonDay(by[1], when?.days.at(second ? -1 : 0) ?? -Infinity); if (day !== null && lines[last]?.startsWith('HW')) { given = day; lines.push(...lines.splice(last).map((l) => l + due(day))) } return }
      // Every line of a homework cell is homework, not only its first.
      last = lines.length; cell.forEach((l, n) => lines.push((n && names[i] !== 'HW') || !names[i] ? l : `${names[i]}: ${l}`))
    })
    const [on] = dueCol === undefined ? [] : dated(r[dueCol])?.days ?? []
    if (on !== undefined) lines.forEach((l, i) => { if (l.startsWith('HW') || !names.includes('HW')) lines[i] = l + due(on) })
    return when ? [{ days: when.days, lines }] : given !== null ? [{ days: [given], lines }] : []
  })
  // A document with commas in it also has lines that start with dates, but nothing beside them.
  const filled = days.filter((d) => d.lines.length).length // the rows of the weeks to come can still be blank
  if (filled <= days.length / 2 && !(tab && filled > 2 && names.filter(Boolean).length > 1)) return null
  const plan = finish(above(all.slice(0, Math.max(0, top)), own), days, blocks, second, dates), unread = [...new Set(refused)].filter((d) => !plan.order.includes(d)).sort((a, b) => a - b)
  return { ...plan, names: names.filter(Boolean), unread }
}

const OFF = /\b(?:no (?:school|class(?:es)?|lessons?)|holidays?|day off|recess|half[ -]?term|(?:winter|spring|fall|autumn|summer|ski|tet|christmas|easter|thanksgiving|lunar new year|mid-?(?:term|year|winter)) (?:break|vacation|week)|(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]* break|snow day|(?:staff|teachers?|faculty|professional|pd)(?: [\w/]+){0,2} (?:day|workday|development|in-?service)|in-?service(?: day)?|(?:mlk|martin luther king(?:,? jr\.?)?|presidents?|labou?r|memorial|veterans?|columbus|independence|teachers?)['’]?s?['’]? day|thanksgiving|non-?(?:student|school|instructional|teaching) day|(?:schools?|campus) (?:is |are )?closed)\b/gi
/** "No School", "MLK Day" or "Staff Development Day" and little else. "MLK Day reading: pages 4 to 9" is a class, and so is the last one before a break. */
const noSchool = (lines: string[]) => {
  const own = lines.filter((l) => l !== '--'), l = own[0]?.replace(/^(?!no |holiday)[^:]{1,30}: /i, '') ?? ''
  // "No class, field trip" is a day off, "No class discussion today" is a class.
  const opens = /^(?:no (?:school|class(?:es)?|lessons?)|holidays?)\b/i.exec(l)
  if (opens) return /^(?: *$| *[-–—:(!./;]|,(?! *(?:only|just|but)\b)| +(?:today|tomorrow|this|for|due to|because|until|all|break|week)\b)/i.test(l.slice(opens[0].length))
  if (/[(–-] ?no (?:school|class(?:es)?|lessons?)\)?$/i.test(l)) return true
  const rest = l.replace(OFF, ' ')
  return rest !== l && !/\b(?:before|after|until|last|first|back|return)\b/i.test(l) && (rest.replace(ANY, '').match(/[\p{L}\d]+/gu)?.length ?? 0) < 3 && !own.some((m) => HOME.test(m) || EXAM.test(m) || /\bdue\b/i.test(m))
}

const finish = (top: string[], days: { days: number[]; lines: string[] }[], blocks: string[], second: boolean, dates: Dates): Plan => {
  const byDay = new Map<number, string[]>()
  for (const { days: d, lines } of days) {
    const day = d[second ? d.length - 1 : 0], old = byDay.get(day) ?? []
    // Many plans show this week again in the full list below it.
    byDay.set(day, [...old, ...lines.filter((l) => l === '--' ? old.at(-1) !== '--' : !old.includes(l))])
  }
  // A line a quarter of the classes have, like "Bring your charger", says nothing about one of them. "Study" before each test does.
  const often = new Map<string, number>()
  for (const lines of byDay.values()) for (const l of new Set(lines)) often.set(l, (often.get(l) ?? 0) + 1)
  const list = [...byDay].map(([day, lines]) => ({ day, lines: lines.filter((l) => l === '--' || EXAM.test(l) || HOME.test(l) || /\bdue\b/i.test(l) || noSchool([l]) || often.get(l)! < Math.max(4, byDay.size / 4)) })).sort((a, b) => a.day - b.day)
  // Where every row is a week, one holiday does not take the week away.
  const weekly = list.length > 2 && list.slice(1).filter((d, i) => d.day - list[i].day >= 7).length > list.length / 2
  const off = (lines: string[]) => noSchool(lines) && !(weekly && /\bday\b/i.test(lines.join(' ')) && !/\bno (?:school|class|lesson)|break/i.test(lines.join(' ')))
  return { top, dates, blocks, second, names: [], unread: [], order: [...byDay.keys()], two: days.filter((d) => d.days.length > 1).length > days.length / 3, days: list.map((d, i) => ({ ...d, next: list.slice(i + 1).find((x) => !off(x.lines))?.day ?? null })) }
}

/** Cuts a plan into its days, or null if it holds no dates. `column` is a date column of a sheet, or "2" for the second date of "Dec 8/9"; `block` is the student's, from PowerSchool. */
export function readPlan(plan: string, column = '', block = ''): Plan | null {
  const turn = dayFirst(plan), text = spellWeeks(plainDates(bars(plan), turn), turn), own = linesFor(block, text), first = read(0)
  function read(mid: number) { const dates = { mid, dayFirst: turn }; return sheet(text, true, column, own, dates) ?? sheet(text, false, column, own, dates) ?? doc(text, column === '2', own, dates) }
  const on = first ? [...first.order] : []
  if (first && !on.length) for (const l of first.top) for (const m of l.matchAll(ANY)) on.push(...daysOf(m, first.dates).slice(0, 1))
  return on.length ? read(middle(text, on, turn)) : first
}

/** "Rotten boroughs. Prep: read section 1" is two lines. */
const labelled = (line: string) => line.split(/(?<=[.!?;:|–)-]) +(?=(?:homework|hw|hwk|hmwk|home learning|prep) ?: ?\S)/i).filter(Boolean)

function doc(text: string, second: boolean, own: (line: string) => string, dates: Dates): Plan | null {
  const top: string[] = [], days: { days: number[]; lines: string[] }[] = []
  const bullet = /^\s*[*•●○-]/, cells = text.split(/\r?\n/).flatMap((raw) => raw.split('\t').map((cell, i) => ({ cell, i })))
  // "Jan 12 Graphs" opens a day in a plan that writes most of its days so. Beside dates alone on their line, "Dec 8 is the test" is a sentence.
  const kinds = cells.map(({ cell }) => { const h = heading(tidy(cell), dates); return h ? (h.rest && !h.mark ? (bullet.test(cell) ? 'bullet' : 'open') : 'alone') : '' }), opens = kinds.filter(Boolean)
  const listed = opens.length > 2 && !opens.includes('alone'), open = listed || (opens.length > 2 && opens.filter((o) => o === 'open').length > opens.length / 2)
  // So do two or more of them below the last date alone, like a list under a week grid.
  const alone = kinds.lastIndexOf('alone'), below = alone >= 0 && kinds.slice(alone + 1).filter((k) => k === 'open').length > 1 ? alone : Infinity
  let skip = false // a day of another block: "F Block Tue Jan 12", "Jan 12 (F Block)"
  for (const [n, { cell, i }] of cells.entries()) {
    // Another block's date right below the student's shares what follows it.
    const line = own(cell), apart = days.at(-1)?.lines.length !== 0
    if (!line) { skip ||= apart && !!(heading(tidy(cell)) ?? heading(tidy(cell).replace(group, ''))); continue }
    const at = heading(line, dates), rest = at?.rest.replace(/^\W+/, '') ?? ''
    // "Dec 8 is the test" is a sentence, "Tue 8 Dec: Review" opens a day.
    if (at && (!at.rest || (at.mark && !bullet.test(cell)) || /^\(.*\)$/.test(at.rest) || ((open || n > below) && (listed || !bullet.test(cell)) && !/^(?:is|was|will|are|has|we|or)\b/i.test(at.rest)) || (rest && !rest.replace(group, '')))) {
      if (own(`${rest}: x`)) { skip = false; days.push({ days: at.days, lines: labelled(own(rest) === rest ? at.rest : own(rest)).filter((l) => !filler.test(l)) }) } else skip ||= apart
      continue
    }
    if (skip) continue
    const into = days.at(-1)?.lines ?? top
    // "(due Thursday)" or "Due Jan 14 by 11:59pm" on its own line belongs to the line above.
    if ((line.startsWith('(') || onlyDue(line)) && into.length && into.at(-1) !== '--') { into[into.length - 1] += ' ' + line; continue }
    // "Homework:" alone starts its list as the next cell of a table does.
    if ((i > 0 || /^(?:homework|hw|hwk|hmwk|home learning)(?:\W*|[^:\d]{0,20}:)$/i.test(line)) && days.length && into.length && into.at(-1) !== '--') into.push('--')
    into.push(...labelled(line).filter((l) => !filler.test(l)))
  }
  // Without a class, "Read chapter 4, due 1/12" three times or more is a list of work, unless most of the page is something else.
  const due = top.filter((l) => l.match(ANY)).length
  return days.length || (due > 2 && due >= top.length / 3) ? finish(top, days, [], second, dates) : null
}

const short = (day: number) => { const [, m, d] = isoOf(day).split('-'); return `${WEEK[weekday(day)]} ${Number(m)}/${Number(d)}` }

/** The dates a line writes, with where they stand. A weekday is the next one after the class. */
function datesIn(text: string, from: number, second: boolean, dates: Dates) {
  const found = [...text.matchAll(ANY)].flatMap((m) => { const d = daysOf(m, dates); return d.length ? [{ at: m.index, end: m.index + m[0].length, day: d[second ? d.length - 1 : 0] }] : [] })
  const names = [...text.matchAll(WEEKDAY)].filter((m) => !found.some((f) => m.index >= f.at && m.index < f.end))
    // "The Sun" and "SAT practice" are no days.
    .filter((m) => !/^(?:sun|sat)$/i.test(m[0]) || /(?:\b(?:on|by|due|next|this|until|before|from|to):? +|[,([/] ?)$/i.test(text.slice(0, m.index)))
    .map((m) => ({ at: m.index, end: m.index + m[0].length, day: from + ((WEEK.findIndex((w) => m[0].toLowerCase().startsWith(w.toLowerCase())) - weekday(from) + 6) % 7) + 1 }))
  return [...found, ...names].sort((a, b) => a.at - b.at)
}

export type Brief = { text: string; lines: { text: string; at: PlanDay | null; aside: boolean }[]; days: PlanDay[]; dates: Dates; second: boolean; cut: boolean }

/** What the model reads: the plan from the last class on, one number per line. `max` is the longest text the server takes; `cut` says the last days did not fit. */
export function brief(plan: Plan, today: number, max: number): Brief {
  const last = plan.days.filter((d) => d.day < today).at(-1)?.day ?? today
  // Its homework is due at the next class, also after a long holiday. When none is left, a class of weeks ago says nothing.
  const from = plan.days.some((d) => d.day >= today) ? last : Math.max(last, today - 7), rest = plan.days.filter((d) => d.day >= from)
  const lines: Brief['lines'] = [], out: string[] = [], days: PlanDay[] = []
  let size = 0, cut = false
  const add = (name: string, list: string[], at: PlanDay | null) => {
    const part = [name], own: Brief['lines'] = []
    let aside = false, length = name.length
    for (const l of list) {
      if (l === '--') { aside = true; if (part.at(-1) !== '--') length += part.push('--') && 3; continue }
      // A long line with no date and no test in it is a description.
      const row = `${lines.length + own.length + 1} ${l.slice(0, EXAM.test(l) || /\bdue\b/i.test(l) ? 300 : 110)}`
      // The first day is read as far as it fits, the others only whole.
      if (cut ||= size + length + row.length + 1 > max) { if (days.length) return; break }
      length += part.push(row) && row.length + 1; own.push({ text: l, at, aside })
    }
    if (part.at(-1) === '--') part.pop()
    size += part.join('\n').length + 1; out.push(...part); lines.push(...own); if (at) days.push(at)
  }
  // "Test Jan 20, essay Feb 3" is two pieces of work, "Read 4, due 1/12" is one.
  const dated = plan.top.flatMap((l) => l.split(/;|, (?=[^,]*\d)/).reduce<string[]>((all, s) => (all.length && !all.at(-1)!.match(ANY) ? [...all.slice(0, -1), `${all.at(-1)}, ${s.trim()}`] : [...all, s.trim()]), [])).filter((l) => l.match(ANY))
    .filter((l) => rest.length || [...l.matchAll(ANY)].some((m) => (daysOf(m, plan.dates).at(-1) ?? -Infinity) >= today - 7))
  if (dated.length) add('# Top of the plan', dated, null)
  for (const d of rest) add(`# ${short(d.day)}`, d.lines, d)
  return { text: out.join('\n'), lines, days, dates: plan.dates, second: plan.second, cut }
}

/** What was read when the AI stopped in the middle of its answer: the days before the one it was at. */
export function upTo(part: Brief, answer: string): Brief {
  const last = Math.max(0, ...[...answer.matchAll(/^\s*[TPH]\s*\|\s*(\d{1,3})\s*\|/gim)].map((m) => Number(m[1]))), at = part.lines[last - 1]?.at?.day ?? -Infinity
  return { ...part, cut: true, lines: part.lines.filter((l) => !l.at || l.at.day < at), days: part.days.filter((d) => d.day < at) }
}

const KINDS = { T: 'test', P: 'project', H: 'homework' } as const
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\d]+/gu)?.filter((w) => w.length > 2 || /\d/.test(w)) ?? []

/** The shorter title is in the longer one, or nearly: "Vocab quiz" and "Quiz: vocab 5". Numbers must agree when both have them. */
export function alike(a: string, b: string) {
  const [x, y] = [a, b].map((t) => wordsOf(t).filter((w) => /\p{L}{3}/u.test(w)).map((w) => w.replace(/s$/, ''))), [m, n] = [a, b].map((t) => t.match(/\d+/g)?.join())
  const shared = x.filter((w) => y.includes(w)).length
  return shared > 0 && shared >= Math.min(x.length, y.length) / 2 && (!m || !n || m === n || m.startsWith(n) || n.startsWith(m))
}

/** The line without its column's name. "Quiz: chapter 3" keeps its first word. */
const unnamed = (text: string) => text.replace(/^[\w ]{1,20}: /, (name) => (EXAM.test(name) ? name : ''))

/** Where a title stands in its line. Its first word can come more than once: "Read ch. 3; read ch. 4". */
function spotOf(text: string, title: string) {
  const low = text.toLowerCase(), words = wordsOf(title); let best = 0, most = 0
  for (let at = words.length ? low.indexOf(words[0]) : -1; at >= 0; at = low.indexOf(words[0], at + 1)) {
    const near = low.slice(at, at + title.length + 4), n = words.filter((w) => near.includes(w)).length
    if (n > most) [best, most] = [at, n]
  }
  return best
}

/** `spellWeeks` adds this to work that a plan gives for a week, not for a day. */
const WHOLE = / \(this week\)$/

/** Turns the model's rows into items. The date and the quote come from the teacher's line, never from the model. */
export function takeLabels(answer: string, { lines, second, days, dates: written }: Brief): PlanItem[] {
  const found: PlanItem[] = []
  const add = (item: PlanItem) => {
    // One test on a day is one test, however often the plan names it, and so is one project. A "Quiz: colour codes" is not the colour code sheet due that day.
    const same = found.find((x) => x.day === item.day && (x.kind === item.kind ? x.kind === 'test' || x.title === item.title : x.kind !== 'homework' && item.kind !== 'homework') && (x.kind === item.kind || (alike(x.title, item.title) && EXAM.test(x.quote) === EXAM.test(item.quote))))
    if (!same) found.push(item)
  }
  const take = (letter: string, { text, at, aside }: Brief['lines'][number], words: string, spots: number[], check = false) => {
    const kind = /^(?:study|prepare|revise)\b|\bcorrections?\b/i.test(words) ? 'homework' : KINDS[letter.toUpperCase() as keyof typeof KINDS]
    const own = wordsOf(words), title = own.length && own.filter((w) => text.toLowerCase().includes(w)).length >= own.length / 2 ? words.replace(/ \((?:due [\d/]+|this week)\)$/, '') : unnamed(text.replace(WHOLE, '')).slice(0, 80)
    // "Set 3; report due Friday": where the next piece of work starts its own part of the line, the date and the "due" are only about that one.
    const spot = spotOf(text, words), breaks = [...text.matchAll(/;|(?:\d|\p{L}{3})[.!?] (?=\p{Lu})/gu)].map((m) => m.index + m[0].length), apart = (a: number, b: number) => breaks.some((c) => c > a && c <= b)
    const start = spots.some((s) => s < spot && apart(s, spot)) ? breaks.findLast((c) => c <= spot)! : 0, end = spots.find((s) => s > spot && apart(spot, s)) ?? text.length
    const dates = datesIn(text, at?.day ?? 0, second, written), mine = dates.filter((d) => d.at >= start && d.at < end)
    // "Worksheet 4; reading log; due Jan 20": the end of the line is about all of it.
    const tail = mine.length ? null : /[;.!?] +(?:(?:both|all|each|these|they)\b[^;.!?]{0,20})?\bdue\b[^;]*$/i.exec(text), shared = tail && tail.index >= spot ? dates.find((d) => d.at > tail.index) : undefined
    // Two dates in a part: the one with "due" after the title, or else the first after it. None: the one that stands before all the work, or the one `sheet` adds.
    const after = mine.filter((d) => d.at >= spot), named = after.find((d) => /\b(?:due|by)\W*(?:on )?$/i.test(text.slice(0, d.at))) ?? after[0] ?? mine.at(-1) ?? shared ?? dates.findLast((d) => d.at < spots[0]) ?? (/ \(due \d+\/\d+\)$/.test(text) ? dates.at(-1) : undefined)
    // Work in a later cell of a day is for the next class, and so is homework anywhere, unless its column says it is due.
    const part = text.slice(start, end), due = /\bdue\b/i.test(part)
    const later = /\b(?:next (?:class|lesson|time)|tomorrow(?!['’]s)|first (?:class|lesson|day) (?:back|after)|when (?:we|you) (?:get back|come back|are back|return))\b/i.test(part) || (kind !== 'test' && /\bover (?:the )?(?:\w+ ){0,2}(?:break|holidays?|weekend|new year|cny)\b/i.test(part)) || (kind === 'homework' || (kind === 'project' && !aside && (HOME.test(text) || /\b(?:homework\b|hwk?\b|hmwk\b|prep:)/i.test(text.slice(0, spot)))) ? !due : kind === 'project' && aside)
    // Homework for a whole week is due at its last class. A test somewhere in it is shown at the first: too early is safer.
    const week = !named && at && WHOLE.test(text) ? (kind === 'test' ? at.day : days.findLast((d) => d.day >= at.day && Math.floor(d.day / 7) === Math.floor(at.day / 7))?.day ?? at.day) : undefined
    const day = named?.day ?? week ?? (later ? at?.next ?? at?.day : at?.day), guess = week !== undefined || (!named && later && at && (at.next === null || at.next - at.day > 28))
    if (day !== undefined) add({ kind, title, day, quote: text, ...(check ? { check } : guess ? { check: 'date' } : {}) })
  }
  const told = new Map<Brief['lines'][number], [letter: string, words: string][]>()
  for (const row of answer.split('\n')) {
    const m = /^\s*([TPH])\s*\|\s*(\d{1,3})\s*\|\s*([^|]{2,80}?)\s*(?:\|.*)?$/i.exec(row), line = m && lines[Number(m[2]) - 1]
    if (line && !NONE.test(line.text)) told.set(line, [...told.get(line) ?? [], [m[1], m[3]]])
  }
  for (const [line, rows] of told) { const spots = rows.map(([, words]) => spotOf(line.text, words)).sort((a, b) => a - b); for (const [letter, words] of rows) take(letter, line, words, spots) }
  // A missed test is the worst mistake, so any other line that seems to hold one the model did not name is shown to check.
  for (const { text, at } of lines) {
    if (found.some((x) => x.quote === text) || !EXAM.test(text) || EMPTY.test(text) || /\b(?:no|not|n['’]t|review|study|prep(?:are)?|corrections?|sign-?up|cancell?ed|go(?:ing)? (?:over|through))\b/i.test(text.slice(0, (EXAM.exec(text)!.index) + 25))) continue
    const day = datesIn(text, at?.day ?? 0, second, written)[0]?.day ?? at?.day
    if (day !== undefined) add({ kind: 'test', title: unnamed(text).slice(0, 60), day, quote: text, check: true })
  }
  // So is any other line the plan itself calls homework.
  for (const line of lines) if (HOME.test(line.text) && !NONE.test(line.text) && !line.text.endsWith(':') && !told.has(line) && !found.some((x) => x.quote === line.text)) take('H', line, unnamed(line.text).replace(/ \(due [\d/]+\)$/, '').slice(0, 80), [0], true)
  // "Final talks" on four classes in a row is one project, on the first of them.
  const next = new Map(days.map((d) => [d.day, d.next])), seen = new Map<string, number>()
  return found.sort((a, b) => a.day - b.day).filter((x) => {
    if (x.kind !== 'project') return true
    const before = seen.get(x.title); seen.set(x.title, x.day)
    return before === undefined || next.get(before) !== x.day
  })
}

/** What a class does: the first line of its topic cell and the numbered topics under it, or the first line of its day that is no homework. */
export function lessonOf(plan: Plan, day: number): string | null {
  const lines = plan.days.find((d) => d.day === day)?.lines.filter((l) => l !== '--') ?? [], column = (l: string) => plan.names.find((n) => l.startsWith(`${n}: `))
  const topic = lines.findIndex((l) => /^(?:ap )?(?:topics?|class|description|lesson)\b[^:]*: /i.test(l))
  // A pasted document has no columns to say where the topic ends: one line.
  if (!plan.names.length) {
    const line = topic >= 0 && /: no quiz/i.test(lines[topic]) ? lines[topic + 1] : lines[Math.max(topic, 0)]
    return line?.replace(topic >= 0 ? /^[^:]{1,20}: / : /^$/, '').slice(0, 90) ?? null
  }
  const end = lines.findIndex((l, i) => i > topic && column(l))
  const cell = topic >= 0 ? lines.slice(topic, end < 0 ? undefined : end) : lines.filter((l) => column(l) !== 'HW').slice(0, 1)
  const [first, ...more] = cell.map((l) => l.slice(column(l) ? column(l)!.length + 2 : 0)).filter((l) => !/^no quiz\b/i.test(l))
  return [first, ...more.filter((l) => /^\d+\.\d+/.test(l))].join(' · ').slice(0, 160) || null
}

// For planWeeks.ts.
export { ANY, dayFirst, daysOf, EXAM, heading, HOME, middle, plainDates, rows, tidy, weekday }
