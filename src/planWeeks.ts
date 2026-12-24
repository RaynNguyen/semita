import { dayOf, isoOf } from './data'
import { ANY, daysOf, EXAM, heading, HOME, middle, rows, tidy, weekday, type Dates } from './plans'

// A plan by the week, rewritten with a date above each class so that readPlan can read it. Anything unsure returns the text as it came: no date is better than a wrong one.

const NAME = '(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:rsday|rs?)?|fri(?:day)?|sat(?:urday)?)\\b\\.?'
const COLUMN = new RegExp(`^${NAME}$`, 'i'), LINE = new RegExp(`^${NAME}`, 'i')
const dayIn = (name: string) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(name.slice(0, 3).toLowerCase())

/** "11-15 January" and "1/11 - 1/15" the way DATE reads ranges and lists. */
const ranges = (text: string) => text.replace(/(\d{1,2}) ?[-–] ?(\d{1,2}) (jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)([a-z]*)/gi, '$3$4 $1-$2').replace(/(\d\/\d{1,2}(?:\/20\d\d)?) ?(?:[-–]|to) ?(?=\d{1,2}\/\d)/g, '$1, ')

const TITLE = /^(?:week|wk)\b\.?(?: ?#?\d{1,2}\b)?(?: of)?[\s:,(–—-]*/i

const HOURS = /^\d{1,2}(?::\d\d)? ?(?:[ap]m)? ?[-–] ?\d{1,2}(?::\d\d)? ?(?:[ap]m)?$/i

/** The Monday of the week a heading or a first cell names, and its other words. */
function weekOf(text: string, dates: Dates): { monday: number; rest: string; range: boolean } | null {
  // "Week 3 Jan 11" is not January 3.
  const s = ranges(text.replace(/\b(?:week|wk|trimester|term|semester|quarter|unit)\.? ?#?\d{1,2}\b/gi, '|')), all: number[] = []
  for (const m of s.matchAll(ANY)) {
    const d = daysOf(m, dates)
    if (!d.length || (m[12] && d.length < 2)) return null // a range that is no week
    // "Tuesday, Jan 11" on a Monday: the year or the date is wrong.
    if (LINE.test(m[0]) && dayIn(m[0]) !== weekday(d[0])) return null
    all.push(...d)
  }
  // "Jan 5-9" that ends on a Saturday is Monday to Friday of another year.
  const [from, to] = [weekday(all[0] ?? 0), weekday(all.at(-1) ?? 0)]
  if (all.length > 1 && ((to > 4 && from > 0 && from < 6) || (from === 6 && to < 4))) return null
  // "Jan 10-15" starts on a Sunday.
  if (all.length > 1 && from === 6) all[0]++
  if (!all.length || weekday(all[0]) > 4) return null
  const monday = all[0] - weekday(all[0])
  if (all.some((d) => d < monday || d > monday + 6)) return null
  const rest = s.replace(ANY, '').replace(/^\W*(?:week|wk|w\/c)\b(?: ?#?\d{1,2}\b)?(?: of)?/i, '').replace(/^[\s:.,()|–-]+|[\s:.,(|–-]+$/g, '')
  return { monday, rest: /\p{L}{3}/u.test(rest) ? rest : '', range: all.length > 1 }
}

/** Work with no weekday of its own: under the first day of a week it could get the wrong date. */
const loose = (line: string) => (HOME.test(line) || EXAM.test(line) || /\bdue\b/i.test(line)) && !/\b(?:mon|tues|wednes|thurs|fri)day\b/i.test(line)

/** A line under a class that starts with a date would open a class of its own. A bullet stops that; a date alone cannot be helped. */
function kept(line: string): string | null {
  const h = heading(tidy(line))
  return h ? (h.rest ? `• ${line}` : null) : line
}

/** What stands before the weekdays in CSV column names. A sentence with commas that names two days has other words there. */
const LABELS = /^(?:|#|no\.?|(?:week|wk|dates?|day|unit|topic|theme|chapter|month|term)\b.{0,12})$/i

const mondayOf = (day: number) => day - weekday(day)
const linesIn = (cell = '') => cell.split('\n').map((l) => l.trim()).filter(Boolean)

/** A date and nothing else: "January 11", "Monday 1/11". */
function bare(cell: string, dates: Dates): number | null {
  const at = heading(tidy(cell.replace(/([a-z])\.(?=\d)/gi, '$1 ').replace(/\bday ?\d{1,2}\b/gi, '')), dates)
  return at && !at.rest && at.days.length === 1 ? at.days[0] : null
}

/** A row of dates, and under it rows of work: each box belongs to the date above it. */
function under(table: string[][], dates: Dates): string | null {
  const byDay = new Map<number, string[]>(), notes: string[] = []
  let week: { col: number; day: number }[] = [], names: string[] = [], boxes = 0
  const add = (day: number, lines: string[]) => byDay.set(day, [...(byDay.get(day) ?? []), ...lines])
  // Without a row of two dates there is nothing to do here.
  if (!table.some((r) => r.filter((c) => c && bare(c, dates) !== null).length > 1)) return null
  for (const r of table) {
    const cells = r.map((c) => c.trim()), filled = cells.flatMap((c, col) => (c ? [{ c, col, day: bare(c, dates) }] : [])), of = filled.filter((f) => f.day !== null)
    if (!filled.length) continue
    if (of.length > 1 && filled.every((f) => f.day !== null || f.col === 0 || WEEKLY.test(f.c))) {
      for (const f of filled) if (f.day === null && f.col) names[f.col] = f.c
      // One week, left to right, and the weekday names agree with the dates.
      if (of.some((f, i) => (i > 0 && f.day! <= of[i - 1].day!) || f.day! - of[0].day! > 6 || [COLUMN.test(names[f.col] ?? '') ? names[f.col] : '', LINE.exec(f.c)?.[0]].some((n) => n && dayIn(n) !== weekday(f.day!)) || byDay.has(f.day!))) return null
      week = of.map((f) => ({ col: f.col, day: f.day! }))
      for (const w of week) add(w.day, [])
      continue
    }
    if (filled.filter((f) => COLUMN.test(f.c)).length > 1 && filled.every((f) => COLUMN.test(f.c) || f.col === 0 || !week.length)) { names = cells.map((c) => (COLUMN.test(c) ? c : '')); continue }
    if (!week.length) {
      if (filled.length > 1) return null // other column names: a sheet
      const line = kept(filled.map((f) => f.c).join(' '))
      if (line !== null) notes.push(line)
      continue
    }
    const named = week.some((w) => w.col === 0) ? '' : cells[0] ?? '', label = /^(?:week|wk)?[ .#]*\d{0,2}$/i.test(named) ? '' : named.replace(/\s+/g, ' ').replace(/:$/, '')
    let placed = false
    for (const f of filled) {
      const at = week.find((w) => w.col === f.col)
      if (!at && f.col === 0) continue
      // A column with no date over it holds work for the week.
      const head = at ? label : names[f.col] ?? '', lines = linesIn(f.c).map((l) => kept(head ? `${head}: ${l}` : l))
      if (lines.includes(null)) return null
      add((at ?? week[0]).day, at ? (lines as string[]) : lines.map((l) => `${l} (this week)`))
      placed = true; boxes++
    }
    if (!placed && label) add(week[0].day, [`${label} (this week)`])
  }
  if (boxes < 2) return null
  return [...notes, ...[...byDay].flatMap(([day, lines]) => (lines.length ? [isoOf(day), ...lines] : []))].join('\n')
}

/** "WEEK 17 - Jan 11-15" above a row of weekday names: the row of dates that is not there. */
function titled(table: string[][], dates: Dates): string[][] {
  const top = table.findIndex((r) => r.filter((c) => COLUMN.test(c.trim())).length > 2), head = table[top]?.map((c) => c.trim())
  if (top < 0 || !head.every((c) => !c || COLUMN.test(c)) || table.slice(top + 1).some((r) => r.some((c) => heading(tidy(linesIn(c)[0] ?? ''), dates)))) return table
  const weekIn = (r: string[]) => { const line = r.join(' ').trim(), w = line && line.length <= 100 ? weekOf(line, dates) : null; return w && (w.range || /^(?:week|wk)\b/i.test(line)) ? [w] : [] }, weeks = table.slice(0, top).flatMap(weekIn)
  // More weeks below, each with its own grid: which work is whose is not known here.
  if (weeks.length !== 1 || table.slice(top + 1).some((r) => r.filter((c) => c.trim()).length === 1 && weekIn(r).length)) return table
  return [...table.slice(0, top + 1), head.map((c) => (c ? isoOf(weeks[0].monday + dayIn(c)) : '')), ...table.slice(top + 1)]
}

/** A grid whose boxes start with their own date: a week in each row, the same weekday down each column. */
function dated(table: string[][], dates: Dates): string | null {
  const boxes = table.flatMap((r, row) => r.flatMap((c, col) => {
    const [first = '', ...more] = linesIn(c), at = heading(tidy(first), dates)
    return at?.days.length === 1 ? [{ row, col, day: at.days[0], lines: [at.rest, ...more].filter(Boolean) }] : []
  }))
  const columns = new Set(boxes.map((b) => b.col)), used = [...new Set(boxes.map((b) => b.row))]
  if (columns.size < 2 || used.length < 2 || boxes.length > 500) return null // a school year has about 200 classes
  const taken = new Set(boxes.map((b) => `${b.row} ${b.col}`))
  // A column of bare dates is a sheet's date column: here most boxes hold the class too.
  if ([...columns].some((col) => { const all = boxes.filter((b) => b.col === col); return all.filter((b) => b.lines.length).length * 2 <= all.length || new Set(all.map((b) => weekday(b.day))).size > 1 })) return null
  let last = -Infinity
  for (const row of used) {
    const week = boxes.filter((b) => b.row === row)
    if (mondayOf(week[0].day) <= last || week.some((b, i) => mondayOf(b.day) !== mondayOf(week[0].day) || (i > 0 && b.day <= week[i - 1].day))) return null
    last = mondayOf(week[0].day)
  }
  const notes: string[] = []
  for (const [row, r] of table.entries()) {
    // The row of names above the first week: a date column holds its weekday or nothing.
    if (row < used[0] && r.filter((c) => c.trim()).length > 1 && [...columns].some((col) => r[col]?.trim() && !(COLUMN.test(r[col].trim()) && dayIn(r[col].trim()) === weekday(boxes.find((b) => b.col === col)!.day)))) return null
    for (const [col, cell] of r.entries()) {
      if (!cell.trim() || taken.has(`${row} ${col}`)) continue
      // Beside the dates there is only the week's number; a note with no date goes above all classes, never under a neighbour's date.
      if (row >= used[0] && !columns.has(col) && !(col === 0 && /^(?:week|wk)?[ .#]*\d{0,2}$/i.test(cell.trim()))) return null
      if (row >= used[0] && loose(cell)) return null
      if (columns.has(col) || row < used[0]) notes.push(...linesIn(cell).map(kept).filter((l) => l !== null))
    }
  }
  const out = boxes.flatMap((b) => { const lines = b.lines.map(kept); return lines.includes(null) ? [null] : [isoOf(b.day), ...lines] })
  return out.includes(null) ? null : [...notes, ...out].join('\n')
}

const MONTH = /^(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)(?:uary|ruary|ch|il|ust|ember|ober)?\.?(?: (20\d\d))?$/i
const NAMED = /^(sun|mon|tue|wed|thu|fri|sat)(?:s|r|rs|nes|ur)?(?:day)?\.?$/i

/** A month calendar: weekday names on top, and boxes that start with the number of the day. */
function calendar(table: string[][], dates: Dates): string | null {
  const notes: string[] = [], months: { month: number; year?: string; boxes: { date: number; add: number; row: number; lines: string[] }[] }[] = []
  let adds: (number | undefined)[] = [], names = ''
  if (!table.some((r) => r.filter((c) => NAMED.test(c.trim())).length >= 5)) return null
  for (const [row, r] of table.entries()) {
    const cells = r.map((c) => c.trim()), filled = cells.filter(Boolean), title = filled.length === 1 ? MONTH.exec(filled[0].replace(/^[^\d]{0,40}(?: [-–]|:) (?=[a-z]+\.? 20\d\d$)/i, '')) : null
    if (title) { months.push({ month: 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(title[1].slice(0, 3).toLowerCase()) / 3 + 1, year: title[2], boxes: [] }); continue }
    if (filled.filter((c) => NAMED.test(c)).length >= 5) {
      if (names && names !== cells.join()) return null
      names = cells.join(); adds = cells.map((c) => (NAMED.test(c) ? (dayIn(c) + 1) % 7 : undefined)) // days after Sunday
      continue
    }
    for (const [col, cell] of cells.entries()) {
      const [first = '', ...more] = linesIn(cell), m = /^(\d{1,2})(?:$|\s+(.*))/.exec(first), add = adds[col]
      if (!cell) continue
      if (m && add !== undefined && months.length) months.at(-1)!.boxes.push({ date: +m[1], add, row, lines: [m[2] ?? '', ...more].filter(Boolean) })
      else if (m || loose(cell) || (names && add === undefined)) return null
      else notes.push(...linesIn(cell).map(kept).filter((l) => l !== null))
    }
  }
  const out: string[] = [], now = Number(isoOf(dates.mid).slice(0, 4))
  let last = -Infinity, count = 0
  for (const { month, year, boxes } of months) {
    // The year is the one in which every number falls on the weekday of its column.
    const fits = (year ? [Number(year)] : [now - 1, now, now + 1]).flatMap((y) => {
      const days = boxes.map((b) => dayOf(`${y}-${String(month).padStart(2, '0')}-${String(b.date).padStart(2, '0')}`))
      return days.every((d, i) => Number.isFinite(d) && Number(isoOf(d).slice(5, 7)) === month && (weekday(d) + 1) % 7 === boxes[i].add) ? [days] : []
    }).sort((a, b) => Math.abs(a[0] - dates.mid) - Math.abs(b[0] - dates.mid))
    if (!boxes.length || !fits.length) return null
    for (const [i, b] of boxes.entries()) {
      const day = fits[0][i], before = boxes[i - 1]
      // A week to a row, one after the other.
      if (day <= last || (before && day - b.add !== fits[0][i - 1] - before.add + (b.row - before.row) * 7)) return null
      last = day; count++
      const lines = b.lines.map(kept)
      if (lines.includes(null)) return null
      if (lines.length) out.push(isoOf(day), ...(lines as string[]))
    }
  }
  return count >= 5 && out.length ? [...notes, ...out].join('\n') : null
}

/** A column or row that holds work for a week. */
const WEEKLY = /^(?:home ?work|hw\b|notes?\b|reminders?\b|assignments?\b|assessments?\b|due\b|tests?\b|quiz)/i

/** One row for each week and one column for each weekday. */
function grid(table: string[][], tab: boolean, dates: Dates): string | null {
  const top = table.findIndex((r) => r.filter((c) => COLUMN.test(c.trim())).length > 1)
  // A Sunday column is another kind of week.
  if (top < 0 || table[top].some((c) => /^sun(?:day)?$/i.test(c.trim()))) return null
  const head = table[top].map((c) => c.trim()), out: string[] = []
  for (const r of table.slice(0, top)) {
    const line = kept(r.filter((c) => c.trim()).join(' '))
    if (line === null) return null
    out.push(line)
  }
  const columns = head.flatMap((h, i) => (COLUMN.test(h) ? [{ i, add: dayIn(h) }] : [])).sort((a, b) => a.add - b.add)
  const first = Math.min(...columns.map((c) => c.i))
  if (first === 0 || (!tab && !head.slice(0, first).every((h) => LABELS.test(h)))) return null
  let last = -Infinity, monday = 0, opening = 0, found = false
  for (const r of table.slice(top + 1)) {
    const cells = columns.map((c) => ({ ...c, lines: linesIn(r[c.i]) })).filter((c) => c.lines.length)
    // The date can stand behind a column with the week's number.
    const week = weekOf(r.slice(0, first).filter((_, i) => !WEEKLY.test(head[i])).join(' | ').replace(/\s+/g, ' ').slice(0, 100), dates), label = r[0]?.trim().replace(/:$/, '') ?? ''
    // A "Homework" or "Notes" row under its week: a box for each day, or one box for the whole week.
    if (!week && found && WEEKLY.test(label)) {
      const each = cells.length > 1, all = (each ? cells : [{ add: 0, lines: cells[0]?.lines ?? [] }]).map((c) => ({ day: each ? monday + c.add : opening, lines: (c.lines.length ? c.lines.map((l) => `${label}: ${l}`) : [label]).map(kept) }))
      if (all.some((a) => a.lines.includes(null))) return null
      out.push(...all.flatMap((a) => [isoOf(a.day), ...a.lines.map((l) => (each ? l! : `${l} (this week)`))]))
      continue
    }
    // A topic or unit column goes with the first class; so does work for the whole week, marked as that.
    const topic: string[] = [], work: string[] = []
    if (week?.rest) (loose(week.rest) ? work : topic).push(week.rest)
    for (let i = 1; i < r.length; i++) {
      if (columns.some((c) => c.i === i) || !r[i]?.trim()) continue
      const text = `${head[i] ? `${head[i]}: ` : ''}${r[i].trim().replace(/\s+/g, ' ')}`
      if (WEEKLY.test(head[i] ?? '') || loose(r[i])) work.push(text)
      else if (i > first) topic.push(text)
    }
    if (!cells.length && !(week && work.length)) continue
    if (!week || week.monday <= last) return null
    last = monday = week.monday
    opening = monday + (cells[0]?.add ?? 0)
    for (const [n, { add, lines }] of cells.entries()) {
      const own = heading(tidy(lines[0]), dates)
      if (own && (!own.rest || own.days[0] === monday + add)) return null // the cells have their own dates
      const all = [...(n ? [] : topic), ...lines].map(kept)
      if (all.includes(null)) return null
      out.push(isoOf(monday + add), ...(all as string[]))
      found = true
    }
    if (work.length) {
      const all = work.map(kept)
      if (all.includes(null)) return null
      out.push(isoOf(opening), ...all.map((l) => `${l} (this week)`))
      found = true
    }
  }
  return found ? out.join('\n') : null
}

/** Newest week first, and in each week the days go backwards too: turned round. One day a week shows no direction. */
function turnedRound(lines: string[]): string[] | null {
  const blocks: string[][][] = [], head: string[] = []
  for (const line of lines) {
    const t = tidy(line), block = blocks.at(-1)
    if (/^(?:week|wk)\b/i.test(t)) blocks.push([[line]])
    else if (!block) head.push(line)
    else if (LINE.test(t)) block.push([line])
    else block.at(-1)!.push(line)
  }
  const day = (chunk: string[]) => dayIn(tidy(chunk[0]))
  if (blocks.length < 2 || blocks.some((b) => b.length < 3 || b.slice(2).some((c, i) => day(c) >= day(b[i + 1])))) return null
  return [...head, ...blocks.reverse().flatMap(([title, ...chunks]) => [...title, ...chunks.reverse().flat()])]
}

/** A week heading, and below it a line for each weekday. */
function list(plain: string[], dates: Dates): string | null {
  const out: string[] = []
  let monday: number | null = null, started = false, last = -1, waiting: string[] = [], found = false, names: string[] = []
  for (const raw of plain) {
    // "Day | Activities | Homework": the names of the columns.
    if (/^days?\s*(?:\t|,)/i.test(raw) && started && last < 0) { names = raw.split('\t').map(tidy); continue }
    const line = tidy(raw), named = LINE.exec(line), after = named ? line.slice(named[0].length) : ''
    // "Friday we have a quiz" is a sentence; "Mon:", "Wed. Lab" and "Tuesday - Quiz 3" open a day.
    // "Monday/Tuesday: lab" and a Sunday: no single day to give.
    if ((named && /^ ?(?:[/&]|(?:and|to|[-–,]) ?(?:mon|tue|wed|thu|fri))/i.test(after)) || /^sun(?:day)?\b ?(?:$|[:,(–—-])/i.test(line)) return null
    if (named && heading(line)) return null // "Monday, Jan 11": a plan with its own dates
    if (named && (/^\s*(?:$|[:,(–—-])|^\s+(?=[\p{Lu}\d])/u.test(after) || raw.includes('\t'))) {
      const add = dayIn(named[1])
      if (monday === null || add <= last || waiting.some(loose)) return null
      last = add; found = true
      const day = monday + add, content = after.replace(/^[\s:,.–—-]+/, ''), own = content.length < 100 ? heading(content.replace(/^\(|\)/g, ''), dates) : null
      if (own && !own.rest && own.days[0] !== day) return null
      if (HOURS.test(content)) return null // "Mon: 3-4" is office hours, not a class
      const first = own && !own.rest ? '' : kept(content)
      if (first === null) return null
      // Each cell is its own line, and the homework column keeps its name.
      const cells = first && /\t.*\S.*\t/.test(raw) ? raw.split('\t').map((c, i) => { const cell = tidy(c); return cell && i && /^(?:homework|hw|home learning|due)\b/i.test(names[i] ?? '') && !/^(?:homework|hw)\b/i.test(cell) ? `HW: ${cell}` : cell }).slice(1).filter(Boolean) : []
      out.push(isoOf(day), ...waiting, ...(cells.length > 1 ? cells : first ? [first] : []))
      waiting = []
      continue
    }
    const short = line.length <= 100, titled = short && /^(?:week|wk)\b/i.test(line), at = short ? heading(ranges(line)) : null
    const week = titled || at ? weekOf(line, dates) : null
    // "Week 3: Jan 11" is a heading; in "Week 2 notebook check Jan 20" the date is not the week's.
    if (week && titled && !heading(ranges(line.replace(TITLE, '')))) return null
    // A heading says "week", or is a range and nothing else.
    if (titled || (week?.range && !week.rest)) {
      if (waiting.some(loose) || (week && monday !== null && week.monday <= monday)) return null
      // "Week 4", or a weekend date: every day under it is unsure. "Week at a glance" is only words.
      if (week || /\d/.test(line)) {
        monday = week?.monday ?? null; started = true; last = -1; waiting = week?.rest ? [week.rest] : []
        continue
      }
    }
    const text = kept(raw)
    if (text === null || (at && !/^\s*[*•●○-]/.test(raw))) return null // a plan with its own dates
    // Above the first day of a week, a line belongs to that week and not to the Friday before.
    if (started && last < 0) { if (line) waiting.push(text) } else out.push(text)
  }
  return found && !waiting.some(loose) ? out.join('\n') : null
}

/** A month, and under it lines or rows that begin with the number of the day: "11 - Intro". */
function numbered(lines: string[], dates: Dates): string | null {
  const out: string[] = [], now = Number(isoOf(dates.mid).slice(0, 4))
  let month = 0, year: string | undefined, last = -Infinity, count = 0
  if (!lines.some((l) => MONTH.test(l.trim()))) return null
  for (const raw of lines) {
    const title = MONTH.exec(raw.trim())
    if (title) { month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(title[1].slice(0, 3).toLowerCase()) / 3 + 1; year = title[2]; continue }
    const m = month ? /^ *(\d{1,2}) ?(?:\t|[-–:] )(.*)$/.exec(raw) : null
    if (!m) {
      const line = kept(raw)
      if (line === null) return null
      out.push(line)
      continue
    }
    const days = (year ? [Number(year)] : [now - 1, now, now + 1]).map((y) => dayOf(`${y}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`))
      .filter((d) => Number.isFinite(d) && Number(isoOf(d).slice(8)) === +m[1]).sort((a, b) => Math.abs(a - dates.mid) - Math.abs(b - dates.mid))
    const day = days[0], content = kept(m[2].trim())
    // They run on: forwards, on school days, never more than a week apart.
    if (day === undefined || weekday(day) > 4 || day <= last || (count > 0 && day - last > 7) || content === null) return null
    last = day; count++
    out.push(isoOf(day), content)
  }
  return count >= 3 ? out.join('\n') : null
}

/** A weekday name in a cell of its own, also with its date or other lines under it. */
function weekdayOf(cell: string): number | undefined {
  for (const l of linesIn(cell)) {
    const named = /^(mon|tue|wed|thu|fri|sat|sun)(?:s|r|rs|nes|ur)?(?:day)?\b\.?/i.exec(l)
    if (named && !/\p{L}/u.test(l.slice(named[0].length).replace(ANY, '').replace(/\bday ?\d+/i, ''))) return dayIn(named[1])
  }
}

/** A grid of days that was not placed: the reader would put a week of it on one day. A dated plan with a small timetable in it is none. */
function lost(table: string[][], dates: Dates): boolean {
  const dated = table.map((r) => r.filter((c) => linesIn(c).some((l) => bare(l, dates) !== null)).length)
  // Rows of dates one after the other are a sheet's date columns, not a grid.
  const rowsOfDates = dated.filter((n, i) => n > 2 && !(dated[i - 1] > 1) && !(dated[i + 1] > 1)).length
  const names = table.some((r) => new Set(r.map(weekdayOf).filter((d) => d !== undefined)).size > 2)
  const apart = table.filter((r) => r.length === 1 && !MONTH.test(r[0].trim()) && heading(tidy(r[0]), dates)?.days.length === 1).length
  // A date column or three, one class under the other: a sheet, whatever its dates are called.
  const alone = table.map((r) => r.some((c) => linesIn(c).length === 1 && bare(c, dates) !== null))
  const sheet = alone.filter((a, i) => a && (alone[i - 1] || alone[i + 1])).length > alone.filter(Boolean).length / 2 && alone.filter(Boolean).length > 2
  // Weeks with their date first, under weekday names, two names being enough.
  const top = table.findIndex((r) => !NAMED.test(r[0]?.trim() ?? '') && r.filter((c) => NAMED.test(c.trim())).length > 1)
  const weekly = top >= 0 && table.slice(top + 1).filter((r) => heading(tidy(r[0] ?? '')) && r.some((c, i) => i && NAMED.test(table[top][i]?.trim() ?? '') && c.trim())).length > 1
  return weekly || (!sheet && apart < 3 && (names || rowsOfDates * 2 > dated.filter((n) => n > 2).length))
}

/** Placed, but more than a third of the weeks have everything on one day although the grid has work in three or more columns. */
function lumped(table: string[][], out: string): boolean {
  const columns = new Set(table.flatMap((r) => r.flatMap((c, i) => (r.length > 1 && i && linesIn(c).some((l) => weekdayOf(l) === undefined && /\p{L}/u.test(l.replace(ANY, ''))) ? [i] : []))))
  if (columns.size < 3) return false
  const weeks = new Map<number, Set<string>>()
  let day = ''
  const lines = new Map<number, number>()
  for (const line of out.split('\n')) {
    if (/^20\d\d-\d\d-\d\d$/.test(line)) day = line
    else if (day && line.trim()) { const monday = mondayOf(dayOf(day)); weeks.set(monday, (weeks.get(monday) ?? new Set()).add(day)); lines.set(monday, (lines.get(monday) ?? 0) + 1) }
  }
  // One box of a line or two is a quiet week, not a week's work on one day.
  return [...weeks].filter(([monday, d]) => d.size === 1 && lines.get(monday)! > 2).length * 3 > weeks.size
}

/** `plain`: what plainDates made of the plan. `dayFirst`: whether it writes 9 March as 9/3. */
export function spellWeeks(plain: string, dayFirst: boolean): string {
  const tab = plain.includes('\t'), table = rows(plain, tab)
  // The plan's own school year, which the weekday of a date depends on. A date counts near the start of a line or cell; a numeric one further in only when that is short.
  const found = plain.split(/[\n\t",]+/).flatMap((c) => {
    const part = ranges(c.slice(0, 100)).replace(TITLE, '').replace(/^\W+/, ''), m = part.matchAll(ANY).next().value
    return m && m.index <= 30 && (m.index === 0 || m[4] || m[7] || part.length <= 20) ? daysOf(m, { mid: 0, dayFirst }).slice(0, 1) : []
  })
  const dates = { mid: found.length ? middle(plain, found, dayFirst) : 0, dayFirst }
  // Weekdays down the side: turn the table round.
  const turned = () => Array.from({ length: Math.min(60, Math.max(...table.map((r) => r.length))) }, (_, i) => table.map((r) => r[i] ?? ''))
  const grids = (t: string[][]) => calendar(t, dates) ?? under(titled(t, dates), dates) ?? dated(t, dates) ?? grid(t, tab, dates)
  // Above and below a grid a plan with its own dates can stand. It stays as it is, and the grid is read without it.
  const first = table.findIndex((r) => r.length > 1), end = table.findLastIndex((r) => r.length > 1) + 1
  const starts = (from: number, to: number) => { const i = table.slice(from, to).findIndex((r) => !MONTH.test(r[0].trim()) && heading(tidy(r[0]), dates)?.days.length === 1); return i < 0 ? to : from + i }
  const safe = (out: string) => (lumped(table, out) ? '' : out)
  if (first >= 0) {
    const above = starts(0, first), below = starts(end, table.length)
    if (above < first || below < table.length) {
      const read = grids([...table.slice(0, above), ...table.slice(first, below)])
      if (read !== null) return safe([read, ...[...table.slice(above, first), ...table.slice(below)].map((r) => r.join(' '))].join('\n'))
    }
  }
  const placed = grids(table) ?? (table.filter((r) => COLUMN.test(r[0]?.trim() ?? '')).length > 1 ? grid(turned(), tab, dates) : null)
  if (placed !== null) return safe(placed)
  if (lost(table, dates)) return ''
  return numbered(plain.split(/\r?\n/), dates) ?? list(plain.split(/\r?\n/), dates) ?? list(turnedRound(plain.split(/\r?\n/)) ?? [], dates) ?? plain
}
