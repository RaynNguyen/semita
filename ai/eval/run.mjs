// Runs the app's real src/ai/client.ts against the local server and scores it with the fixed answers in cases.json.
// Usage, from the repo root with ai/serve.sh running: node ai/eval/run.mjs tune|held|fresh|unseen1|unseen2|unseen3|practice4|unseen4|months
// fresh: four notes pages written after the held-out run, to test the one later fix to the question prompt.
// unseen1 to unseen3: 72 more emails, 36 of them with a hidden trick, one set for each version of the later email reader.
// practice4 and unseen4: 60 mostly short emails, for the second look at plain deadlines. Only practice4 was read before scoring.
// months: 16 emails with dates from July to December, after the second look was found to know only January to June.
//
// Scoring, fixed before the first run:
// - email: exact when the returned (kind, course, date) items equal the expected ones, with none missing or extra.
//   Titles are free text, so "title ok" separately asks whether each contains the expected keyword.
// - busy: exact when the whole result is equal.
// - notes: lines equal after collapsing whitespace, out of the lines on the page, plus any extra lines.
// - questions: how many of the 4 asked for pass the app's checks. Whether the key is right is judged by a person.
import { readFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const split = process.argv[2]
if (!['tune', 'held', 'fresh', 'unseen1', 'unseen2', 'unseen3', 'practice4', 'unseen4', 'months'].includes(split)) throw new Error('Choose tune, held, fresh, unseen1, unseen2, unseen3, practice4, unseen4 or months')
const read = (name) => readFileSync(new URL(name, import.meta.url))
const cases = JSON.parse(read('cases.json'))
globalThis.__ME__ = null // the demo
const realFetch = globalThis.fetch
globalThis.fetch = (url, init) => realFetch('http://127.0.0.1:8010' + String(url).replace(/^\/ai/, ''), init)
const { module: ai } = await runnerImport('./src/ai/client.ts')
if (!(await ai.aiReady())) throw new Error('Start ai/serve.sh first')

const started = Date.now(), times = []
const timed = async (f) => { const t = Date.now(); try { return await f() } catch (e) { return { error: e.message } } finally { times.push(Date.now() - t) } }
const flat = (s) => s.replace(/\s+/g, ' ').trim()
const mine = (group) => cases[group].filter((c) => c.split === split)
const key = (x) => [x.kind, x.course, x.date].join('|')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

let exact = 0, titles = 0
for (const c of mine('emails')) {
  const got = await timed(() => ai.readEmail(c.text))
  const ok = Array.isArray(got) && same(got.map(key).sort(), c.expect.map(key).sort())
  const titleOk = ok && c.expect.every((e) => got.some((g) => key(g) === key(e) && new RegExp(e.title, 'i').test(g.title)))
  exact += ok; titles += titleOk
  console.log(ok ? 'PASS' : 'FAIL', c.id, titleOk || !ok ? '' : 'title differs', ok && titleOk ? '' : JSON.stringify(got))
}
console.log(`emails ${split}: ${exact}/${mine('emails').length} exact, ${titles} also title ok\n`)

exact = 0
for (const c of mine('busy')) {
  const got = await timed(() => ai.readBusy(c.text))
  const ok = same(got, c.expect)
  exact += ok
  console.log(ok ? 'PASS' : 'FAIL', c.id, ok ? '' : JSON.stringify(got))
}
console.log(`busy ${split}: ${exact}/${mine('busy').length} exact\n`)

let passed = 0
for (const c of mine('notes')) {
  const got = await timed(() => ai.transcribe('data:image/jpeg;base64,' + read(`pages/${c.id}.jpg`).toString('base64')))
  const lines = typeof got === 'string' ? got.split('\n').map(flat).filter(Boolean) : []
  const right = c.lines.filter((l) => lines.includes(flat(l))).length
  console.log(`notes ${c.id}: ${right}/${c.lines.length} lines exact, ${lines.length - right} other lines`, right === c.lines.length ? '' : JSON.stringify(got))
  const questions = typeof got === 'string' ? await timed(() => ai.draftQuestions(got)) : []
  if (!Array.isArray(questions)) { console.log('questions', JSON.stringify(questions)); continue }
  passed += questions.length
  for (const q of questions) console.log(`  Q ${q.prompt}\n${q.choices.map((x) => `    ${x.k === q.correct ? '*' : ' '} ${x.k} ${x.text}${x.mistake && `  [${x.mistake}]`}`).join('\n')}\n    quote: ${q.quote}`)
}
console.log(`questions ${split}: ${passed}/${mine('notes').length * 4} passed the checks`)
times.sort((a, b) => a - b)
console.log(`${times.length} calls, median ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms, total ${Math.round((Date.now() - started) / 1000)} s`)
