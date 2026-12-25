// The built site with its real security headers, and a pretend Supabase for several made-up students. Everything is answered here: nothing leaves this computer.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const pw = await import(process.env.PLAYWRIGHT ?? 'playwright')
export const root = fileURLToPath(new URL('..', import.meta.url)), engine = process.env.ENGINE ?? 'chromium', S = 'https://semita.ryanguyen.com'
const shots = join(root, 'e2e/shots/')
mkdirSync(shots, { recursive: true })
export const browser = await pw[engine].launch(engine === 'chromium' && process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const csp = /Content-Security-Policy: (.*)/.exec(readFileSync(join(root, 'dist/_headers'), 'utf8'))[1]
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
let bad = 0
export const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++ }
export const until = async (f, what, n = 60) => {
  for (let i = 0; i < n; i++) { if (await Promise.resolve().then(f).catch(() => false)) return what && ok(true, what); await new Promise((r) => setTimeout(r, 100)) }
  ok(false, what ?? 'waited too long')
}
export const done = async () => { await browser.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0) }

/** One world: a clock, a database and who Google signs in next. */
export function world(start) {
  const w = { now: new Date(start).getTime(), who: 'ann', rows: new Map(), down: false, holdRead: null, held: 0, refreshed: 0, hits: [], errors: [] }
  const id = (who) => `${who === 'ann' ? 1 : 2}1111111-1111-4111-8111-111111111111`
  const token = (who) => {
    const exp = Math.floor(w.now / 1000) + 3600, user = { id: id(who), aud: 'authenticated', role: 'authenticated', email: `${who}@school.example`, app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' }
    return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r-' + who, user }
  }
  w.row = (who = 'ann') => w.rows.get(id(who))
  w.data = (who = 'ann') => w.row(who)?.data
  w.write = (who, change) => { const r = w.row(who); w.rows.set(id(who), { data: change(structuredClone(r.data)), rev: r.rev + 1, updated_at: new Date(w.now).toISOString() }) }
  async function database(u, m, h, body) {
    const json = (status, o) => ({ status, type: 'application/json', body: o === undefined ? '' : JSON.stringify(o) })
    if (m === 'OPTIONS') return json(200)
    if (u.pathname === '/auth/v1/authorize') return { status: 200, type: 'text/html', body: `<script>location.replace(${JSON.stringify(`${u.searchParams.get('redirect_to')}/?code=${w.who}`)})</script>` }
    if (u.pathname === '/auth/v1/token') {
      const b = JSON.parse(body)
      if (b.refresh_token) w.refreshed++
      return json(200, token(b.auth_code ?? b.refresh_token.slice(2)))
    }
    if (u.pathname === '/auth/v1/logout') return json(204)
    if (w.down) return null
    if (m === 'GET' && w.holdRead) { w.held++; await w.holdRead }
    const claims = JSON.parse(Buffer.from((h.authorization ?? '').split('.')[1] ?? 'e30', 'base64url')), me = claims.sub, row = w.rows.get(me)
    if (!me || u.pathname !== '/rest/v1/saves') return json(401, {})
    if (claims.exp * 1000 < w.now) return json(401, { code: 'PGRST301', message: 'JWT expired' })
    if (m === 'GET') return json(200, row ? [row] : [])
    const at = new Date(w.now).toISOString(), b = JSON.parse(body)
    if (m === 'POST') { w.rows.set(me, { data: b.data, rev: 1, updated_at: at }); return json(201, [{ rev: 1 }]) }
    if (`eq.${row?.rev}` !== u.searchParams.get('rev')) return json(200, [])
    w.rows.set(me, { ...b, updated_at: at }); return json(200, [{ rev: b.rev }])
  }
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  w.extra = null // a test's own answer for some addresses
  async function reply(r) {
    const q = r.request(), u = new URL(q.url()), m = q.method()
    if (u.protocol === 'blob:') return r.continue() // the page's own picture, in memory
    w.hits.push(`${m} ${u.href}`)
    const mine = await w.extra?.(u, q)
    const f = join(root, 'dist', u.pathname === '/' ? 'index.html' : u.pathname)
    const x = mine ?? (u.hostname.endsWith('supabase.co') ? await database(u, m, await q.allHeaders().catch(() => ({})), q.postData() ?? '')
      : u.origin === S || u.hostname === 'localhost' ? (existsSync(f) ? { status: 200, type: types[extname(f)] ?? 'application/octet-stream', body: readFileSync(f), more: { 'content-security-policy': csp } } : { status: 404, type: 'text/html', body: '' })
        : { status: 200, type: 'text/html', body: '' })
    if (!x) return r.abort().catch(() => {})
    await r.fulfill({ status: x.status, body: x.body, headers: { 'content-type': x.type, ...(u.hostname.endsWith('supabase.co') && cors), ...x.more } }).catch(() => {}) // the page may be gone
  }
  /** A browser of its own: another device. */
  w.device = async (options = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'UTC', acceptDownloads: true, ...options })
    ctx.setDefaultTimeout(6000)
    await ctx.route('**/*', reply)
    return ctx
  }
  w.page = async (ctx, name = 'page') => {
    const p = await ctx.newPage()
    // WebKit says this when a page is left while a request is under way. A request that is really blocked fails the checks on what was saved.
    p.on('pageerror', (e) => { if (engine !== 'webkit' || !/due to access control checks/.test(e.message)) w.errors.push(`${name}: ${e.message}`) })
    p.on('dialog', (d) => { w.errors.push(`${name}: a script ran`); void d.dismiss() })
    p.on('console', (m) => { if (/Content Security Policy|Content-Security-Policy/.test(m.text())) w.errors.push(`${name}: ${m.text().slice(0, 200)}`) })
    await p.clock.install({ time: new Date(w.now) })
    return p
  }
  /** Moves the clock for the database and these pages. */
  w.travel = async (time, ...pages) => { w.now = new Date(time).getTime(); for (const p of pages) await p.clock.setSystemTime(new Date(w.now)) }
  return w
}
/** Only the part after # changes, so the old screen's heading is still there for a moment. */
export const go = async (p, hash) => { await p.goto(`${S}/#${hash}`); await p.waitForTimeout(120); await p.waitForSelector('h1') }
export const text = (p) => p.locator('main').innerText()
export const comeBack = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
export const local = (p, key = 'semita.account') => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key)
export const shot = (p, name) => p.screenshot({ path: `${shots}${engine}-${name}.png`, fullPage: true })
/** Signs in as the student Google has, and if they are new, goes through setup with these courses. */
export async function enter(p, courses = []) {
  await p.goto(S + '/'); await p.getByRole('button', { name: /^Sign in/ }).first().click()
  await p.waitForFunction(() => localStorage.getItem('semita.account'))
  if (!courses.length) return
  const box = p.getByRole('textbox', { name: 'Course name' })
  await box.waitFor()
  for (const c of courses) { await box.fill(c); await p.keyboard.press('Enter') }
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: /^(Continue|Skip for now)$/ }).click()
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('semita.account')).ready)
}
