import { expect, test } from 'vitest'
import { checkLink, fetchCalendar, runTool } from './connect'

const reply = (body: string, init?: ResponseInit) => (async () => new Response(body, init)) as typeof fetch
const link = 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics'

test('only the right site over https is ever fetched', () => {
  expect(checkLink('google', ' webcal://calendar.google.com/calendar/ical/a/private-b/basic.ics ').hostname).toBe('calendar.google.com')
  for (const bad of ['https://evil.test/calendar/ical/', 'https://calendar.google.com.evil.test/calendar/ical/a', 'https://calendar.google.com@evil.test/calendar/ical/a', 'https://calendar.google.com:8010/calendar/ical/a', 'file:///etc/passwd', 'http://127.0.0.1:8010/', '', 'https://calendar.google.com/calendar/u/0/r'])
    expect(() => checkLink('google', bad), bad).toThrow()
})

test('a redirect away from the site, an error, a login page and a huge file are refused', async () => {
  expect(await fetchCalendar('google', link, reply('BEGIN:VCALENDAR'))).toBe('BEGIN:VCALENDAR')
  await expect(fetchCalendar('google', link, reply('', { status: 302, headers: { location: 'http://127.0.0.1:8010/' } }))).rejects.toThrow('not a private link')
  await expect(fetchCalendar('google', link, reply('', { status: 403 }))).rejects.toThrow('403')
  await expect(fetchCalendar('google', link, reply('<html>Log in'))).rejects.toThrow('did not send')
  await expect(fetchCalendar('google', link, reply('BEGIN:VCALENDAR' + 'x'.repeat(10_000_001)))).rejects.toThrow('too large')
})

test('a tool that fails says so without repeating its message, and can run again', async () => {
  const node = (code: string) => ({ run: [process.execPath, '-e', code] as [string, ...string[]], cwd: '.', file: '' })
  const error = await runTool('x', node('console.error("https://secret-link"); process.exit(1)')).catch((e) => e)
  expect(error.message).toBe('The update did not finish. This is the last saved copy.')
  await runTool('x', node(''))
})

test('the fetch itself never follows a redirect, so every new address is checked first', async () => {
  const asked: unknown[] = []
  await fetchCalendar('google', link, async (_, init) => { asked.push(init?.redirect); return new Response('BEGIN:VCALENDAR') })
  expect(asked).toEqual(['manual'])
})
