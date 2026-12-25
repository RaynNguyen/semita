// Scores the app's real plan reader with an open model on Cloudflare. node ai/eval/plan-run.mjs tune|held|fresh|dense|term|term2|term3|term4|term5|net [model] [address of the test worker]. PRIVATE=folder adds your own .txt plans to net
import { runnerImport } from 'vite'
import { plans } from './plans.mjs'
const [, , set = 'tune', model = '@cf/google/gemma-4-26b-a4b-it', at = 'http://127.0.0.1:8799'] = process.argv
globalThis.__ME__ = null
const { module: P } = await runnerImport('./src/plans.ts'), { module: Q } = await runnerImport('./src/planPrompt.ts'), { module: D } = await runnerImport('./src/data.ts')
const sum = { tests: 0, testsFound: 0, testsWrong: 0, work: 0, workFound: 0, extra: 0, byNet: 0, in: 0, out: 0, neurons: 0 }
const kept = {}
await Promise.all(plans.filter((p) => set === 'net' || (p.tune ? 'tune' : p.fresh ? 'fresh' : p.dense ? 'dense' : p.term ? 'term' : p.term2 ? 'term2' : p.term3 ? 'term3' : p.term4 ? 'term4' : p.term5 ? 'term5' : 'held') === set).map(async (p) => {
  const plan = P.readPlan(p.text, p.block, p.letter), b = P.brief(plan, 0, Q.PLAN_INPUT), t = Date.now()
  const r = set === 'net' ? { out: { response: 'NONE' } } : await (await fetch(at, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'system', content: Q.PLAN_PROMPT }, { role: 'user', content: b.text }], temperature: 0, max_completion_tokens: Q.PLAN_OUTPUT, max_tokens: Q.PLAN_OUTPUT, chat_template_kwargs: { enable_thinking: false } }) })).json()
  r.out ??= r // a plain model server, without the test worker
  const answer = r.out?.choices?.[0]?.message?.content ?? r.out?.response ?? '', got = P.takeLabels(String(answer), b), ms = Date.now() - t
  const items = got.map((x) => ({ ...x, k: x.kind === 'test' ? 'T' : 'W', date: D.isoOf(x.day).slice(5) })), used = new Set()
  const hit = ([k, date, word], strict = true) => items.find((x) => !used.has(x) && k.includes(x.k) && (date === '*' || x.date === date) && (!strict || new RegExp(word, 'i').test(x.title + ' ' + x.quote)))
  const missed = p.expect.filter((e) => { const x = hit(e); if (x) used.add(x); sum[e[0] === 'T' ? 'tests' : 'work']++; if (x?.check && x.k === 'T') sum.byNet++; if (x) sum[e[0] === 'T' ? 'testsFound' : 'workFound']++; return !x })
  for (const m of p.maybe) for (let x; (x = hit(m)); ) used.add(x)
  const extra = items.filter((x) => !used.has(x))
  sum.testsWrong += extra.filter((x) => x.k === 'T').length; sum.extra += extra.length
  if (process.env.KEEP) kept[p.id] = answer
  const u = r.out?.usage ?? {}; sum.in += u.prompt_tokens ?? 0; sum.out += u.completion_tokens ?? 0; sum.neurons += u.neurons ?? 0
  if (set === 'net') console.log(`${p.id} days ${plan.days.length} unread ${plan.unread.length}`)
  console.log(`${missed.length || extra.length ? '!!' : 'ok'} ${p.id} ${ms} ms in ${u.prompt_tokens} out ${u.completion_tokens}${r.error ? ' ERROR ' + r.error : ''}`, missed.length ? 'MISSED ' + JSON.stringify(missed) : '', extra.length ? 'EXTRA ' + JSON.stringify(extra.map((x) => [x.k, x.date, x.title, x.check ? 'net' : ''])) : '', process.env.SHOW && (missed.length || extra.length) ? '\n' + answer : '')
}))
// PRIVATE=folder of .txt plans kept outside git: counts only, no names and no text.
if (set === 'net' && process.env.PRIVATE) {
  const fs = await import('node:fs'), dir = process.env.PRIVATE
  fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().forEach((f, i) => { const plan = P.readPlan(fs.readFileSync(`${dir}/${f}`, 'utf8')); console.log(`private ${i + 1} days ${plan?.days.length ?? 0} unread ${plan?.unread.length ?? 0}`) })
}
console.log(model, set, JSON.stringify({ ...sum, neurons: Math.round(sum.neurons) }))
if (process.env.KEEP) (await import('node:fs')).writeFileSync(process.env.KEEP, JSON.stringify(kept, null, 1))
