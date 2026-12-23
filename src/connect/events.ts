import { Temporal } from '@js-temporal/polyfill'
import ICAL from 'ical.js'

export type CalendarEvent = { title: string; date: string; start: number; dur: number } // one piece per day, in the student's own time

// A rule such as "every February 30" makes the library look at every day for thousands of years inside one step, so each look is counted there.
let looks = 0, allLooks = 0 // for one event, and for the whole file
const rules = ICAL.RecurIterator.prototype as unknown as { check_contracting_rules(): boolean }, check = rules.check_contracting_rules
rules.check_contracting_rules = function () {
  if (++looks > 30_000 || ++allLooks > 150_000) throw new Error('Repeats too often')
  return check.call(this)
}

/** The times a calendar marks as busy from `from` up to `to` (YYYY-MM-DD). All-day events and ones marked free take no time. */
export function parseEvents(text: string, from: string, to: string, zone = Temporal.Now.timeZoneId()) {
  const calendar = ICAL.Component.fromString(text.replace(/^\uFEFF/, ''))
  const first = Temporal.PlainDate.from(from).toZonedDateTime(zone), last = Temporal.PlainDate.from(to).toZonedDateTime(zone)
  const zones = new Map(calendar.getAllSubcomponents('vtimezone').map((z) => [String(z.getFirstPropertyValue('tzid')), new ICAL.Timezone(z)]))
  const me = `mailto:${calendar.getFirstPropertyValue('x-wr-calname') ?? ''}`.toLowerCase()
  const events: CalendarEvent[] = []
  let skipped = 0
  allLooks = 0

  const instant = (time: ICAL.Time, tzid?: string) => {
    if (time.zone === ICAL.Timezone.utcTimezone) return Temporal.Instant.fromEpochMilliseconds(time.toUnixTime() * 1000)
    const own = tzid ? zones.get(tzid) : undefined
    if (own) { const t = time.clone(); t.zone = own; return Temporal.Instant.fromEpochMilliseconds(t.toUnixTime() * 1000) }
    return Temporal.PlainDateTime.from({ year: time.year, month: time.month, day: time.day, hour: time.hour, minute: time.minute }).toZonedDateTime(tzid ?? zone).toInstant()
  }
  const busy = (c: ICAL.Component) => c.getFirstPropertyValue('status') !== 'CANCELLED' && c.getFirstPropertyValue('transp') !== 'TRANSPARENT' &&
    !c.getAllProperties('attendee').some((a) => String(a.getFirstValue()).toLowerCase() === me && a.getParameter('partstat') === 'DECLINED')
  const add = (component: ICAL.Component, title: string, start: Temporal.Instant, end: Temporal.Instant) => {
    if (!busy(component)) return
    let at = Temporal.Instant.compare(start, first.toInstant()) < 0 ? first : start.toZonedDateTimeISO(zone)
    const stop = Temporal.Instant.compare(end, last.toInstant()) > 0 ? last : end.toZonedDateTimeISO(zone)
    while (Temporal.ZonedDateTime.compare(at, stop) < 0) {
      const midnight = at.toPlainDate().add({ days: 1 }).toZonedDateTime(zone)
      const until = Temporal.ZonedDateTime.compare(midnight, stop) <= 0 ? midnight : stop
      const begin = at.hour * 60 + at.minute
      const clock = until === midnight ? 1440 - begin : until.hour * 60 + until.minute - begin
      // In the hour the clock repeats, the end can read earlier than the start: then count the real minutes.
      const minutes = clock > 0 ? clock : Math.min(1440 - begin, Math.floor(at.until(until).total('minutes')))
      if (minutes > 0) events.push({ title: title.trim() || 'Busy', date: at.toPlainDate().toString(), start: begin, dur: minutes })
      at = until
    }
  }

  const all = calendar.getAllSubcomponents('vevent')
  const id = (c: ICAL.Component) => String(c.getFirstPropertyValue('uid'))
  const changed = all.filter((c) => c.hasProperty('recurrence-id'))
  for (const component of all) {
    try {
      const start = component.getFirstProperty('dtstart')
      if (!start || start.type === 'date') continue
      const tzid = start.getParameter('tzid') as string | undefined
      const event = new ICAL.Event(component, { strictExceptions: true, exceptions: [] })
      const length = event.duration.toSeconds()
      if (!event.isRecurring() || component.hasProperty('recurrence-id')) {
        const begin = instant(event.startDate, tzid)
        add(component, event.summary ?? '', begin, begin.add({ seconds: length }))
        continue
      }
      // An occurrence that was changed or cancelled has its own entry, so the series must leave that time out.
      const own = new Set(changed.filter((c) => id(c) === id(component)).map((c) => {
        const p = c.getFirstProperty('recurrence-id')!
        return instant(p.getFirstValue() as ICAL.Time, p.getParameter('tzid') as string | undefined).epochMilliseconds
      }))
      looks = 0
      const steps = event.iterator()
      const soon = first.epochMilliseconds - length * 1000 - 2 * 86400_000 // two days cover any time zone
      for (let time = steps.next(); time; time = steps.next()) {
        if (Date.UTC(time.year, time.month - 1, time.day) < soon) continue
        const begin = instant(time, tzid)
        if (Temporal.Instant.compare(begin, last.toInstant()) >= 0) break
        if (!own.has(begin.epochMilliseconds)) add(component, event.summary ?? '', begin, begin.add({ seconds: length }))
      }
    } catch { skipped++ }
  }
  return { events, skipped }
}
