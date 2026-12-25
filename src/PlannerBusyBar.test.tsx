import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { TODAY } from './data'
import { type Ask, busyHours, PlannerBusyBar } from './PlannerBusyBar'

const mode = vi.hoisted(() => ({ real: true }))
vi.mock('./mode', () => ({ ME: null, ACCOUNT: false, get REAL() { return mode.real }, SIGN_IN: true }))
vi.mock('./phone', () => ({ usePhone: () => false }))
// Monday noon, so "today" and "over already" do not depend on when the test runs.
vi.mock('./data', async (load) => ({ ...await load<typeof import('./data')>(), TODAY: 1, CLOCK: 720 }))

const ask = (more: Partial<Ask> = {}): Ask => ({ text: '', pick: true, days: [2, 3], testDay: 7, ...more })
const bar = (a: Ask) => renderToStaticMarkup(<PlannerBusyBar ask={a} setAsk={() => {}} blocked={[]} testDay={7} hours={busyHours(a, [], [])} result={null} onApply={() => {}} onClose={() => {}} />)

test('after picking dates a real student chooses all day or some hours', () => {
  expect(bar(ask())).toMatch(/aria-pressed="true"[^>]*>All day/)
  expect(bar(ask())).not.toContain('aria-label="From"')
  const timed = bar(ask({ part: { start: 960, end: 1080 } }))
  expect(timed).toContain('aria-label="From"')
  expect(timed).toContain('aria-label="To"')
  expect(bar(ask({ part: { start: 1080, end: 960 } }))).toContain('The end must be after the start.')
})

test('the demo bar is unchanged', () => {
  mode.real = false
  expect(bar(ask())).toContain('type="date"')
  expect(bar(ask())).not.toContain('All day')
  mode.real = true
})

test('every picked day gets the hours, except ones that cannot', () => {
  const part = { start: 600, end: 660 } // over by noon
  const at = (days: number[], p = part, blocked: number[] = [], events: Parameters<typeof busyHours>[2] = []) => busyHours(ask({ days, part: p }), blocked, events).map((h) => h.day)
  expect(TODAY).toBe(1)
  expect(at([0, 1, 2, 3])).toEqual([2, 3])
  expect(at([1], { start: 960, end: 1080 })).toEqual([1])
  expect(at([2, 3], part, [3])).toEqual([2])
  expect(at([2, 3], part, [], [{ title: 'Swimming', day: 2, start: 570, dur: 120 }])).toEqual([3])
  expect(at([2], { start: 660, end: 660 })).toEqual([])
  expect(busyHours(ask({ days: [2], part }), [], [])[0]).toEqual({ title: 'Busy', own: true, day: 2, start: 600, dur: 60 })
})

test('the preview says when a locked session stays', () => {
  const result = { plan: [], moved: 1, shorter: 0, unplaced: 0, warnings: [], stayed: 1 }
  const html = renderToStaticMarkup(<PlannerBusyBar ask={ask()} setAsk={() => {}} blocked={[]} testDay={7} hours={[]} result={result} onApply={() => {}} onClose={() => {}} />)
  expect(html).toContain('1 locked session stays.')
})
