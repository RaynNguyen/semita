import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { PlanWeek, Preview, fitLine } from './PlanWeek'

vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))

const session = (id: string, day: number, start: number, more = {}) => ({ id, title: id, course: 'stats' as const, day, start, dur: 45, ...more })
const props = { plan: [], opensAt: [910, 540] as [number, number], dayLimit: 100, locked: [], preview: () => ({ plan: [], moved: 0, unplaced: 0 }), onHours: () => {}, onAdd: () => {}, onReplan: () => {}, onClose: () => {} }

test('every control has a name, and nothing is ticked to start', () => {
  const html = renderToStaticMarkup(<PlanWeek {...props} choices={[{ id: 'a', title: 'Fable essay', course: 'stats', dur: 45 }]} />)
  for (const text of ['role="dialog"', 'aria-label="My week"', 'aria-label="Close"', 'School days from', 'Weekends from', 'Most in a day', 'Fable essay', 'aria-label="Length of Fable essay"', 'Add to week', 'Re-plan my week']) expect(html).toContain(text)
  expect(html).not.toContain('checked=""')
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add to week/)
  expect(html).toContain('value="910" selected=""')
  expect(html).toContain('value="100" selected=""')
})

test('a saved time between the listed ones is still shown', () => {
  const html = renderToStaticMarkup(<PlanWeek {...props} choices={[]} opensAt={[917, 540]} dayLimit={33} />)
  expect(html).toContain('value="917" selected=""')
  expect(html).toContain('value="33" selected=""')
  expect(html).toContain('Nothing is waiting to be planned.')
})

test('the preview lists each move, what has no time and which locked ones stay', () => {
  const plan = [session('Essay', 0, 960), session('Lab', 1, 960), session('Still', 2, 960)]
  const next = [session('Essay', 1, 1140), session('Lab', -1, -1), session('Still', 2, 960)]
  const html = renderToStaticMarkup(<Preview plan={plan} result={{ plan: next, moved: 1, unplaced: 1 }} locked={['Quiz review']} onApply={() => {}} onCancel={() => {}} />)
  expect(html).toContain('Essay: Mon 4:00 to Tue 7:00')
  expect(html).toContain('Lab: no free time')
  expect(html).not.toContain('Still:')
  expect(html).toContain('Stays, because it is locked: Quiz review')
  const none = renderToStaticMarkup(<Preview plan={plan} result={{ plan, moved: 0, unplaced: 0 }} locked={[]} onApply={() => {}} onCancel={() => {}} />)
  expect(none).toContain('Nothing needs to move.')
  expect(none).toMatch(/<button[^>]*disabled=""[^>]*>Apply/)
})

test('adding says how many fit and how many wait', () => {
  expect(fitLine(4, 1)).toBe('4 fit, 1 waits')
  expect(fitLine(1, 0)).toBe('1 fits')
  expect(fitLine(0, 2)).toBe('0 fit, 2 wait')
})

test('opening the preview takes focus to its first usable button', () => {
  const plan = [session('Essay', 0, 960)]
  const html = renderToStaticMarkup(<Preview plan={plan} result={{ plan: [session('Essay', 1, 960)], moved: 1, unplaced: 0 }} locked={[]} onApply={() => {}} onCancel={() => {}} />)
  expect(html).toMatch(/<button[^>]*autofocus=""[^>]*>Apply/)
})

test('a test to plan reads as studying for it, other work does not', () => {
  const row = (title: string) => renderToStaticMarkup(<PlanWeek {...props} choices={[{ id: 'a', title, course: 'stats', dur: 45, work: { title, course: 'stats', day: 3 } }]} />)
  expect(row('Unit 2 test')).toContain('study for this test')
  expect(row('Fable essay')).not.toContain('study for this test')
})
