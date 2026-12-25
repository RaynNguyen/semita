import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Homework } from './Homework'

const mine = vi.hoisted(() => ({ deadlines: [] as import('./data').Deadline[], plan: [] as import('./engine/types').Study[] }))
vi.mock('./state', async (original) => ({ ...await original<typeof import('./state')>(), useStudy: () => ({ plan: mine.plan, deadlines: mine.deadlines }) }))

const page = (deadlines: import('./data').Deadline[]) => { mine.deadlines = deadlines; return renderToStaticMarkup(<Homework />) }

test('each row says what, class, type, due and from where, with named controls', () => {
  const html = page([{ title: 'Vocab quiz', course: 'span', day: 1 }, { title: 'Read chapter 4', course: 'chem', day: 2, src: 'u1' }])
  expect(html).not.toContain('href="#plans"') // the menu has Daily plans
  for (const text of ['aria-label="Class"', 'aria-label="Type"', 'aria-label="Type of Vocab quiz"', 'aria-label="Vocab quiz done"', 'aria-label="Remove Vocab quiz"', 'aria-label="Plan time for Vocab quiz"', 'Schoology', 'Added in Semita', 'data-row="1"']) expect(html).toContain(text)
  expect(html).toMatch(/<option value="reading" selected="">Reading/)
  expect(html).not.toContain('Showing')
})

test('an empty list has no filters and says nothing is due, and 100 rows all show', () => {
  const none = page([])
  expect(none).toContain('Nothing due.')
  expect(none).not.toContain('aria-label="Class"')
  const many = page(Array.from({ length: 100 }, (_, i) => ({ title: `Work ${i}`, course: 'chem' as const, day: 1 })))
  expect(many.match(/data-row=/g)).toHaveLength(100)
})

test('a planned row shows the time, and a screen reader still hears that it is planned', () => {
  mine.plan = [{ id: 'a', title: 'Vocab quiz', course: 'span', day: 0, start: 910, dur: 45 }]
  const html = page([{ title: 'Vocab quiz', course: 'span', day: 1 }])
  mine.plan = []
  expect(html).toMatch(/<span class="sr-only">Planned <\/span>Mon(<!-- -->| )+3:10/)
  expect(html).not.toContain('aria-label="Plan time for Vocab quiz"')
})
