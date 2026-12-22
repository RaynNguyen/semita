import { expect, test } from 'vitest'
import { checkLink, fetchCalendar } from './connect'

const reply = (body: string, init?: ResponseInit) => (async () => new Response(body, init)) as typeof fetch
const link = 'https://school.schoology.com/calendar/feed/ical/1/x/ical.ics'

test('only the right site over https is ever fetched', () => {
  expect(checkLink('schoology', 'webcal://school.schoology.com/a').href).toBe('https://school.schoology.com/a')
  expect(checkLink('google', ' https://calendar.google.com/calendar/ical/a/private-b/basic.ics ').hostname).toBe('calendar.google.com')
  for (const bad of ['https://evil.test/a', 'https://schoology.com.evil.test/', 'https://evilschoology.com/', 'https://a.schoology.com@evil.test/', 'https://a.schoology.com:8010/', 'file:///etc/passwd', 'http://127.0.0.1:8010/', '', 'https://calendar.google.com/calendar/ical/x'])
    expect(() => checkLink('schoology', bad), bad).toThrow()
  expect(() => checkLink('google', 'https://calendar.google.com/calendar/u/0/r')).toThrow()
})

test('a redirect away from the site, an error, a login page and a huge file are refused', async () => {
  expect(await fetchCalendar('schoology', link, reply('BEGIN:VCALENDAR'))).toBe('BEGIN:VCALENDAR')
  await expect(fetchCalendar('schoology', link, reply('', { status: 302, headers: { location: 'http://127.0.0.1:8010/' } }))).rejects.toThrow('not a private link')
  await expect(fetchCalendar('schoology', link, reply('', { status: 403 }))).rejects.toThrow('403')
  await expect(fetchCalendar('schoology', link, reply('<html>Log in'))).rejects.toThrow('did not send')
  await expect(fetchCalendar('schoology', link, reply('BEGIN:VCALENDAR' + 'x'.repeat(10_000_001)))).rejects.toThrow('too large')
})
