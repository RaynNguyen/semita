import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
vi.mock('./mode', () => ({ ME: null, ACCOUNT: true, REAL: true, SIGN_IN: true }))
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
vi.stubGlobal('addEventListener', () => {})
vi.mock('react', async (load) => ({ ...await load<typeof import('react')>(), useSyncExternalStore: (_: unknown, get: () => unknown) => get() }))
let save: object = { at: 'saved' }, user: object | null = { email: 'linh@example.com' }
vi.mock('./cloud', () => ({ useSaveState: () => save, choose: async () => {} }))
vi.mock('./auth', () => ({ useUser: () => user, useAuthError: () => null, clearAuthError: () => {}, signIn: async () => {} }))
const { TODAY } = await import('./data')
const { endedSaid, notRead, problem, unreadDates } = await import('./DailyPlans')
const { Account } = await import('./Account')

/** Every sentence the reader, the AI call and the server can throw, read from their own source. */
const thrown = ['src/gdoc.ts', 'src/ai/plan.ts', 'worker/index.ts'].flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'([A-Z][^'\n]* [^'\n]*\.)'/g)].map((m) => m[1])).filter((m) => m !== 'Send a plan.')
const unknown = problem('Something odd.').why

test('every Google and AI error has its own words', () => {
  expect(new Set(thrown).size).toBeGreaterThan(18)
  for (const message of thrown) {
    const p = problem(message)
    expect(p.why, message).not.toBe(unknown)
    for (const text of [p.happened, p.means, p.now]) expect(text, message).not.toBe('')
  }
})
test('an unknown error is shown as it is', () => expect(problem('Something odd.').happened).toBe('Something odd.'))
test('red is for what the student has to fix', () => {
  expect(problem('The link must start with https://').bad).toBe(true)
  expect(problem('Google did not give access. Your school may block it. Paste the plan instead.')).toMatchObject({ bad: true, happened: 'Google did not give Semita access.', means: 'Some schools block this. Nothing changed.', now: 'Paste the plan instead.' })
  expect(problem('Semita’s free AI is used up for today. Try again tomorrow.').bad).toBeFalsy()
})
test('"no class dates" keeps the line Semita read first', () => {
  const p = problem('Semita found no class dates here, so nothing was added. Copy the whole plan with its dates, or check the link opens the right tab. Semita read this first: Glaze notes')
  expect(p).toMatchObject({ bad: true, happened: 'Semita found no class dates here, so nothing was added.' })
  expect(p.now).toBe('Copy the whole plan with its dates, or check the link opens the right tab. Semita read this first: Glaze notes')
})
test('unread dates: from today on, five at most', () => {
  expect(unreadDates([TODAY - 1])).toEqual([])
  expect(unreadDates([TODAY - 1, TODAY, TODAY + 1, TODAY + 2, TODAY + 3, TODAY + 4, TODAY + 5])).toHaveLength(5)
})
test('a plan with unread dates from today on has not ended, and says from when', () => {
  expect(notRead([TODAY - 2])).toBeNull()
  expect(notRead([TODAY - 2, TODAY, TODAY + 1])).toMatchObject({ happened: expect.stringMatching(/^Semita could not read the dates from \w{3} \d+ on\.$/), now: 'Paste that part, or check the dates in the plan.' })
  expect(endedSaid(TODAY - 1, true)).not.toContain('could not read')
})

const menu = () => renderToStaticMarkup(createElement(Account))
test.each([
  [{ at: 'offline', unsent: true }, 'Offline. Not sent yet.', false],
  [{ at: 'offline', unsent: false }, 'Offline.', false],
  [{ at: 'signed-out', unsent: true }, 'Signed out. Not sent yet.', true],
  [{ at: 'error', message: 'Saving online failed (500). Trying again.' }, 'Not saved online.', true],
  [{ at: 'conflict', theirs: new Date(0) }, 'Two different weeks.', true],
] as const)('the save state %o is a warning', (state, happened, red) => {
  save = state
  const html = menu()
  expect(html).toContain(happened)
  expect(html).toContain('Why this happens')
  expect(html.includes('role="alert"')).toBe(red)
})
test('only a failed send is blamed on the connection', () => {
  save = { at: 'error', message: 'Saving online failed (500). Trying again.' }
  expect(menu()).toContain('A steady connection')
  save = { at: 'error', message: 'This week is too large to save online. It is still saved on this device.' }
  expect(menu()).toContain('too large to save online')
  expect(menu()).not.toContain('A steady connection')
})
test('a week that is saved is one quiet line', () => {
  save = { at: 'saved' }
  expect(menu()).toContain('>Saved</p>')
  expect(menu()).not.toContain('Why this happens')
})
