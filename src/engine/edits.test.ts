import { expect, test } from 'vitest'
import { before, DAY_LIMIT, dayMinutes, TODAY } from '../data'
import { addSession, moveSession, removeSession } from './edits'
import type { Event, Study } from './types'

test('Wednesday essay conflicts at 4 pm and warns at 7 pm', () => {
  const original = structuredClone(before)
  expect(moveSession(before, 'essay', { day: 2, start: 960 })).toEqual({
    ok: false, reason: 'Overlaps Preview: Unit 5.',
  })
  const result = moveSession(before, 'essay', { day: 2, start: 1140 })
  expect(result).toMatchObject({ ok: true, warnings: ['Wed has 105 minutes, above your 100-minute limit.'] })
  if (result.ok) {
    expect(dayMinutes(result.plan)[2]).toBe(105)
    expect(result.plan.find(s => s.id === 'essay')).toMatchObject({ day: 2, start: 1140, dur: 45 })
  }
  expect(before).toEqual(original)
})

test('snap manual edits and allow adjacent sessions, including the first weekday slot', () => {
  const extra = { ...before[1], id: 'extra', start: 910, dur: 43 }
  const result = addSession(before, extra)
  expect(result).toMatchObject({ ok: true })
  if (!result.ok) return
  expect(result.plan[0]).toMatchObject({ day: 0, start: 915, dur: 45 })
  expect(moveSession(result.plan, 'extra', { dur: 31 })).toMatchObject({ plan: [{ dur: 30 }, ...before] })
  expect(removeSession(result.plan, 'extra')).toEqual({ ok: true, plan: before, warnings: [] })
  expect(result.plan).toHaveLength(12)
  expect(extra.dur).toBe(43)
})

test('blocked days, school, late finishes, unknown IDs and duplicates fail safely', () => {
  expect(moveSession(before, 'essay', { day: 2 }, [2])).toEqual({ ok: false, reason: 'Wed is blocked.' })
  for (const start of [900, 1290]) expect(moveSession(before, 'essay', { start }).ok).toBe(false)
  expect(addSession([], { ...before[0], day: 6, start: 840 }).ok).toBe(true)
  expect(addSession(before, before[0]).ok).toBe(false)
  expect(removeSession(before, 'missing').ok).toBe(false)
})

test('moving work past its own deadline is allowed but warned about', () => {
  const lab = { id: 'lab', title: 'Lab 3', course: 'chem', day: 0, start: 1140, dur: 45, beforeDay: 3 } as const
  expect(moveSession([lab], 'lab', { day: 4 })).toMatchObject({ ok: true, warnings: ['Lab 3 is due Thu.'] })
  expect(moveSession([lab], 'lab', { day: 2 })).toMatchObject({ ok: true, warnings: [] })
})

test('the edges of a day: closing time, the limit, other plans and the due date itself', () => {
  const one = { id: 'x', title: 'X', course: 'stats' as const, day: 1, start: 1200, dur: 60 }
  const add = (patch: object, plan: Study[] = [], events: Event[] = []) => addSession(plan, { ...one, ...patch }, [], events)
  for (const day of [-1, 7, 1.5]) expect(add({ day }), `day ${day}`).toEqual({ ok: false, reason: 'Choose a day this week.' })
  expect(add({ start: 1260 }), 'ends at 10 PM').toMatchObject({ ok: true, warnings: [] })
  for (const bad of [{ start: 1275 }, { dur: 0 }, { start: NaN }, { dur: NaN }]) expect(add(bad), JSON.stringify(bad)).toEqual({ ok: false, reason: "That's outside study hours." })
  const other = { ...one, id: 'y', start: 1080, dur: DAY_LIMIT - 60 }
  expect(add({}, [other]), 'exactly at the limit').toMatchObject({ ok: true, warnings: [] })
  expect(add({}, [{ ...other, dur: other.dur + 15 }])).toMatchObject({ ok: true, warnings: [expect.stringContaining('above your')] })
  const swim = { id: 'e', title: 'Swimming', day: 1, start: 1230, dur: 30 } as Event
  expect(add({}, [], [swim])).toEqual({ ok: false, reason: 'Overlaps Swimming.' })
  expect(add({}, [], [{ ...swim, day: 2 }])).toMatchObject({ ok: true })
  expect(add({}, [], [{ ...swim, start: 1260 }]), 'starts when the session ends').toMatchObject({ ok: true })
  const due = (beforeDay: number, day = 1) => add({ day, beforeDay })
  expect(due(2)).toMatchObject({ warnings: [] })
  expect(due(1)).toMatchObject({ warnings: ['X is due Tue.'] })
  expect(due(TODAY, 0)).toMatchObject({ warnings: ['X is due Mon.'] })
  expect(due(TODAY - 1, 0)).toMatchObject({ warnings: ['X is already overdue.'] })
})

test('a second session with the same id is refused even at a free time', () => {
  expect(addSession(before, { ...before[0], day: 6, start: 840 })).toEqual({ ok: false, reason: 'Session already exists.' })
})
