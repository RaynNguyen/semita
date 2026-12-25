import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { explanationName, Question } from './Notes'
import { Practice, withBank } from './Practice'
import { maps, type Asked } from './topics'

const onlyAi = vi.hoisted(() => [] as string[])
vi.mock('./aiIndex.json', () => ({ default: onlyAi }))
// An AI-written question gets the real label and credit.
vi.mock('./questions', async (load) => {
  const real = await load<typeof import('./questions')>()
  return {
    bankTopics: new Set(['Chemistry 1.2']),
    hasQuestions: (key: string) => key === 'Chemistry 1.1' || key === 'Chemistry 1.2',
    loadBank: async () => ({}),
    placeOf: (q: Asked) => (q.src === 'ai' ? real.placeOf(q) : 'Made-up board, exercise 2'),
    creditOf: (q: Asked) => (q.src === 'ai' ? real.creditOf(q) : { text: 'Made-up exam, question 1', url: 'https://example.org/paper', licence: 'CC BY 4.0', licenceUrl: 'https://example.org/licence' }),
  }
})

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

test('an AI-written question is never called copied, and its credit links nowhere', () => {
  const html = shown({ ...copied, src: 'ai', ref: '' })
  expect(html).toContain('Written by AI<')
  expect(html).toContain('<span>Written by AI (Claude) and checked by a second AI. It can still be wrong.</span></p>')
  expect(html).not.toContain('<a ')
  expect(html).not.toMatch(/copied|from the source/i)
  // Server rendering cannot press Check, so the heading is asked for by itself.
  expect(explanationName({ ...copied, src: 'ai' })).toBe('Explanation, written by AI')
  expect(explanationName(copied)).toBe('Explanation from the source')
  expect(explanationName({ ...copied, bank: undefined, by: 'code' })).toBe('How to get it')
  expect(explanationName({ ...copied, bank: undefined })).toBe('From your notes')
})

test('Practice says how many topics have only AI-written questions, and nothing at zero', () => {
  expect(page([])).not.toContain('AI-written')
  onlyAi.push('Chemistry 1.2')
  expect(page([])).toContain('1 topic has only AI-written questions')
  onlyAi.push('Chemistry 1.3')
  expect(page([])).toContain('2 topics have only AI-written questions')
  onlyAi.length = 0
})
