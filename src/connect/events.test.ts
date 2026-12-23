import { expect, test } from 'vitest'
import { parseEvents } from './events'

const cal = (...events: string[]) => `BEGIN:VCALENDAR\nX-WR-CALNAME:me@example.com\n${events.map((x, i) => `BEGIN:VEVENT\n${/UID:/.test(x) ? '' : `UID:u${i}\n`}${x}\nEND:VEVENT`).join('\n')}\nEND:VCALENDAR`
const read = (text: string, zone = 'Asia/Ho_Chi_Minh') => parseEvents(text, '2027-01-11', '2027-01-25', zone)
const list = (text: string, zone?: string) => read(text, zone).events.map((e) => `${e.title} ${e.date} ${e.start}+${e.dur}`)

test('times land on the student’s own day, and one past midnight is split', () => {
  expect(list(cal('SUMMARY:Call\nDTSTART:20270113T230000Z\nDTEND:20270113T233000Z', 'SUMMARY:Flight\nDTSTART;TZID=Asia/Ho_Chi_Minh:20270115T230000\nDTEND;TZID=Asia/Ho_Chi_Minh:20270116T013000',
    'SUMMARY:NY\nDTSTART;TZID=America/New_York:20270114T080000\nDURATION:PT1H'))).toEqual(['Call 2027-01-14 360+30', 'Flight 2027-01-15 1380+60', 'Flight 2027-01-16 0+90', 'NY 2027-01-14 1200+60'])
})

test('a weekly event repeats, with one moved, one cancelled and one skipped', () => {
  const series = 'UID:s\nSUMMARY:Choir\nDTSTART;TZID=Asia/Ho_Chi_Minh:20250106T170000\nDTEND;TZID=Asia/Ho_Chi_Minh:20250106T180000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'
  const at = (d: string) => `UID:s\nRECURRENCE-ID;TZID=Asia/Ho_Chi_Minh:202701${d}T170000`
  expect(list(cal(series + '\nEXDATE;TZID=Asia/Ho_Chi_Minh:20270111T170000', at('13') + '\nSUMMARY:Choir late\nDTSTART;TZID=Asia/Ho_Chi_Minh:20270114T190000\nDTEND;TZID=Asia/Ho_Chi_Minh:20270114T200000',
    at('15') + '\nSTATUS:CANCELLED\nDTSTART;TZID=Asia/Ho_Chi_Minh:20270115T170000\nDTEND;TZID=Asia/Ho_Chi_Minh:20270115T180000')).sort())
    .toEqual(['Choir 2027-01-18 1020+60', 'Choir 2027-01-20 1020+60', 'Choir 2027-01-22 1020+60', 'Choir late 2027-01-14 1140+60'])
})

test('a repeating event keeps its own wall time across a clock change', () => {
  const text = cal('SUMMARY:Club\nDTSTART;TZID=America/New_York:20270301T160000\nDTEND;TZID=America/New_York:20270301T170000\nRRULE:FREQ=WEEKLY')
  expect(parseEvents(text, '2027-03-08', '2027-03-16', 'America/New_York').events.map((e) => [e.date, e.start])).toEqual([['2027-03-08', 960], ['2027-03-15', 960]])
})

test('all-day, free and declined events take no time; a broken one is counted, not fatal', () => {
  const t = 'DTSTART:20270113T100000Z\nDTEND:20270113T110000Z'
  const result = read(cal('SUMMARY:Holiday\nDTSTART;VALUE=DATE:20270113', `SUMMARY:Free\nTRANSP:TRANSPARENT\n${t}`, `SUMMARY:No\nATTENDEE;PARTSTAT=DECLINED:mailto:me@example.com\n${t}`,
    'SUMMARY:Odd\nDTSTART;TZID=Nowhere/City:20270113T100000\nDTEND;TZID=Nowhere/City:20270113T110000', `SUMMARY:Yes\n${t}`))
  expect([result.events.map((e) => e.title), result.skipped]).toEqual([['Yes'], 1])
  expect(() => read('<html>')).toThrow()
})

test('a repeat that never happens stops quickly, and the events after it are still read', () => {
  const at = 'DTSTART:20270105T090000Z\nDTEND:20270105T100000Z'
  const never = ['FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30', 'FREQ=HOURLY;BYMONTH=4;BYMONTHDAY=31', 'FREQ=WEEKLY;BYMONTH=2;BYMONTHDAY=31', 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30'].map((r) => `${at}\nRRULE:${r}`)
  const began = performance.now()
  const { events } = parseEvents(cal(...never, `SUMMARY:Choir\n${at}\nRRULE:FREQ=WEEKLY`), '2027-01-11', '2027-01-18', 'UTC')
  expect(events.map((e) => e.title)).toEqual(['Choir'])
  expect(performance.now() - began).toBeLessThan(3000)
})

test('an event that ends at midnight still takes its time', () => {
  expect(list(cal('SUMMARY:Shift\nDTSTART:20270113T220000Z\nDTEND:20270114T000000Z', 'SUMMARY:Camp\nDTSTART:20270124T200000Z\nDTEND:20270126T100000Z'), 'UTC')).toEqual(['Shift 2027-01-13 1320+120', 'Camp 2027-01-24 1200+240'])
})
