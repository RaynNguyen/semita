import { PLAN_INPUT, PLAN_OUTPUT, PLAN_PROMPT } from '../src/planPrompt.ts'

// The website's only server code. It labels the lines of a class plan for a signed-in student and keeps nothing.
// Cloudflare serves the site's files first and only runs this when no file matches.
const MODEL = '@cf/google/gemma-4-26b-a4b-it'
const DATABASE = 'https://neggevksaqqfakwhtrcd.supabase.co' // public, as in src/auth.ts
// SUPABASE_KEY is the database's public key, the one in the site's own script. It is kept out of the repository: `wrangler secret put SUPABASE_KEY`.
type Env = { AI: { run(model: string, input: object): Promise<{ choices?: { message?: { content?: string }; finish_reason?: string }[] }> }; SUPABASE_KEY?: string }

const no = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
/** Only the shapes src/plans.ts makes: a day, a cell mark or a numbered line. That turns away plain free text. A numbered line can still say anything, and the daily limit is what bounds that. */
const planLine = /^(?:# (?:Top of the plan|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2}\/\d{1,2})|--|\d{1,3} .{1,300})$/u

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== '/api/plan') return new Response('Not found', { status: 404 })
    if (request.method !== 'POST') return no(405, 'Send a plan.')
    const token = request.headers.get('Authorization') ?? ''
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return no(401, 'Sign in again to read a plan.')
    if (Number(request.headers.get('Content-Length') ?? 0) > PLAN_INPUT * 4) return no(413, 'This plan is too long.')
    // The length header can be missing or wrong, so the body is counted as it arrives and dropped once it is too long.
    const reader = request.body?.getReader(), decoder = new TextDecoder()
    let text = '', size = 0
    for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
      size += part.value.length
      if (size > PLAN_INPUT * 4) { void reader!.cancel(); return no(413, 'This plan is too long.') }
      text += decoder.decode(part.value, { stream: true })
    }
    text += decoder.decode()
    if (!text || text.length > PLAN_INPUT) return no(413, 'This plan is too long.')
    if (!text.split('\n').every((l) => planLine.test(l))) return no(400, 'This is not a class plan.')
    // One question to the database answers both: is this a real login, and has this student any reads left today?
    if (!env.SUPABASE_KEY) return no(503, 'Plans cannot be read right now. Try again later.')
    const count = await fetch(`${DATABASE}/rest/v1/rpc/count_plan_read`, { method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: token, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10_000) }).catch(() => null)
    if (count?.status === 401 || count?.status === 403) {
      // The database answers 401 for a bad sign-in and for a bad key of ours. Only the first is the student's to fix.
      const why = await count.json().catch(() => null) as { message?: unknown } | null
      return /API key/i.test(String(why?.message)) ? no(503, 'Plans cannot be read right now. Try again later.') : no(401, 'Sign in again to read a plan.')
    }
    const left = count?.ok ? await count.json().catch(() => null) : null
    if (typeof left !== 'boolean') return no(503, 'Plans cannot be read right now. Try again later.')
    if (!left) return no(429, 'You have read 20 plans today. Try again tomorrow.')
    try {
      const answer = await env.AI.run(MODEL, {
        messages: [{ role: 'system', content: PLAN_PROMPT }, { role: 'user', content: text }],
        temperature: 0, max_completion_tokens: PLAN_OUTPUT, chat_template_kwargs: { enable_thinking: false },
      })
      const choice = answer.choices?.[0], all = choice?.message?.content, cut = choice?.finish_reason === 'length'
      // Homework in every class until June fills the whole answer. Its last row can be half a row.
      const rows = cut ? all?.slice(0, Math.max(0, all.lastIndexOf('\n'))) : all
      if (typeof rows !== 'string' || (cut && !rows)) return no(502, 'The AI gave an unfinished answer. Try again.')
      return Response.json({ answer: rows, ...(cut && { cut }) }, { headers: { 'Cache-Control': 'no-store' } })
    } catch (e) {
      return /3036|free allocation/i.test(String(e)) ? no(503, 'Semita’s free AI is used up for today. Try again tomorrow.') : no(502, 'The AI could not answer. Try again in a minute.')
    }
  },
}
