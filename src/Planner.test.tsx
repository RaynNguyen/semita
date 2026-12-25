import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { demoWeek, setHours } from './data'
import { BusyColumn, Planner } from './Planner'

const mode = vi.hoisted(() => ({ real: true }))
const saved = vi.hoisted(() => ({ plan: [] as unknown[], opensAt: undefined as [number, number] | undefined }))
vi.mock('./mode', () => ({ ME: null, ACCOUNT: false, get REAL() { return mode.real }, SIGN_IN: true }))
vi.mock('./phone', () => ({ usePhone: () => false }))
vi.mock('./state', () => ({ update: () => {}, useStudy: () => ({ plan: saved.plan, opensAt: saved.opensAt, blocked: [], deadlines: [], testDay: 7, history: [], answers: [], cards: {}, mastery: {} }) }))
vi.stubGlobal('location', { hash: '' })
vi.stubGlobal('innerHeight', 800)

const page = (more: object = {}) => { saved.plan = [{ ...demoWeek[0], day: 5, start: 540, ...more }]; return renderToStaticMarkup(<Planner />) }

test('My week is for real students, and the demo header stays as filmed', () => {
  expect(page()).toContain('>My week</button>')
  mode.real = false
  expect(page()).not.toContain('My week')
  mode.real = true
})

test('a locked session says so in its name', () => {
  expect(page({ locked: true })).toMatch(/aria-label="Review · SE, [^"]*, locked"/)
  expect(page()).not.toContain(', locked')
})

test('new study hours show without loading the page again', () => {
  setHours({ opensAt: [910, 720] })
  expect(page({ start: 900 })).not.toContain('>8 AM<')
  setHours({ opensAt: [480, 480] })
  expect(page({ start: 900 })).toContain('>8 AM<')
  setHours()
})

test('a session from before the new hours stays on the grid', () => {
  setHours({ opensAt: [910, 720] })
  const html = page() // Saturday 9:00, with days off now opening at noon
  expect(html).toContain('>9 AM<')
  expect(html).toMatch(/class="ev [^"]*" style="top:\d/) // the block starts inside the grid
  setHours()
})

test('the hatched block says school only for the usual study hours', () => {
  expect(page()).toContain('>School<')
  saved.opensAt = [910, 540]
  expect(page()).toContain('>School<')
  saved.opensAt = [960, 540]
  setHours({ opensAt: saved.opensAt })
  expect(page()).toContain('>Before your study hours<')
  expect(page()).not.toContain('>School<')
  mode.real = false
  expect(page()).toContain('>School<')
  mode.real = true
  saved.opensAt = undefined
  setHours()
})

test('busy for some hours marks the day header only, and the column still picks the day', () => {
  const column = (part: boolean) => renderToStaticMarkup(<BusyColumn day={2} on part={part} onToggle={() => {}} />)
  expect(column(false)).toMatch(/^<button[^>]*aria-pressed="true" class="[^"]*border-dashed/)
  const timed = column(true)
  expect(timed).toMatch(/^<button[^>]*aria-pressed="true"/)
  expect(timed.slice(0, timed.indexOf('<span'))).not.toMatch(/dashed|bg-accent/)
  expect(timed).toMatch(/<span aria-hidden="true" class="[^"]*border-dashed[^"]*" style="height:108px"/)
})
