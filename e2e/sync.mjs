// Sign in, save, open on a second device, disagree, sign out, delete: the real auth.ts and cloud.ts against a stand-in for Supabase.
// Same setup as account.mjs. Every request to supabase.co or Google is answered here, so nothing leaves this computer.
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')
const base = process.env.URL ?? 'http://localhost:5173/'
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
let bad = 0
const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++ }

const rows = new Map(), revoked = [], b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
let down = false, verifier = true
const ids = { ann: '11111111-1111-4111-8111-111111111111', bob: '22222222-2222-4222-8222-222222222222' }
const saved = (who) => rows.get(ids[who])
const session = (who) => {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ids[who], exp, role: 'authenticated' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: who, user: { id: ids[who], aud: 'authenticated', email: `${who}@example.com`, app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' } }
}
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
async function server(route, who) {
  const q = route.request(), u = new URL(q.url()), p = u.pathname, m = q.method()
  const send = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) })
  if (m === 'OPTIONS') return send(200)
  if (down) return route.abort('internetdisconnected')
  if (p === '/auth/v1/authorize') {
    const to = u.searchParams.get('redirect_to')
    ok(u.searchParams.get('provider') === 'google' && u.searchParams.get('code_challenge') && to === new URL(base).origin, `${who}: sign-in asks for Google, with PKCE, back to this site`)
    return route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${to}/?code=${who}`)})</script>` })
  }
  if (p === '/auth/v1/token') { const b = q.postDataJSON(); if (b.auth_code) verifier &&= !!b.code_verifier; return send(200, session(b.auth_code ?? b.refresh_token)) }
  if (p === '/auth/v1/logout') { revoked.push(u.searchParams.get('scope')); return send(204) }
  let me
  try { me = JSON.parse(Buffer.from(q.headers().authorization.split('.')[1], 'base64url')).sub } catch { /* the public key is not a login */ }
  if (!me) { ok(false, `not signed in: ${m} ${p}`); return send(401, { code: '42501', message: '' }) }
  if (p === '/rest/v1/rpc/delete_my_account') { rows.delete(me); return send(204) }
  if (p !== '/rest/v1/saves') { ok(false, `unexpected ${m} ${p}`); return send(404, {}) }
  const row = rows.get(me), at = new Date().toISOString()
  if (m === 'GET') return send(200, row ? [row] : [])
  if (m === 'POST') { if (row) return send(409, { code: '23505', message: '' }); rows.set(me, { data: q.postDataJSON().data, rev: 1, updated_at: at }); return send(201, [{ rev: 1 }]) }
  if (`eq.${row?.rev}` !== u.searchParams.get('rev')) return send(200, [])
  const b = q.postDataJSON(); rows.set(me, { ...b, updated_at: at }); return send(200, [{ rev: b.rev }])
}
async function device(who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(), d = { ctx, page, who, errors: [] }
  page.on('pageerror', (e) => d.errors.push(e.message))
  await ctx.route((u) => /(^|\.)(supabase\.co|google\.com)$/.test(u.hostname), (r) => server(r, d.who))
  d.go = async (hash) => { await page.goto(`${base}#${hash}`); await page.waitForSelector('h1') }
  d.signIn = async () => { await page.goto(`${base}?signin`); await page.getByRole('button', { name: 'Sign in with Google' }).first().click() }
  d.week = () => page.evaluate(() => JSON.parse(localStorage.getItem('semita.account') ?? 'null'))
  d.keys = () => page.evaluate(() => Object.keys(localStorage))
  return d
}
const until = async (f, what) => { for (let i = 0; i < 80; i++) { if (await f().catch(() => false)) return ok(true, what); await new Promise((r) => setTimeout(r, 100)) } ok(false, what) }
// A removed course stays in the save, marked, so its old sessions keep their name.
const names = (w) => w?.courses.filter((c) => !c.off).map((c) => c.name).join() ?? ''
const click = (d, name) => d.page.getByRole('button', { name, exact: true }).click({ timeout: 5000 }).catch((e) => ok(false, `click ${name}: ${e.message.split('\n')[0]}`))

const a = await device('ann')
await a.signIn()
const course = a.page.getByRole('textbox', { name: 'Course name' })
await until(async () => a.page.url().endsWith('#setup') && await course.isVisible(), 'a new student lands in setup')
ok(verifier && !a.page.url().includes('code='), 'the code comes with its verifier and leaves the address')
await until(async () => !!saved('ann'), 'the empty week is saved online')
for (const name of ['AP Chemistry', 'Ceramics']) { await course.fill(name); await a.page.keyboard.press('Enter') }
for (let i = 0; i < 3; i++) await a.page.getByRole('button', { name: /^(Continue|Skip for now)$/ }).click()
await until(async () => saved('ann').data.ready && names(saved('ann').data) === 'AP Chemistry,Ceramics', 'setup is saved online')
await a.go('settings')
await until(async () => (await a.page.locator('body').innerText()).includes('ann@example.com'), 'the menu shows who is signed in')

const b = await device('ann')
await b.signIn()
await until(async () => names(await b.week()) === 'AP Chemistry,Ceramics', 'a second device gets the same week')
await b.page.waitForTimeout(300); ok(!b.page.url().endsWith('#setup'), 'and does not start setup again')
await b.go('connections'); await click(b, 'Remove Ceramics')
await until(async () => names(saved('ann').data) === 'AP Chemistry', 'a change on the second device is saved')
await a.page.reload()
await until(async () => names(await a.week()) === 'AP Chemistry', 'and reaches the first one')

await a.go('connections'); await a.page.waitForTimeout(800)
down = true; await a.page.getByRole('textbox', { name: 'Course name' }).fill('Drama', { timeout: 5000 }).catch(() => ok(false, 'course box')); await a.page.keyboard.press('Enter')
await until(async () => names(await a.week()) === 'AP Chemistry,Drama', 'an offline change is kept on this device')
await until(async () => /Offline/.test(await a.page.locator('body').innerText()), 'offline is shown')
rows.set(ids.ann, { ...saved('ann'), data: { ...saved('ann').data, dailyMax: 60 }, rev: saved('ann').rev + 1 }); down = false
await until(async () => a.page.getByText('Which week do you want to keep?').isVisible(), 'two different weeks: the student is asked')
const [file] = await Promise.all([a.page.waitForEvent('download', { timeout: 5000 }).catch(() => null), click(a, 'Keep the other one')])
ok(file?.suggestedFilename() === 'semita-this-device.json', 'the week not kept is downloaded first')
await until(async () => names(await a.week()) === 'AP Chemistry', 'the other week is now here')

await a.page.waitForTimeout(500)
const before = JSON.stringify(saved('ann')); a.who = 'bob'
await a.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k === 'semita.signedIn' || k.startsWith('sb-')) localStorage.removeItem(k) })
await a.signIn()
await until(async () => a.page.getByText('Another student’s week is still on this computer').isVisible(), 'another student is refused while a week is here')
ok(!saved('bob') && JSON.stringify(saved('ann')) === before, 'and nothing was mixed up online')

await b.go('settings'); await click(b, 'Sign out')
await until(async () => (await b.keys()).every((k) => ['semita.study', 'semita.theme'].includes(k)), 'signing out leaves nothing of theirs here')
ok(revoked.at(-1) === 'local' && !!saved('ann'), 'only this device is signed out, the online week stays')
b.who = 'bob'; await b.signIn()
await until(async () => b.page.url().endsWith('#setup') && !!saved('bob'), 'the next student starts in setup')
ok(names(saved('bob')?.data) === '', 'with no courses from the last one')
await b.go('settings'); await click(b, 'Delete account')
await b.page.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click({ timeout: 5000 }).catch(() => ok(false, 'confirm delete'))
await until(async () => !saved('bob') && !(await b.keys()).some((k) => k.startsWith('sb-') || k === 'semita.account'), 'deleting the account clears it here and online')
ok(!!saved('ann'), 'other students keep theirs')
for (const d of [a, b]) ok(!d.errors.length, `no page errors ${d.errors.join(' | ')}`)
await browser.close()
if (bad) process.exitCode = 1
