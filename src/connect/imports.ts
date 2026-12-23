import { Temporal } from '@js-temporal/polyfill'
import { parse } from 'csv-parse/browser/esm/sync'
import ICAL from 'ical.js'

export type Assignment = {
  title: string
  course: string
  dueDate: string
  dueTime: string | null
  timeZone: string | null
  dueAt: string | null
  sources: string[]
  uid?: string // its id in the calendar
}

const message = (error: unknown) => error instanceof Error ? error.message : String(error)
const dateOnly = (date: string) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('Expected YYYY-MM-DD')
  return { dueDate: Temporal.PlainDate.from(date).toString(), dueTime: null, timeZone: null, dueAt: null }
}

function due(event: ICAL.Component, zone: string) {
  const property = event.getFirstProperty('due') ?? event.getFirstProperty('dtstart')
  if (!property) throw new Error('Missing due date')
  // Validate the original value before ical.js can normalize an impossible date.
  const raw = String(property.toJSON()[3])
  if (property.type === 'date') return dateOnly(raw)
  const timeZone = raw.endsWith('Z') ? 'UTC' : String(property.getParameter('tzid') || zone)
  const local = Temporal.PlainDateTime.from(raw.replace(/Z$/, ''))
  const embedded = event.getTimeZoneByID(timeZone)
  let dueAt: string
  if (embedded && !raw.endsWith('Z')) {
    const time = ICAL.Time.fromDateTimeString(raw)
    time.zone = embedded
    dueAt = time.toJSDate().toISOString()
  } else {
    dueAt = local.toZonedDateTime(timeZone, { disambiguation: 'reject' }).toInstant()
      .toString({ smallestUnit: 'millisecond' })
  }
  return { dueDate: local.toPlainDate().toString(), dueTime: local.toPlainTime().toString(), timeZone, dueAt }
}

export function parseSchoology(text: string, defaultZone = 'UTC') {
  const deadlines: Assignment[] = []
  const errors: string[] = []
  try {
    // Parse each event separately so a malformed content line cannot discard its neighbors.
    const blocks = /^BEGIN:VEVENT\r?$[\s\S]*?^END:VEVENT\r?$/gim
    // Without the text after the last end, a file full of events that never end is looked through once, not once per event.
    const last = text.toUpperCase().lastIndexOf('END:VEVENT') + 'END:VEVENT\r'.length, body = text.slice(0, last), rest = text.slice(last)
    const calendar = ICAL.Component.fromString(body.replace(blocks, '') + rest)
    if (calendar.name !== 'vcalendar') throw new Error('Expected VCALENDAR')
    const zone = String(calendar.getFirstPropertyValue('x-wr-timezone') || defaultZone)
    const latest = new Map<string, { event: ICAL.Component; sequence: number; stamp: string }>()
    for (const [index, block] of (body.match(blocks) ?? []).entries()) {
      try {
        const event = ICAL.Component.fromString(block)
        calendar.addSubcomponent(event)
        const uid = String(event.getFirstPropertyValue('uid') ?? '').trim()
        if (!uid) throw new Error('Missing UID')
        const sequence = Number(event.getFirstPropertyValue('sequence') ?? 0)
        if (!Number.isInteger(sequence) || sequence < 0) throw new Error('Invalid sequence')
        const stamp = String(event.getFirstPropertyValue('last-modified') ?? event.getFirstPropertyValue('dtstamp') ?? '')
        const old = latest.get(uid)
        if (!old || sequence > old.sequence || (sequence === old.sequence && stamp >= old.stamp))
          latest.set(uid, { event, sequence, stamp })
      } catch (error) {
        errors.push('Event ' + (index + 1) + ': ' + message(error))
      }
    }
    for (const [uid, { event }] of latest) {
      if (event.getFirstPropertyValue('status') === 'CANCELLED' || calendar.getFirstPropertyValue('method') === 'CANCEL') continue
      try {
        const summary = String(event.getFirstPropertyValue('summary') ?? '').trim()
        const prefix = /^\[([^\]]+)\]\s*/.exec(summary)
        const course = String(event.getFirstPropertyValue('x-course') ?? event.getFirstPropertyValue('categories') ?? prefix?.[1] ?? '').trim()
        const title = summary.slice(prefix?.[0].length ?? 0).trim()
        if (!title) throw new Error('Missing title')
        // Without a course the title stands in: it may name one, and if not the student chooses.
        deadlines.push({ uid, title, course: course || title, ...due(event, zone), sources: ['Schoology'] })
      } catch (error) {
        errors.push(uid + ': ' + message(error))
      }
    }
  } catch (error) {
    errors.push('Calendar: ' + message(error))
  }
  return { deadlines, errors }
}

// Mock PowerSchool format. No official student export is assumed.
export function parsePowerSchool(text: string) {
  const courses: { course: string; grade: number | null }[] = []
  const tasks: Assignment[] = []
  const errors: string[] = []
  try {
    const [headers = [], ...rows] = parse(text, {
      bom: true, trim: true, skip_empty_lines: true, relax_column_count: true,
    })
    for (const name of ['Course', 'Grade']) if (!headers.includes(name)) errors.push('Missing column: ' + name)
    if (errors.length) return { courses, tasks, errors }
    for (const [i, row] of rows.entries()) {
      try {
        if (row.length !== headers.length) throw new Error('Wrong column count')
        const field = (name: string) => row[headers.indexOf(name)]?.trim() ?? ''
        const course = field('Course')
        const grade = field('Grade') === '' ? null : Number(field('Grade'))
        if (!course || (grade !== null && !Number.isFinite(grade))) throw new Error('Invalid course or grade')
        courses.push({ course, grade })
        const title = field('Assignment')
        if (title) tasks.push({ title, course, ...dateOnly(field('DueDate')), sources: ['PowerSchool'] })
      } catch (error) {
        errors.push('Row ' + (i + 2) + ': ' + message(error))
      }
    }
  } catch (error) {
    errors.push('CSV: ' + message(error))
  }
  return { courses, tasks, errors }
}

export function mergeTasks(...lists: (readonly Assignment[])[]) {
  const merged = new Map<string, Assignment>()
  for (const list of lists) for (const task of list) {
    const key = JSON.stringify([task.course, task.title, task.dueDate].map(s => s.trim().toLowerCase()))
    const old = merged.get(key)
    const sources = [...new Set([...(old?.sources ?? []), ...task.sources])]
    merged.set(key, { ...(old?.dueAt ? old : task), sources })
  }
  return [...merged.values()]
}
