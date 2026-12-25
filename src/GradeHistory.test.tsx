import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { GradeHistory } from './GradeHistory'
import { pastKey } from './pastGrades'

const history = [{ course: 'Geometry', grade: 'A-', date: '06/2026' }, { course: 'Ceramics', grade: 'B', date: 'S1' }]
const show = (picks?: Record<string, 'skip'>, list = history) => renderToStaticMarkup(<GradeHistory history={list} picks={picks} />)

test('a closed section with a real table for each year', () => {
  const html = show()
  expect(html).toMatch(/^<details class="[^"]*"><summary[^>]*>Grade history<\/summary>/)
  expect(html).not.toContain('<details open')
  expect(html.match(/<table/g)).toHaveLength(2)
  expect(html).toContain('2025–26</caption>')
  expect(html).toContain('Year not given</caption>')
  expect(html).toMatch(/<th scope="col"[^>]*>Jun 2026/)
  expect(html).toMatch(/<th scope="row"[^>]*>.*?Geometry/)
  expect(html).not.toMatch(/hidden course|>Hide</)
})

test('hidden courses are counted, even when all are hidden', () => {
  expect(show({ [pastKey('Ceramics')]: 'skip' })).toContain('1 hidden course<')
  const none = show({ [pastKey('Ceramics')]: 'skip', [pastKey('Geometry')]: 'skip' })
  expect(none).toContain('2 hidden courses<')
  expect(none).not.toContain('<table')
  expect(show(undefined, [])).toBe('')
})

test('the course column stays in place while the dates scroll', () => {
  const html = show()
  expect(html).toMatch(/<th scope="col" class="sticky left-0 bg-bg [^"]*">Course/)
  expect(html).toMatch(/<th scope="row" class="sticky left-0 bg-bg /)
})
