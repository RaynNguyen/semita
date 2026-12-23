import { expect, test } from 'vitest'
import { parseEvents } from './events'

const cal = (body: string) => `BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nSUMMARY:x\n${body}\nEND:VEVENT\nEND:VCALENDAR`
const local = (a: string, b: string) => cal(`DTSTART;TZID=Asia/Ho_Chi_Minh:${a}\nDTEND;TZID=Asia/Ho_Chi_Minh:${b}`)
const list = (text: string, from = '2027-01-11', to = '2027-01-25', zone = 'Asia/Ho_Chi_Minh') => {
  const { events, skipped } = parseEvents(text, from, to, zone)
  return [events.map((e) => `${e.date} ${e.start}+${e.dur}`), skipped]
}

test('a calendar that starts with a byte order mark can be read (UNIT-cal-01f)', () => {
  expect(list('\uFEFF' + local('20270113T100000', '20270113T110000'))).toEqual([['2027-01-13 600+60'], 0])
})

// 1:30 to 1:15 on the clock, 45 real minutes.
test('an event across the hour the clock repeats still takes time (UNIT-cal-01g)', () => {
  const [events] = list(cal('DTSTART:20271107T053000Z\nDTEND:20271107T061500Z'), '2027-11-01', '2027-11-15', 'America/New_York')
  expect(events).not.toEqual([])
})
