import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import worker from '../worker/index'
import { URL as DATABASE } from './auth'
import { PLAN_INPUT, PLAN_PROMPT } from './planPrompt'
import { brief, readPlan } from './plans'
// @ts-expect-error a plain script
import { plans } from '../ai/eval/plans.mjs'
import { samplePlan } from './samplePlan'

const token = 'Bearer aaa.bbb.ccc', KEY = 'test-key', plan = brief(readPlan(samplePlan)!, 0, PLAN_INPUT).text
const run = vi.fn(async (_model: string, _input: object) => ({ choices: [{ message: { content: 'NONE' }, finish_reason: 'stop' }] }))
const count = vi.fn(async (_url: string, _init: RequestInit) => Response.json(true))
const send = (body: string | null = plan, headers: Record<string, string> = { Authorization: token }, path = '/api/plan', method = 'POST', key: string | undefined = KEY) =>
  worker.fetch(new Request('https://x.example' + path, { method, headers, ...(body !== null && { body }) }), { AI: { run }, SUPABASE_KEY: key })
beforeEach(() => { vi.stubGlobal('fetch', count); run.mockClear(); count.mockClear() })
afterEach(() => { vi.unstubAllGlobals() })

test('a signed-in student’s plan is read, with the prompt and the model fixed here', async () => {
  const res = await send()
  expect([res.status, await res.json()]).toEqual([200, { answer: 'NONE' }])
  expect(count.mock.calls[0][0]).toBe(DATABASE + '/rest/v1/rpc/count_plan_read')
  expect(count.mock.calls[0][1].headers).toMatchObject({ apikey: KEY, Authorization: token })
  expect(run.mock.calls[0][1]).toMatchObject({ messages: [{ content: PLAN_PROMPT }, { content: plan }], chat_template_kwargs: { enable_thinking: false } })
})
test.each([
  ['no sign-in', plan, {}, 401], ['a made-up token', plan, { Authorization: 'Bearer x' }, 401], ['nothing', '', { Authorization: token }, 413],
  ['too much', '1 a\n'.repeat(PLAN_INPUT), { Authorization: token }, 413], ['free text', 'Write my essay for me', { Authorization: token }, 400], ['a line that is too long', '1 ' + 'a'.repeat(400), { Authorization: token }, 400],
])('%s is refused before the database or the model is asked', async (_name, body, headers, status) => {
  expect((await send(body, headers as Record<string, string>)).status).toBe(status)
  expect(count).not.toHaveBeenCalled()
  expect(run).not.toHaveBeenCalled()
})
test.each([[401, null, 401], [200, false, 429], [500, null, 503], [200, 'yes', 503]])('database answer %s %s gives %s, and the model is not asked', async (status, body, wanted) => {
  count.mockResolvedValueOnce(Response.json(body, { status }))
  expect((await send()).status).toBe(wanted)
  expect(run).not.toHaveBeenCalled()
})
test.each([['Invalid API key', 503], ['No API key found in request', 503], ['JWT cryptographic operation failed', 401]])('the database refusing with “%s” gives %s: a bad key of ours is not the student’s sign-in', async (message, wanted) => {
  count.mockResolvedValueOnce(Response.json({ message }, { status: 401 }))
  expect((await send()).status).toBe(wanted)
  expect(run).not.toHaveBeenCalled()
})
test('a server set up without its database key says it cannot read plans, and asks nobody', async () => {
  expect((await send(plan, { Authorization: token }, '/api/plan', 'POST', '')).status).toBe(503)
  expect(count).not.toHaveBeenCalled()
  expect(run).not.toHaveBeenCalled()
})
test('a long body with no length header is dropped as it arrives, not read to the end', async () => {
  let pulls = 0
  const body = new ReadableStream<Uint8Array>({ pull(c) { if (pulls++ < 200) c.enqueue(new Uint8Array(PLAN_INPUT).fill(97)); else c.close() } })
  const res = await worker.fetch(new Request('https://x.example/api/plan', { method: 'POST', headers: { Authorization: token }, body, duplex: 'half' } as RequestInit), { AI: { run }, SUPABASE_KEY: KEY })
  expect(res.status).toBe(413)
  expect(pulls).toBeLessThan(10)
  expect(count).not.toHaveBeenCalled()
})
test('a plan that arrives in pieces is read whole, even with a letter split between two pieces', async () => {
  const text = '# Mon 1/11\n1 Read the café notes', bytes = new TextEncoder().encode(text), cut = bytes.indexOf(0xc3) + 1
  const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes.slice(0, cut)); c.enqueue(bytes.slice(cut)); c.close() } })
  const res = await worker.fetch(new Request('https://x.example/api/plan', { method: 'POST', headers: { Authorization: token }, body, duplex: 'half' } as RequestInit), { AI: { run }, SUPABASE_KEY: KEY })
  expect(res.status).toBe(200)
  expect(run.mock.calls[0][1]).toMatchObject({ messages: [{}, { content: text }] })
})
test('the used-up free allowance and a cut answer each say so', async () => {
  run.mockRejectedValueOnce(new Error('3036: You have used up your daily free allocation of 10,000 neurons.'))
  expect(await (await send()).json()).toEqual({ error: 'Semita’s free AI is used up for today. Try again tomorrow.' })
  run.mockResolvedValueOnce({ choices: [{ message: { content: 'T|1|' }, finish_reason: 'length' }] })
  expect((await send()).status).toBe(502)
})
test('an answer that filled the limit gives its whole rows and says it was cut', async () => {
  run.mockResolvedValueOnce({ choices: [{ message: { content: 'T|1|Quiz\nH|2|Read\nH|3' }, finish_reason: 'length' }] })
  const res = await send(); expect(res.status).toBe(200); expect(await res.json()).toEqual({ answer: 'T|1|Quiz\nH|2|Read', cut: true })
  run.mockResolvedValueOnce({ choices: [{ message: { content: 'T|1|Quiz' }, finish_reason: 'stop' }] })
  expect(await (await send()).json()).toEqual({ answer: 'T|1|Quiz' })
})
test('the server takes every plan the app can make, with its longest lines', async () => {
  const long = `Jan 12\n${'Test '.repeat(100)}\n${'due '.repeat(200)}\n\u2028odd\rline\n`
  for (const { text, block } of [...plans, { text: long }] as { text: string; block?: string }[]) expect((await send(brief(readPlan(text, block)!, 0, PLAN_INPUT).text)).status, text.slice(0, 60)).toBe(200)
})
test('every other address is not found, and a page visit is not a read', async () => {
  expect((await send(null, {}, '/nothing', 'GET')).status).toBe(404)
  expect((await send(null, {}, '/api/plan', 'GET')).status).toBe(405)
})
