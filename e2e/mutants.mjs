// Breaks the code on purpose, one place at a time, and checks that a test notices. Works on copies in a temporary folder, never on this one.
// node e2e/mutants.mjs [part of an id]
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const parts = ['src', 'server', 'worker', 'ai/eval', 'public', 'extension', 'package.json'], LANES = 4
const only = process.argv[2] ?? ''
const list = readFileSync('e2e/mutants.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [id, file, before, after, tests] = l.split(' ~~ ')
  return { id, file, before: before.replaceAll('⏎', '\n'), after: (after ?? '').trim().replaceAll('⏎', '\n'), tests: tests?.split(' ') }
})
// The runner is checked too: an unchanged file must survive, and a file that cannot load is not a catch.
list.unshift({ id: 'runner-same', file: 'src/due.ts', before: 'export function groupsOf(', after: 'export function groupsOf(', tests: ['src/due.test.ts'], want: 'SURVIVED' },
  { id: 'runner-typo', file: 'src/due.ts', before: 'export function groupsOf(', after: 'export function ((', tests: ['src/due.test.ts'], want: 'BROKEN' })
const files = (path) => (statSync(path).isDirectory() ? readdirSync(path).flatMap((f) => files(join(path, f))) : [path])
const print = () => createHash('sha256').update(parts.flatMap(files).map((f) => f + createHash('sha256').update(readFileSync(f)).digest('hex')).join()).digest('hex')
const mark = print()

function lane() {
  const dir = mkdtempSync(join(tmpdir(), 'semita-mutants-'))
  for (const p of parts) cpSync(p, join(dir, p), { recursive: true })
  symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'))
  writeFileSync(join(dir, 'vite.config.js'), "export default { cacheDir: './cache', define: { __ME__: 'null' } }\n")
  return dir
}
const run = (dir, tests) => new Promise((done) => {
  execFile(join(dir, 'node_modules/.bin/vitest'), ['run', ...tests, '--reporter=json', '--outputFile=out.json'], { cwd: dir, timeout: 60_000 }, (error) => {
    if (error?.killed) return done({ failed: ['time limit'] })
    let out
    try { out = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) } catch { return done({ broken: true }) }
    writeFileSync(join(dir, 'out.json'), '')
    const all = out.testResults.flatMap((f) => f.assertionResults), failed = all.filter((t) => t.status === 'failed')
    done({ broken: !failed.length && (!all.length || out.testResults.some((f) => f.status === 'failed')), failed: failed.map((t) => t.title), random: failed.length > 0 && failed.every((t) => t.failureMessages.join().includes('Property failed')) })
  })
})
let bad = 0, killed = 0
const say = (ok, ...text) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', ...text) }
async function mutant(dir, m) {
  const path = join(dir, m.file), clean = readFileSync(path, 'utf8')
  const found = clean.split(m.before).length - 1
  if (found !== 1 || !m.tests) return say(false, m.id, `the text is in ${m.file} ${found} times, not once`)
  writeFileSync(path, clean.replace(m.before, () => m.after))
  let r = await run(dir, m.tests)
  // A random test may only have been lucky, so it has to notice three times.
  for (let i = 0; i < 2 && r.random; i++) { const again = await run(dir, m.tests); if (!again.failed?.length) r = { lucky: true }; else r.failed = again.failed }
  writeFileSync(path, clean)
  const got = r.broken ? 'BROKEN' : r.lucky ? 'LUCKY' : r.failed.length ? 'KILLED' : 'SURVIVED'
  if (got === 'KILLED') killed++
  say(got === (m.want ?? 'KILLED'), m.id, got, r.failed?.[0] ? `by "${r.failed[0]}"` : '')
}
const chosen = list.filter((m) => m.id.includes(only) || m.want), lanes = Array.from({ length: LANES }, lane)
const base = await run(lanes[0], [...new Set(chosen.flatMap((m) => m.tests ?? []))])
if (base.broken || base.failed.length) { console.log('FAIL the tests do not pass before anything is broken', base.failed); process.exit(2) }
await Promise.all(lanes.map(async (dir) => { for (let m; (m = chosen.shift());) await mutant(dir, m) }))
say(print() === mark, 'this folder was not changed')
console.log(`${killed} faults noticed, ${bad} problems`)
process.exit(bad ? 1 : 0)
