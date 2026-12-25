import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Question } from './Notes'
import { Practice, withBank } from './Practice'
import { maps, type Asked } from './topics'

vi.mock('./questions', () => ({
  bankTopics: new Set(['Chemistry 1.2']),
  hasQuestions: (key: string) => key === 'Chemistry 1.1' || key === 'Chemistry 1.2',
  loadBank: async () => ({}),
  placeOf: () => 'Made-up board, exercise 2',
  creditOf: () => ({ text: 'Made-up exam, question 1', url: 'https://example.org/paper', licence: 'CC BY 4.0', licenceUrl: 'https://example.org/licence' }),
}))

// Server rendering has no live store: read the week as it is.
vi.mock('./state', async (real) => { const state = await real<typeof import('./state')>(); return { ...state, useStudy: state.getState } })

const page = (path: string[]) => renderToStaticMarkup(<Practice path={path} done={() => {}} />)

test('every unit is listed, and topics without questions stand in one line with the unit on Khan Academy', () => {
  const html = page(['Chemistry'])
  const total = Object.values(maps).flatMap((units) => units!.flatMap((u) => u.topics)).length
  expect(html).toContain(`2 of ${total} topics have questions`)
  for (const u of maps.Chemistry!) expect(html).toContain(`href="${u.khan}"`)
  expect(html).toContain('href="#practice/Chemistry/1.2"')
  expect(html).not.toContain('href="#practice/Chemistry/1.3"')
  expect(html).toContain(`No questions yet: ${maps.Chemistry![0].topics.slice(2).map((t) => t.n).join(', ')}.`)
  expect(html).toContain('Practice this unit on Khan Academy')
  expect(html).not.toContain('Practise')
  expect(page(['Macroeconomics'])).toContain('No questions yet: 1.1,') // a class with none is listed too
})

const copied: Asked = { prompt: 'Which is a made-up fact?', quote: '', bank: true, correct: 'A',
  choices: (['A', 'B', 'C', 'D'] as const).map((k) => ({ k, text: `Choice ${k}`, mistake: '' })) }
const shown = (q: Asked) => renderToStaticMarkup(<Question q={q} n={1} discard={() => {}} />)

test('a copied question shows its credit and is not called a draft by AI', () => {
  const html = shown(copied)
  expect(html).not.toContain('AI')
  expect(html).not.toContain('Copied question')
  for (const x of ['Made-up board, exercise 2', 'Made-up exam, question 1', 'href="https://example.org/paper"', 'CC BY 4.0', 'href="https://example.org/licence"', 'Choice D']) expect(html).toContain(x)
  expect(shown({ ...copied, bank: undefined })).toContain('Drafted by AI')
})

test('an open question has no choices, only Show answer', () => {
  const html = shown({ ...copied, open: true, choices: [{ k: 'A', text: 'The made-up answer', mistake: '' }] })
  expect(html).toContain('Show answer')
  expect(html).not.toContain('The made-up answer')
  expect(html).not.toContain('Check<')
})

test('copied questions join a topic once, beside the student’s own', () => {
  const own: Asked = { ...copied, bank: undefined, prompt: 'My own question?' }
  expect(withBank([own], [copied])).toEqual([own, copied])
  expect(withBank([], [copied])).toEqual([copied])
  expect(withBank([own, copied], [{ ...copied, prompt: 'Another?' }])).toBeNull() // already has some
  expect(withBank([own], [{ ...copied, prompt: own.prompt }])).toBeNull() // never twice
})
