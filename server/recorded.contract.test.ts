import { readFileSync } from 'node:fs'
import { afterAll, expect, test, vi } from 'vitest'
import { emails } from '../src/emails'
import { aiReady, draftQuestions, SAMPLE_PAGE, transcribe } from '../src/ai/client'
import recorded from '../src/ai/recorded.json'

afterAll(() => { vi.unstubAllGlobals() })
const file = (path: string) => readFileSync(path, 'utf8')

test('there is a recording for each sample and no other, and the page’s four questions all pass', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
  const page = await transcribe('', SAMPLE_PAGE)
  expect(Object.keys(recorded.answers).sort()).toEqual([...emails.map((e) => e.body), SAMPLE_PAGE, page].sort())
  expect(await draftQuestions(page)).toHaveLength(4)
})

test('the recordings, the app and the local server name the same model, port and paths', async () => {
  const asked: [string, RequestInit?][] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => { asked.push([url, init]); return Response.json(url === '/ai/health' ? { model_ready: true } : { choices: [{ finish_reason: 'stop', message: { content: 'x' } }] }) })
  expect(await aiReady()).toBe(true)
  await transcribe('data:,')
  expect(asked.map(([url, init]) => [url, init?.method])).toEqual([['/ai/health', undefined], ['/ai/v1/chat/completions', 'POST']])
  const sent = JSON.parse(String(asked[1][1]!.body))
  expect(sent).toMatchObject({ temperature: 0, max_tokens: 2000, messages: [{ role: 'system' }, { role: 'user' }] })
  const serve = file('ai/serve.sh'), proxy = file('vite.config.ts') // read as text: importing the config could open private files
  expect([sent.model, /--model (\S+)/.exec(serve)![1]]).toEqual([recorded.model, recorded.model])
  expect(proxy).toContain(`'/ai': { target: 'http://127.0.0.1:${/--port (\d+)/.exec(serve)![1]}', rewrite: (path) => path.slice(3) }`)
})
