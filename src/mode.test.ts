import { expect, test, vi } from 'vitest'

test.each([['a-key', true], ['', false]])('sign-in is offered only by a copy built with the database key (“%s”)', async (key, shown) => {
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_KEY', key)
  expect((await import('./mode')).SIGN_IN).toBe(shown)
})
