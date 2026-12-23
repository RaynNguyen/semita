import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test } from 'vitest'
import { zipFolder } from './zip.ts'

const tmp = mkdtempSync(join(tmpdir(), 'semita-zip-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

/** Zips a folder, checks it with the system's unzip, and returns where it unpacked. */
function unpack(folder: string, name: string) {
  const bytes = zipFolder(folder, name), file = join(tmp, name + '.zip'), out = join(tmp, name + '-out')
  writeFileSync(file, bytes)
  execFileSync('/usr/bin/unzip', ['-tq', file])
  execFileSync('python3', ['-I', '-m', 'zipfile', '-e', file, out]) // macOS unzip garbles accented names; Python reads them as written
  expect(zipFolder(folder, name).equals(bytes), 'the same files give the same zip').toBe(true)
  return join(out, name)
}

test('the download holds every file of the extension, byte for byte', () => {
  const files = readdirSync('extension').filter((f) => !f.startsWith('.')).sort(), out = unpack('extension', 'semita-extension')
  expect(readdirSync(out).sort()).toEqual(files)
  for (const f of files) expect(readFileSync(join(out, f)).equals(readFileSync(join('extension', f))), f).toBe(true)
  // Every file the extension names is one of them.
  const manifest = readFileSync('extension/manifest.json', 'utf8'), code = ['popup.html', 'background.js'].map((f) => readFileSync(join('extension', f), 'utf8')).join()
  const named = [...`${manifest}${code}`.matchAll(/["']([\w-]+\.(?:js|css|html|png))["']/g)].map((m) => m[1])
  expect(named).toEqual(expect.arrayContaining(['background.js', 'popup.html', 'popup.js', 'popup.css', 'icon.png', 'parse.js', 'read.js']))
  expect(files).toEqual(expect.arrayContaining(named))
})

test('an empty file and a name with an accent come through, a hidden file does not', () => {
  const dir = join(tmp, 'odd'); mkdirSync(dir)
  for (const [f, text] of [['a.txt', 'a'.repeat(5000)], ['b.txt', ''], ['é.txt', 'e'], ['.DS_Store', 'x']]) writeFileSync(join(dir, f), text)
  const out = unpack(dir, 'odd')
  expect(readdirSync(out).map((f) => f.normalize()).sort()).toEqual(['a.txt', 'b.txt', 'é.txt'])
  expect(readdirSync(out).map((f) => readFileSync(join(out, f), 'utf8')).sort()).toEqual(['', 'a'.repeat(5000), 'e'])
})

test('a folder inside stops the build instead of giving half a download', () => {
  const dir = join(tmp, 'deep'); mkdirSync(join(dir, 'more'), { recursive: true })
  expect(() => zipFolder(dir, 'deep')).toThrow('EISDIR')
})
