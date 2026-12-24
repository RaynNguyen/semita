import { client } from '../auth'
import { ACCOUNT } from '../mode'
import { PLAN_PROMPT } from '../planPrompt'
import { ask, LOCAL } from './client'

/** Someone looking at the demo on the website has no model for their own text, only the recorded sample. */
export const CAN_READ = ACCOUNT || LOCAL

/** Sends the numbered lines of a plan and gives back the model's rows; `cut` says it stopped before the end. Throws a sentence to show. */
export async function askPlan(text: string): Promise<{ answer: string; cut?: boolean }> {
  if (!ACCOUNT) return { answer: await ask(text, PLAN_PROMPT, text) }
  const { data } = await (await client()).auth.getSession()
  if (!data.session) throw new Error('Sign in again to read a plan.')
  const res = await fetch('/api/plan', { method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'text/plain' }, body: text, signal: AbortSignal.timeout(60_000) }).catch(() => null)
  if (!res) throw new Error('No answer. Check your connection and try again.')
  const body = await res.json().catch(() => null)
  if (!res.ok || typeof body?.answer !== 'string') throw new Error(typeof body?.error === 'string' ? body.error : 'The plan could not be read. Try again in a minute.')
  return { answer: body.answer, cut: body.cut === true }
}
