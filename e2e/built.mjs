// The built site itself: its security headers, what they let through, and how much a visitor downloads. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/built.mjs
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { done, engine, go, ok, root, S, until, world } from './site.mjs'

const file = (name) => readFileSync(join(root, name))
const headers = String(file('dist/_headers')), html = String(file('dist/index.html'))
const assets = readdirSync(join(root, 'dist/assets'))
/** Every header line under every block whose address matches. */
const at = (path) => {
  const out = []
  let on = false
  for (const line of headers.split('\n')) {
    if (line.startsWith('/')) on = line.trim().endsWith('*') ? path.startsWith(line.trim().slice(0, -1)) : line.trim() === path
    else if (on && line.startsWith('  ')) out.push(line.trim())
  }
  return out.join('\n')
}
const csp = /Content-Security-Policy: (.*)/.exec(at('/'))?.[1] ?? ''
const rule = Object.fromEntries(csp.split(';').map((r) => r.trim().split(' ')).map(([name, ...v]) => [name, v]))
const supabase = /export const URL = '([^']+)'/.exec(String(file('src/auth.ts')))[1]
const outside = Object.values(rule).flat().filter((v) => v.startsWith('https://')).map((v) => new URL(v).host)

console.log(`-- the headers, ${engine}`)
ok(headers === String(file('public/_headers')), 'the built headers are the ones in public/')
ok(!/<script(?![^>]*\ssrc=)/.test(html) && !/<[^>]*\son[a-z]+=/i.test(html), 'the page has no inline script or handler')
ok(rule['connect-src']?.join(' ') === `'self' ${supabase} https://docs.googleapis.com https://sheets.googleapis.com`, 'the only outside addresses the app may call are the database in auth.ts and Google’s two file readers')
ok(rule['script-src']?.join(' ') === "'self' https://accounts.google.com/gsi/client https://apis.google.com" && rule['frame-src']?.join(' ') === 'https://www.youtube-nocookie.com https://docs.google.com', 'the only outside scripts and frames are Google’s sign-in and file picker, and the video player')
ok(['frame-ancestors', 'object-src'].every((k) => rule[k]?.join() === "'none'") && rule['base-uri']?.join() === "'self'", 'no framing, no plugins, no other base')
ok(!/unsafe-/.test((rule['script-src'] ?? rule['default-src'] ?? ['unsafe-']).join()) && at('/').includes('X-Content-Type-Options: nosniff'), 'no inline or eval scripts, and nosniff')
ok(/Cache-Control: .*must-revalidate, no-transform/.test(at('/')), 'the page is asked for again every time, unchanged')
ok(/immutable/.test(at('/assets/x')) && assets.every((f) => /-[\w-]{8}\.\w+$/.test(f)), 'what is kept for a year has a hash in its name')
ok(!/immutable|max-age=31536000/.test(at('/semita-extension.zip')), 'the extension download is not kept for a year')

// The sizes on December 23 plus 5%, gzip level 6. These catch a sudden jump, like a library pulled in by accident.
// The app script's limit was raised twice on December 24: from 271,500 for small fixes, and from 275,000 when the reader of daily plans learned the ways teachers write them.
// Raised again on December 25 with the styles (from 285,000 and 10,100): My week, event details, the homework table, grade history and one Econ class added 10 KB of the app's own code, no library.
const gz = (name) => gzipSync(file(name), { level: 6 }).length
const scripts = assets.filter((f) => f.endsWith('.js')), login = scripts.filter((f) => file('dist/assets/' + f).includes('GoTrueClient'))
const main = /src="\/assets\/([^"]+\.js)"/.exec(html)[1], css = /href="\/assets\/([^"]+\.css)"/.exec(html)[1]
ok(login.length === 1 && login[0] !== main && !html.includes(login[0]), 'the account code is a file of its own that the page does not load')
for (const [what, size, budget] of [
  ['app script (gzip)', gz('dist/assets/' + main), 304_000], ['account script (gzip)', gz('dist/assets/' + login[0]), 59_200],
  ['styles (gzip)', gz('dist/assets/' + css), 10_900], ['index.html', html.length, 1_000],
  ['extension zip', file('dist/semita-extension.zip').length, 17_500], ['topics.json', file('src/topics.json').length, 82_600],
]) ok(size <= budget, `${what}: ${size} of ${budget}`)

console.log(`-- in the browser, ${engine}`)
const w = world('2027-03-01T16:00:00Z')
async function open(signedIn) {
  const ctx = await w.device()
  await ctx.addInitScript((yes) => {
    if (yes) localStorage.setItem('semita.signedIn', '1')
    globalThis.blocked = []
    addEventListener('securitypolicyviolation', (e) => blocked.push(`${e.effectiveDirective} ${e.blockedURI}`), true)
  }, signedIn)
  return w.page(ctx)
}
const violations = []
const note = async (p) => violations.push(...await p.evaluate(() => blocked.splice(0)))
try {
  const p = await open(false)
  await p.goto(S + '/'); await p.waitForSelector('h1')
  for (const name of ['Plan', 'Homework', 'Classes', 'Practice', 'Inbox', 'Notes', 'Courses & accounts', 'Settings', 'Today']) {
    await p.getByRole('navigation').getByRole('button', { name, exact: true }).click(); await p.waitForSelector('h1')
  }
  await note(p)
  const asked = w.hits.map((h) => h.split(' ')[1])
  ok(asked.every((u) => u.startsWith(S) || u.startsWith('data:') || u.startsWith('blob:')), 'nine screens of the demo ask no other host: ' + asked.filter((u) => !u.startsWith(S)).slice(0, 3))
  const fetched = asked.filter((u) => /\.(js|css)$/.test(u))
  ok(!fetched.some((u) => u.endsWith(login[0])) && new Set(fetched).size === fetched.length, 'the demo never fetches the account code, and each file once')
  await go(p, 'classes/Statistics/5.1'); await p.getByRole('button', { name: /: play / }).first().click()
  await until(() => w.hits.some((h) => h.includes('youtube-nocookie.com/embed')), 'the video player is let in')
  w.extra = async (u) => (u.hostname === 'i.ytimg.com' ? { status: 200, type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' } : null)
  await go(p, 'classes/Statistics/5'); await p.getByRole('button', { name: /video/i }).first().click()
  await until(() => p.locator('main img').evaluateAll((l) => l.length > 0 && l.every((i) => i.naturalWidth > 0)), 'a video list shows its pictures')
  await note(p)
  await go(p, 'notes'); await p.getByRole('button', { name: /sample/i }).first().click()
  await until(() => p.locator('main img[src^="blob:"]').evaluate((i) => i.naturalWidth > 0), 'the sample photo is drawn')
  await note(p)
  await go(p, 'homework'); await p.getByRole('checkbox', { name: /Vocab/ }).first().click() // the demo saves nothing until a change
  await go(p, 'connections'); await go(p, 'settings')
  const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export my data' }).click()])
  ok(download.suggestedFilename() === 'semita-data.json', 'the export downloads')
  await go(p, 'privacy'); await note(p)
  const q = await open(true)
  await q.goto(S + '/'); await q.waitForSelector('h1')
  await until(() => w.hits.some((h) => h.endsWith(login[0])), 'a signed-in device loads the account code')
  await q.waitForTimeout(500); await note(q)
  ok(!violations.length && !w.errors.length, 'nothing was blocked: ' + [...new Set([...violations, ...w.errors])].join(' | '))
  const hosts = w.hits.map((h) => new URL(h.split(' ')[1])).filter((u) => u.protocol === 'https:' && u.origin !== S).map((u) => u.host)
  ok(hosts.every((h) => outside.includes(h)), 'every host asked is named in the header: ' + [...new Set(hosts)])

  // Control: without the header, everything above would pass.
  const tried = await p.evaluate(async (ours) => {
    await fetch('https://other.test/x').catch(() => {})
    await fetch(ours + '/auth/v1/logout').catch(() => {})
    const s = document.createElement('script'); s.textContent = 'globalThis.ran = 1'; document.body.append(s)
    await new Promise((r) => setTimeout(r, 300))
    return { blocked, ran: globalThis.ran }
  }, supabase)
  ok(tried.blocked.some((b) => b.startsWith('connect-src https://other.test')) && !tried.blocked.some((b) => b.includes('supabase')), 'another host is blocked, the database is not: ' + tried.blocked)
  ok(!tried.ran && tried.blocked.some((b) => b.startsWith('script-src')), 'an inline script is blocked')
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
