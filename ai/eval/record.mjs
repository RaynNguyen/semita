// Saves what the model answers to the demo's sample emails, sample page and sample notes, for visitors who have no model.
// Usage, from the repo root with ai/serve.sh running: node ai/eval/record.mjs
// Each sample is asked once and kept as it came, mistakes included. Run it again after changing a prompt or a sample.
import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

globalThis.__ME__ = null // the demo
const realFetch = globalThis.fetch
let last, model
globalThis.fetch = async (url, init) => {
  if (init?.body) model = JSON.parse(init.body).model
  const res = await realFetch('http://127.0.0.1:8010' + String(url).replace(/^\/ai/, ''), init)
  if (init?.body) last = (await res.clone().json()).choices?.[0]?.message?.content
  return res
}
const { module: ai } = await runnerImport('./src/ai/client.ts')
const { module: { emails } } = await runnerImport('./src/emails.ts')
const { module: { sampleNotes } } = await runnerImport('./src/demoTopics.ts')
if (!(await ai.aiReady())) throw new Error('Start ai/serve.sh first')

const answers = {}
const keep = async (key, job) => { const got = await job(); answers[key] = last; console.log(JSON.stringify(got, null, 1)); return got }
for (const { body } of emails) await keep(body, () => ai.readEmail(body))
const page = 'data:image/jpeg;base64,' + readFileSync('public/samples/notes.jpg').toString('base64')
const text = await keep(ai.SAMPLE_PAGE, () => ai.transcribe(page, ai.SAMPLE_PAGE))
await keep(text, () => ai.draftQuestions(text))
for (const notes of Object.values(sampleNotes)) await keep(notes, () => ai.draftQuestions(notes))
writeFileSync('src/ai/recorded.json', JSON.stringify({ model, recorded: new Date().toISOString().slice(0, 10), answers }, null, 2) + '\n')
