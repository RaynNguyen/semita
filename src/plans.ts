import { dayOf, isoOf } from './data'

// A teacher's daily plan: code cuts it into numbered lines, the model only says which lines are work, and code reads the dates from those lines.

export type PlanDay = { day: number; next: number | null; lines: string[] } // day 0 = this Monday; `next` = the class after it
export type Plan = { top: string[]; days: PlanDay[]; two: boolean; second: boolean; blocks: string[] } // `two`: lessons have a date for each of two blocks
export type PlanItem = { kind: 'homework' | 'test' | 'project'; title: string; day: number; quote: string; check?: true } // `check`: the model did not name it, or its date is a guess

const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?'
const WDAY = '(?:mon|tues?|wed(?:s|nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\b'
const ONE = `(?:(20\\d\\d)-(\\d\\d)-(\\d\\d)|${MON} (\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MON}|(\\d{1,2})/(\\d{1,2}))(?:st|nd|rd|th)?(?:(?:,? |/)20\\d\\d)?(?!\\d)`
const DATE = `(?:${WDAY}\\.?,? +)?${ONE}(?: ?(?:/|-|–|&|and|to) ?(?:${WDAY}\\.?,? +)?(?:${MON} )?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?: ${MON})?)?`
const HEAD = new RegExp(`^${DATE}(?=$|[ :.,(–-])`, 'i'), ANY = new RegExp(`(?<![\\d/.-])${DATE}`, 'gi'), WEEKDAY = new RegExp(`\\b${WDAY}`, 'gi')
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const monthOf = (word: string) => months.indexOf(word.toLowerCase().slice(0, 3)) + 1
const weekday = (day: number) => ((day % 7) + 7) % 7

/** The day number of a month and day, in the year that puts it closest to today. */
function near(month: number, date: number): number | null {
  const year = Number(isoOf(0).slice(0, 4))
  const days = [year - 1, year, year + 1].flatMap((y) => {
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`, t = new Date(iso + 'T00:00:00Z')
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(iso) ? [dayOf(iso)] : []
  })
  return days.sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? null
}

/** One or two days from a match of DATE: "Tue 8 Sep", "Dec 8/9", "Nov 30/Dec 1". */
function daysOf([, , m0, d0, mon, d1, d2, mon2, sm, sd, monB, dB, monC]: RegExpMatchArray): number[] {
  // shortcut: 5/1 is read as May 1; only 15/1 is read the other way round, until a school that writes the day first asks.
  const [month, date] = m0 ? [Number(m0), Number(d0)] : mon ? [monthOf(mon), Number(d1)] : mon2 ? [monthOf(mon2), Number(d2)] : Number(sm) > 12 ? [Number(sd), Number(sm)] : [Number(sm), Number(sd)]
  const first = near(month, date)
  if (first === null) return []
  const other = dB ? near(monB ? monthOf(monB) : monC ? monthOf(monC) : month, Number(dB)) : null
  return other !== null && other > first && other - first < 8 ? [first, other] : [first]
}

/** The date a line starts with, and what follows it. */
function heading(line: string): { days: number[]; rest: string; mark: boolean } | null {
  const m = HEAD.exec(line), days = m ? daysOf(m) : []
  if (!m || !days.length) return null
  const after = line.slice(m[0].length)
  return { days, rest: after.replace(/^[\s:.,–-]+/, ''), mark: /^\s*[:–-]/.test(after) }
}

/** No email address or teacher's name leaves the page. */
const tidy = (s: string) => s.replace(/https?:\/\/\S+|\S+@\S+\.\w+/g, '').replace(/[\uFEFF\u200B]|\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/^[\s*•●○▪■◦⬇–-]+/, '')
  .replace(/\b(?:Ms|Mr|Mrs|Mx|Dr|Prof)\b\.? ?\p{Lu}[\p{L}-]*(?:['’]s)?/gu, 'the teacher').replace(/\s+/g, ' ').trim()
const filler = /^(?:\d{1,3}[A-Z]?|class|date|description|homework.{0,20}|n\/?a|none|-|the teacher.{0,10}|from day 1:?|past classes.{0,3})$/i
const EXAM = /\b(?:test(?! (?:tiles?|tubes?|strips?|runs?|drive))|quiz(?!-)|exam|midterm|assessment)\b/i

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

function sheet(text: string, tab: boolean, block: string): Plan | null {
  const all = rows(text, tab), dated = (c = '') => { const h = heading(tidy(c)); return h && h.rest.length < 12 ? h : null }
  const counts = new Map<number, number>()
  for (const r of all) r.forEach((c, i) => { if (dated(c)) counts.set(i, (counts.get(i) ?? 0) + 1) })
  const cols = [...counts].filter(([, n]) => n >= 3 && n >= Math.max(...counts.values()) / 2).map(([i]) => i).sort((a, b) => a - b)
  if (!cols.length) return null
  const from = all.findIndex((r) => cols.some((c) => dated(r[c]))), above = all.slice(0, from).findLastIndex((r) => cols.some((c) => tidy(r[c] ?? '')))
  const top = above < 0 ? from - 1 : above, head = (all[top] ?? []).map(tidy) // other rows can stand between the names and the first date
  const blocks = cols.length > 1 ? cols.map((c, i) => head[c] || `Date ${i + 1}`) : []
  const col = cols[Math.max(0, blocks.indexOf(block))]
  // "Homework due: Lesson 21" means the date of row 21.
  const number = head.findIndex((h, i) => /^(lesson|class|day|no\.?|#)$/i.test(h) && all.slice(from).every((r) => !dated(r[col]) || /^\s*\d*\s*$/.test(r[i] ?? '')))
  const lessonDay = (n: string) => { const r = all.find((x) => x[number]?.trim() === n), at = r && dated(r[col]); return at ? at.days[0] : null }
  const days = all.slice(top + 1).flatMap((r, row) => {
    const at = dated(r[col]), early = top + 1 + row < from; if (!at && !early) return []
    const lines: string[] = []
    let given: number | null = null
    r.forEach((c, i) => {
      // Of two columns with one name, the later is the work given that day.
      if (cols.includes(i) || i === number || (head[i] && head.lastIndexOf(head[i]) > i)) return
      const cell = c.split('\n').map(tidy).filter((l) => l && !filler.test(l)), due = /^lesson (\d+)$/i.exec(cell.join(' '))
      if (due) { const day = lessonDay(due[1]); if (day !== null && lines.at(-1)?.startsWith('HW')) { given = day; lines.push(`${lines.pop()} (due ${short(day).slice(4)})`) } return }
      const name = /homework|\bhw\b/i.test(head[i] ?? '') ? 'HW' : (head[i] ?? '').split(' ').slice(0, 2).join(' ')
      cell.forEach((l, n) => lines.push(n || !name ? l : `${name}: ${l}`))
    })
    return at ? [{ days: at.days, lines }] : given !== null ? [{ days: [given], lines }] : []
  })
  // A document with commas in it also has lines that start with dates, but nothing beside them.
  return days.filter((d) => d.lines.length).length > days.length / 2 ? finish([], days, blocks, false) : null
}

const finish = (top: string[], days: { days: number[]; lines: string[] }[], blocks: string[], second: boolean): Plan => {
  const byDay = new Map<number, string[]>()
  for (const { days: d, lines } of days) {
    const day = d[second ? d.length - 1 : 0], old = byDay.get(day) ?? []
    // Many plans show this week again in the full list below it.
    byDay.set(day, [...old, ...lines.filter((l) => l === '--' ? old.at(-1) !== '--' : !old.includes(l))])
  }
  // A line every class has, like "Read for 20 minutes daily", says nothing about one of them.
  const often = new Map<string, number>()
  for (const lines of byDay.values()) for (const l of new Set(lines)) often.set(l, (often.get(l) ?? 0) + 1)
  const list = [...byDay].map(([day, lines]) => ({ day, lines: lines.filter((l) => l === '--' || EXAM.test(l) || often.get(l)! < 4) })).sort((a, b) => a.day - b.day)
  return { top, blocks, second, two: days.filter((d) => d.days.length > 1).length > days.length / 3, days: list.map((d, i) => ({ ...d, next: list[i + 1]?.day ?? null })) }
}

/** Cuts a plan into its days, or null if it holds no dates. `block` is a date column of a sheet, or "2" for the second date of "Dec 8/9". */
export function readPlan(text: string, block = ''): Plan | null {
  const table = sheet(text, true, block) ?? sheet(text, false, block)
  if (table) return table
  const top: string[] = [], days: { days: number[]; lines: string[] }[] = []
  for (const raw of text.split(/\r?\n/)) for (const [i, cell] of raw.split('\t').entries()) {
    const line = tidy(cell); if (!line) continue
    const at = heading(line)
    // "Dec 8 is the test" is a sentence, "Tue 8 Dec: Review" opens a day.
    if (at && (!at.rest || (at.mark && !/^\s*[*•●○-]/.test(cell)))) { days.push({ days: at.days, lines: at.rest ? [at.rest] : [] }); continue }
    const into = days.at(-1)?.lines ?? top
    // "(due Thursday)" on its own line belongs to the line above.
    if (line.startsWith('(') && into.length && into.at(-1) !== '--') { into[into.length - 1] += ' ' + line; continue }
    if (i > 0 && days.length && into.length && into.at(-1) !== '--') into.push('--')
    if (!filler.test(line)) into.push(line)
  }
  return days.length ? finish(top, days, [], block === '2') : null
}

const short = (day: number) => { const [, m, d] = isoOf(day).split('-'); return `${WEEK[weekday(day)]} ${Number(m)}/${Number(d)}` }

/** The dates a line writes, with where they stand. A weekday is the next one after the class. */
function datesIn(text: string, from: number, second: boolean) {
  const found = [...text.matchAll(ANY)].flatMap((m) => { const d = daysOf(m); return d.length ? [{ at: m.index, end: m.index + m[0].length, day: d[second ? d.length - 1 : 0] }] : [] })
  const names = [...text.matchAll(WEEKDAY)].filter((m) => !found.some((f) => m.index >= f.at && m.index < f.end))
    .map((m) => ({ at: m.index, end: m.index + m[0].length, day: from + ((WEEK.findIndex((w) => m[0].toLowerCase().startsWith(w.toLowerCase())) - weekday(from) + 6) % 7) + 1 }))
  return [...found, ...names].sort((a, b) => a.at - b.at)
}

export type Brief = { text: string; lines: { text: string; at: PlanDay | null; aside: boolean }[]; days: PlanDay[]; second: boolean; cut: boolean }

/** What the model reads: only the days around now, one number per line. `max` is the longest text the server takes; `cut` says some days did not fit. */
export function brief(plan: Plan, today: number, max: number): Brief {
  const last = plan.days.filter((d) => d.day < today).at(-1)?.day ?? today
  const near = plan.days.filter((d) => d.day >= Math.max(last, today - 7) && d.day <= today + 21)
  const lines: Brief['lines'] = [], out: string[] = [], days: PlanDay[] = []
  let size = 0, cut = false
  const add = (name: string, list: string[], at: PlanDay | null) => {
    const part = [name], own: Brief['lines'] = []
    let aside = false
    for (const l of list) {
      if (l === '--') { aside = true; if (part.at(-1) !== '--') part.push('--'); continue }
      own.push({ text: l, at, aside })
      // A long line with no date and no test in it is a description.
      part.push(`${lines.length + own.length} ${l.slice(0, EXAM.test(l) || /\bdue\b/i.test(l) ? 300 : 110)}`)
    }
    if (part.at(-1) === '--') part.pop()
    const length = part.join('\n').length + 1
    if (size + length > max) { cut = true; return }
    size += length; out.push(...part); lines.push(...own); if (at) days.push(at)
  }
  const dated = plan.top.flatMap((l) => l.split(/;|, (?=[^,]*\d)/)).map((l) => l.trim()).filter((l) => l.match(ANY))
  if (dated.length) add('# Top of the plan', dated, null)
  for (const d of near) add(`# ${short(d.day)}`, d.lines, d)
  return { text: out.join('\n'), lines, days, second: plan.second, cut }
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

/** Turns the model's rows into items. The date and the quote come from the teacher's line, never from the model. */
export function takeLabels(answer: string, { lines, second }: Brief): PlanItem[] {
  const found: PlanItem[] = []
  const add = (item: PlanItem) => {
    // One test on a day is one test, however often the plan names it, and so is one project.
    const same = found.find((x) => x.day === item.day && (x.kind === item.kind ? x.kind === 'test' || x.title === item.title : x.kind !== 'homework' && item.kind !== 'homework') && (x.kind === item.kind || alike(x.title, item.title)))
    if (!same) found.push(item)
  }
  for (const row of answer.split('\n')) {
    const m = /^\s*([TPH])\s*\|\s*(\d{1,3})\s*\|\s*([^|]{2,80}?)\s*(?:\|.*)?$/i.exec(row), line = m && lines[Number(m[2]) - 1]
    if (!m || !line) continue
    const { text, at, aside } = line, kind = /^(?:study|prepare|revise)\b|\bcorrections?\b/i.test(m[3]) ? 'homework' : KINDS[m[1].toUpperCase() as keyof typeof KINDS]
    const own = wordsOf(m[3]), title = own.length && own.filter((w) => text.toLowerCase().includes(w)).length >= own.length / 2 ? m[3] : unnamed(text).slice(0, 80)
    const spot = text.toLowerCase().indexOf(wordsOf(title)[0] ?? ''), dates = datesIn(text, at?.day ?? 0, second)
    // Two dates in a line: the one with "due" after the title, or else the first after it.
    const after = dates.filter((d) => d.at >= spot), named = after.find((d) => /\b(?:due|by)\W*(?:on )?$/i.test(text.slice(0, d.at))) ?? after[0] ?? dates.at(-1)
    // Work in a later cell of a day is for the next class, and so is homework anywhere, unless its column says it is due.
    const later = /\bnext (?:class|lesson|time)\b/i.test(text) || (kind === 'homework' ? !/\bdue\b/i.test(text) : kind === 'project' && aside)
    const day = named?.day ?? (later ? at?.next ?? at?.day : at?.day)
    if (day !== undefined) add({ kind, title, day, quote: text, ...(!named && later && at?.next === null ? { check: true as const } : {}) })
  }
  // A missed test is the worst mistake, so any other line that seems to hold one the model did not name is shown to check.
  for (const { text, at } of lines) {
    if (found.some((x) => x.quote === text) || !EXAM.test(text) || /\b(?:no|not|n['’]t|review|study|prep(?:are)?|corrections?|sign-?up|cancell?ed)\b/i.test(text.slice(0, (EXAM.exec(text)!.index) + 25))) continue
    const day = datesIn(text, at?.day ?? 0, second)[0]?.day ?? at?.day
    if (day !== undefined) add({ kind: 'test', title: unnamed(text).slice(0, 60), day, quote: text, check: true })
  }
  return found.sort((a, b) => a.day - b.day)
}

/** What a class does: its topic column, or the first line of its day. */
export function lessonOf(plan: Plan, day: number): string | null {
  const lines = plan.days.find((d) => d.day === day)?.lines.filter((l) => l !== '--') ?? []
  const topic = lines.findIndex((l) => /^(?:ap )?(?:topics?|class|description|lesson)\b[^:]*: /i.test(l))
  const line = topic >= 0 && /: no quiz/i.test(lines[topic]) ? lines[topic + 1] : lines[Math.max(topic, 0)]
  return line?.replace(topic >= 0 ? /^[^:]{1,20}: / : /^$/, '').slice(0, 90) ?? null
}
