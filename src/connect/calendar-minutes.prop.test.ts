import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { parseEvents } from './events'

// The same busy time worked out a second time in plain minutes, with no date library. Zones without clock changes.
const offset = { UTC: 0, 'Asia/Ho_Chi_Minh': 420, 'Asia/Kolkata': 330 }
type Zone = keyof typeof offset
const zone = fc.constantFrom(...Object.keys(offset) as Zone[])
const start0 = Date.UTC(2027, 0, 11) / 60_000 // the window's first day, as a clock reading
const stamp = (min: number) => new Date(min * 60_000).toISOString().replace(/[-:]/g, '').slice(0, 15)
const event = fc.record({
  zone, at: fc.oneof(fc.integer({ min: -2880, max: 12_960 }), fc.integer({ min: -2, max: 9 }).map((d) => d * 1440)),
  long: fc.oneof(fc.integer({ min: 5, max: 4320 }), fc.constantFrom(1440, 2880)),
  repeat: fc.option(fc.record({ freq: fc.constantFrom('DAILY', 'WEEKLY'), gap: fc.integer({ min: 1, max: 3 }), count: fc.integer({ min: 1, max: 5 }) }), { nil: undefined }),
})

test('busy time in the calendar is busy time in Semita, to the minute (PROP-cal-01)', async () => {
  await fc.assert(fc.property(zone, fc.array(event, { minLength: 1, maxLength: 4 }), (mine, list) => {
    const want: string[] = []
    const text = list.map((e, i) => {
      for (let n = 0; n < (e.repeat?.count ?? 1); n++) {
        const begin = e.at + n * (e.repeat ? e.repeat.gap * (e.repeat.freq === 'DAILY' ? 1440 : 10_080) : 0)
        for (let day = 0; day < 7; day++) {
          const from = Math.max(begin, day * 1440), to = Math.min(begin + e.long, (day + 1) * 1440)
          if (to > from) want.push(`e${i} ${day} ${from - day * 1440}+${to - from}`)
        }
      }
      const own = (min: number) => stamp(start0 + min - offset[mine] + offset[e.zone])
      const when = (name: string, min: number) => e.zone === 'UTC' ? `${name}:${own(min)}Z` : `${name};TZID=${e.zone}:${own(min)}`
      return `BEGIN:VEVENT\nUID:e${i}\nSUMMARY:e${i}\n${when('DTSTART', e.at)}\n${when('DTEND', e.at + e.long)}\n${e.repeat ? `RRULE:FREQ=${e.repeat.freq};INTERVAL=${e.repeat.gap};COUNT=${e.repeat.count}\n` : ''}END:VEVENT`
    })
    const { events, skipped } = parseEvents(`BEGIN:VCALENDAR\n${text.join('\n')}\nEND:VCALENDAR`, '2027-01-11', '2027-01-18', mine)
    const got = events.map((x) => `${x.title} ${Number(x.date.slice(8)) - 11} ${x.start}+${x.dur}`)
    expect([got.sort(), skipped]).toEqual([want.sort(), 0])
  }), { numRuns: Number(process.env.RUNS ?? 300) })
}, 50_000)
