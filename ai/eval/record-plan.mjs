// Saves what the website's model answers to the demo's sample plan. node ai/eval/record-plan.mjs [address of the test worker]
import { writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'
globalThis.__ME__ = null
const load = async (f) => (await runnerImport(f)).module
const { samplePlan } = await load('./src/samplePlan.ts'), P = await load('./src/plans.ts'), Q = await load('./src/planPrompt.ts'), model = '@cf/google/gemma-4-26b-a4b-it'
const b = P.brief(P.readPlan(samplePlan), 0, Q.PLAN_INPUT)
const r = await (await fetch(process.argv[2] ?? 'http://127.0.0.1:8799', { method: 'POST', body: JSON.stringify({ model, messages: [{ role: 'system', content: Q.PLAN_PROMPT }, { role: 'user', content: b.text }], temperature: 0, max_completion_tokens: Q.PLAN_OUTPUT, chat_template_kwargs: { enable_thinking: false } }) })).json()
const answer = r.out.choices[0].message.content
console.log(b.text, '\n---\n' + answer, '\n', P.takeLabels(answer, b))
writeFileSync('src/ai/recordedPlan.json', JSON.stringify({ model, recorded: new Date().toISOString().slice(0, 10), answers: { [b.text]: answer } }, null, 2) + '\n')
