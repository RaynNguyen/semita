import { expect, test, vi } from 'vitest'
import { readFiles } from './imports'

test('work due late at night keeps the student’s day when nobody says which zone', () => {
  const format = Intl.DateTimeFormat.prototype, real = new Intl.DateTimeFormat().resolvedOptions()
  const spy = vi.spyOn(format, 'resolvedOptions').mockReturnValue({ ...real, timeZone: 'America/New_York' })
  try {
    const text = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Lab 3\nCATEGORIES:AP Chemistry\nDTSTART:20270115T045900Z\nEND:VEVENT\nEND:VCALENDAR'
    expect(readFiles([{ name: 'a.ics', text }]).items[0].dueDate).toBe('2027-01-14')
  } finally { spy.mockRestore() }
})
