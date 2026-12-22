import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { setCourses } from './data'
import { PlannerPopover } from './PlannerPopover'

const draft = () => renderToStaticMarkup(<PlannerPopover slot={{ day: 0, start: 960, dur: 30 }} blocked={[]} place="" onSave={() => undefined} onClose={() => {}} />)

test('a new session with no courses asks for one instead of showing an empty list', () => {
  setCourses([])
  expect(draft()).toContain('href="#connections"')
  expect(draft()).not.toMatch(/<select|<input|Save/)
  setCourses([{ id: 'c1', name: 'Ceramics' }])
  expect(draft()).toContain('Ceramics</option>')
})
