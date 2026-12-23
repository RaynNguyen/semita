// Breaks the extension on purpose, one place at a time, and checks that a browser test notices. Works on copies in a temporary folder.
// PLAYWRIGHT=<playwright/index.mjs> CHROME=<a full Chrome for Testing> node e2e/mutants-browser.mjs [part of an id]
import { execFile } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const LANES = 3, only = process.argv[2] ?? ''
// id, file, text to find once, text to put there, the script, and the check that must notice: on a busy computer another one can fail by itself.
const list = [
  ['same', 'extension/read.js', 'const MINUTES = 30', 'const MINUTES = 30', 'school-more', ''], // the runner itself: nothing broken, nothing noticed
  ['left', 'extension/background.js', '  await chrome.storage.local.set({ left: Date.now() })', '', 'school', 'and from the extension, for good'],
  ['day-first', 'extension/parse.js', 'day === month ? !!before : day', 'day', 'school', 'a school that writes the day first is remembered'],
  ['emptied', 'extension/read.js', "if (emptied(old, main.who, main.courses, main.work)) changed('The grades page')", '', 'school-more', 'suddenly shows no courses'],
  ['minutes', 'extension/read.js', 'const MINUTES = 30', 'const MINUTES = 0', 'school', 'a second visit soon after reads nothing more'],
  ['subtitle', 'extension/parse.js', "text(tr.querySelector('.item-subtitle'))", 'text(tr)', 'school', 'due dates, times, and what is inside folders'],
  ['fresh', 'extension/read.js', "if (fresh && kind === 'powerschool') return", 'if (fresh) return', 'school-more', 'goes on with the materials'],
  ['term', 'extension/parse.js', 'else if (h.length === 1 && r.children.length === 1) term = c[0]', 'else if (false) term = c[0]', 'school', 'grades grouped under their term are read too'],
].filter(([id]) => id.includes(only) || id === 'same')
const run = (dir, ...args) => new Promise((done) => execFile('node', args, { cwd: dir, timeout: 150_000 }, (e, out, err) => done({ out, code: e?.code ?? (e ? 'time limit' : 0), err })))
let bad = 0
async function one([id, file, before, after, script, by]) {
  const dir = mkdtempSync(join(tmpdir(), 'semita-ext-'))
  for (const p of ['src', 'server', 'public', 'extension', 'e2e', 'dist', 'package.json']) cpSync(p, join(dir, p), { recursive: true })
  symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'))
  const clean = readFileSync(join(dir, file), 'utf8')
  if (clean.split(before).length !== 2) { bad++; return console.log('FAIL', id, `the text is not in ${file} once`) }
  writeFileSync(join(dir, file), clean.replace(before, () => after))
  await run(dir, '-e', "import('./server/zip.ts').then((z) => require('fs').writeFileSync('dist/semita-extension.zip', z.zipFolder('extension', 'semita-extension')))")
  const r = await run(dir, `e2e/${script}.mjs`), fails = r.out.split('\n').filter((l) => l.startsWith('FAIL')), noticed = fails.find((l) => l.includes(by))
  // A script that stops without a FAIL line says nothing about the break.
  const got = noticed ? 'KILLED' : r.code && !fails.length ? 'STOPPED' : fails.length ? 'ANOTHER CHECK FAILED' : 'SURVIVED', ok = got === (by ? 'KILLED' : 'SURVIVED')
  if (!ok) bad++
  console.log(ok ? 'PASS' : 'FAIL', id, got, noticed ?? fails[0] ?? String(r.err).slice(-160))
}
await Promise.all(Array.from({ length: LANES }, async () => { for (let m; (m = list.shift());) await one(m) }))
console.log(bad ? `${bad} problems` : 'all noticed')
process.exit(bad ? 1 : 0)
