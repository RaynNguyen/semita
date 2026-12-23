// Two made-up school sites, a pretend Supabase, and a computer with the real extension in it. Run `npm run build` first: this serves dist/ with its real security headers.
// Every address is answered here, so nothing leaves this computer. Every person, grade and course below is invented.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
export const { chromium, webkit, devices } = await import(process.env.PLAYWRIGHT ?? 'playwright')
export const root = fileURLToPath(new URL('..', import.meta.url)), tmp = mkdtempSync(join(tmpdir(), 'semita-school-')), shots = join(root, 'e2e/shots/')
mkdirSync(shots, { recursive: true })
export let bad = 0
export const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++ }
export const S = 'https://semita.ryanguyen.com', PS = 'https://ps.school.example', SG = 'https://school.schoology.com'
export const iso = (d) => new Date(Date.now() + d * 864e5).toLocaleDateString('sv-SE')
export const us = (d) => { const [y, m, day] = iso(d).split('-'); return `${+m}/${+day}/${y.slice(2)}` }

// The two school sites. `school` is what a test changes.
export const people = { ann: { n: 101, name: 'Example, Ann' }, bob: { n: 202, name: 'Sample, Bob' } }
export const school = { changed: false, empty: false, broken: '', closed: '', labDay: 3, labScore: null, hits: [] }
export const classes = [['11', 'AP Chemistry', 'Teacher, Alex', 'B12', 'A 95'], ['12', 'Ceramics', 'Tutor, Sam', 'A3', 'B+ 88'], ['13', 'Honors Physics', 'Guide, Kim', 'C7', 'A- 91'], ['14', 'Advisory', '', '', '']]
export const login = '<title>Student Sign In</title><form action="/login"><input name="account"><input type="password" name="pw"></form>'
export const psRow = ([id, name, t, room, g]) => `<tr id="ccid_${id}"><td>${id}(A)</td><td align="left">${name}&nbsp;${t && `<a title="Details about ${t}" href="teacherinfo.html">i</a><br><a href="mailto:${t.split(',')[0].toLowerCase()}@school.example">Email ${t}</a> - Rm: ${room}`}</td>
  <td>${g ? `<a href="scores.html?frn=0040${id}&begdate=1&enddate=2&fg=Q1&schoolid=9">${g.replace(' ', '<br>')}</a>` : '[ i ]'}</td><td>${g.replace(' ', '<br>')}</td><td>1</td><td>0</td></tr>`
export const psHome = (who) => `<title>Grades and Attendance</title><ul id="tools"><li id="userName" title="${who.name}"></li></ul>
  <table class="linkDescList grid"><tr><th>Exp</th><th>Course</th><th>Q1</th><th>S1</th><th>Absences</th><th>Tardies</th></tr>${classes.map(psRow).join('')}</table>`
export const one = (id, name, day, score, flags) => ({ assignmentid: id, _assignmentsections: [{
  name, duedate: iso(day), totalpointvalue: 20, weight: 1, _assignmentcategoryassociations: [{ isprimary: true, _teachercategory: { name: 'Classwork' } }],
  _assignmentscores: score === null && !flags ? [] : [{ ...(score !== null && { scorepoints: score, scorepercent: score * 5 }), ...flags }],
}] })
export const psWork = {
  11: () => [one(1, 'Buffer lab report', school.labDay, school.labScore), one(2, 'Moles quiz', -20, 18)],
  12: () => [one(3, 'Glaze sample', 5, null)],
  13: () => [one(4, 'Motion problems', 2, null), one(5, 'Vectors sheet', -4, 0, { ismissing: true })],
}
export const history = '<table id="grades-tbl"><thead><tr><th>Date Compl</th><th>Grade Level</th><th>School</th><th>Course #</th><th>Course</th><th>Credit Earned</th><th>Credit Attempted</th><th>Grade</th></tr></thead><tr><td>06/2026</td><td>10</td><td>X</td><td>1</td><td>Geometry</td><td>1</td><td>1</td><td>A-<br></td></tr></table>'
export const sgCourse = ([id, name, work, day]) => `<li class="s-grades-course-item"><div id="s-js-gradebook-course-${id}"></div><div class="gradebook-course-title"><a>${name}<span class="visually-hidden">Course</span></a></div><table>
  <tr class="course-row"><td class="grade-column">—</td></tr><tr class="category-row" data-id="c${id}"><th class="title-column">Projects<span class="visually-hidden">Category</span></th></tr>
  <tr class="item-row" data-id="I-77${id}" data-parent-id="c${id}"><th class="title-column"><span class="title"><a href="/assignment/77${id}">${work}</a></span><span class="due-date"><span class="visually-hidden">Due </span>${us(day)} 11:59pm</span></th><td class="grade-column"><span class="no-grade">—</span></td></tr></table></li>`
// The second title is an attack: a teacher's page, or anyone who can write on one, must not run code in Semita.
export const sgHome = (who) => `<title>Grades | Schoology</title><script>window.x={"default_domain":"app.schoology.com","user":{"uid":"${who.n}"},"nav":"{\\"uid\\":${who.n},\\"name\\":\\"${who.name.replace('n', '\\\\u006e')}\\",\\"parentName\\":\\"Nobody\\"}"}</script><div id="main-content-wrapper"><ul class="s-grades">${[['900', 'AP Chemistry: Section 1', 'Buffer lab report', school.labDay], ['901', 'Ceramics: Section 2', 'Clay journal &lt;img src=x onerror=alert(1)&gt;', 6]].slice(school.empty ? 2 : 0).map(sgCourse).join('')}</ul></div>`
export const longDate = (d) => new Date(iso(d) + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const sgMaterials = (id, folder) => folder
  ? `<table><tr class="dr type-document" id="n-55${id}"><td><div class="item-title"><a href="/course/${id}/materials/gp/5">Safety sheet ${id}</a></div></td></tr></table>`
  : `<table><tr class="dr material-row-folder" id="f-5"><td><div class="folder-title"><a href="/course/${id}/materials?f=5${id}">Unit 1</a></div></td></tr>
     <tr class="dr type-assignment" id="n-88${id}"><td><div class="item-title"><a href="/assignment/88${id}">Notebook check ${id}</a></div><div class="item-subtitle">Due ${longDate(7)} at 11:59 pm</div></td></tr></table>`

// Supabase, for as much as Semita uses.
/** Who Google signs in next. */
export const google = { who: 'ann' }
export const rows = new Map(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
export const user = (who) => ({ id: `${who === 'ann' ? 1 : 2}1111111-1111-4111-8111-111111111111`, aud: 'authenticated', role: 'authenticated', email: `${who}@school.example`, app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' })
export const token = (who) => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user(who).id, exp, role: 'authenticated' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: who, user: user(who) } }
export function database(u, m, h, body) {
  const json = (status, o) => ({ status, type: 'application/json', body: o === undefined ? '' : JSON.stringify(o) })
  if (m === 'OPTIONS') return json(200)
  if (u.pathname === '/auth/v1/authorize') return { status: 200, type: 'text/html', body: `<script>location.replace(${JSON.stringify(`${u.searchParams.get('redirect_to')}/?code=${google.who}`)})</script>` }
  if (u.pathname === '/auth/v1/token') { const b = JSON.parse(body); return json(200, token(b.auth_code ?? b.refresh_token.slice(2))) }
  const me = JSON.parse(Buffer.from((h.authorization ?? '').split('.')[1] ?? 'e30', 'base64url')).sub, row = rows.get(me)
  if (!me || u.pathname !== '/rest/v1/saves') return json(401, {})
  if (m === 'GET') return json(200, row ? [row] : [])
  const at = new Date().toISOString(), b = JSON.parse(body)
  if (m === 'POST') { rows.set(me, { data: b.data, rev: 1, updated_at: at }); return json(201, [{ rev: 1 }]) }
  if (`eq.${row?.rev}` !== u.searchParams.get('rev')) return json(200, [])
  rows.set(me, { ...b, updated_at: at }); return json(200, [{ rev: b.rev }])
}
export const csp = /Content-Security-Policy: (.*)/.exec(readFileSync(join(root, 'public/_headers'), 'utf8'))[1]
export const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html', '.woff2': 'font/woff2' }
export function answer(url, m, h, body) {
  const u = new URL(url), html = (b, status = 200, more = {}) => ({ status, type: 'text/html; charset=utf-8', body: b, more })
  if (u.origin === S) {
    const f = join(root, 'dist', u.pathname === '/' ? 'index.html' : u.pathname)
    return existsSync(f) ? { status: 200, type: types[extname(f)] ?? 'application/octet-stream', body: readFileSync(f), more: { 'content-security-policy': csp } } : html('', 404)
  }
  if (u.hostname.endsWith('supabase.co')) return database(u, m, h, body)
  // A login the page's own scripts cannot see, like the real ones.
  if (u.pathname === '/enter') return html('in', 200, { 'set-cookie': `sess=${u.searchParams.get('as')}; HttpOnly; Secure; SameSite=Lax; Path=/` })
  const who = people[/sess=(\w+)/.exec(h.cookie ?? '')?.[1]]
  if (u.origin === PS) {
    if (!u.pathname.includes('favicon')) school.hits.push(m + ' ' + u.pathname)
    if (!who) return html(login)
    if (school.changed) return html('<title>PowerSchool</title><h1>A new look</h1>')
    if (u.pathname === '/guardian/home.html') return html(psHome(who))
    if (u.pathname === '/guardian/termgrades.html') return html(history)
    if (u.pathname === '/guardian/scores.html') {
      const id = u.searchParams.get('frn').slice(4)
      return school.broken === id ? html('', 500) : html(`<script>var studentFRN = '001${who.n}'</script><div data-sectionid="${id}"></div>`)
    }
    if (u.pathname === '/ws/xte/assignment/lookup') {
      const b = JSON.parse(body)
      return !h.referer ? html('', 400) : b.student_ids[0] !== who.n ? html('', 403) : { status: 200, type: 'application/json', body: JSON.stringify(psWork[b.section_ids[0]]()) }
    }
  }
  if (u.origin === SG) {
    if (!u.pathname.includes('favicon')) school.hits.push(m + ' ' + u.pathname)
    if (!who) return html('', 302, { location: 'https://accounts.google.com/signin' })
    if (u.pathname === '/grades/grades' || u.pathname === '/home') return html(sgHome(who))
    const c = /^\/course\/(\d+)\/materials/.exec(u.pathname)
    if (c?.[1] === school.closed) return html('', 403)
    if (c) return html(sgMaterials(c[1], u.searchParams.get('f')))
  }
  return html('<h1>page</h1>')
}
export const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(tmp, 'k'), '-out', join(tmp, 'c'), '-days', '2', '-subj', '/CN=test'], { stdio: 'ignore' })
export const server = https.createServer({ key: readFileSync(join(tmp, 'k')), cert: readFileSync(join(tmp, 'c')) }, (q, r) => {
  let body = ''
  q.on('data', (d) => { body += d }).on('end', () => {
    const a = answer('https://' + q.headers.host + q.url, q.method, q.headers, body)
    r.writeHead(a.status, { 'content-type': a.type, ...(q.headers.host.endsWith('supabase.co') && cors), ...a.more }).end(a.body)
  })
}).listen(0)

// Nobody can press Chrome's own question in a hidden browser, so the test copy starts with these two sites allowed. Nothing else in it differs.
export const ext = join(tmp, 'ext')
// It is the file a student downloads, not the folder in the repo.
execFileSync('unzip', ['-q', join(root, 'dist/semita-extension.zip'), '-d', tmp]); cpSync(join(tmp, 'semita-extension'), ext, { recursive: true })
export const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')))
manifest.host_permissions = [PS + '/*', SG + '/*']
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest))
export const executable = process.env.CHROME ? { executablePath: process.env.CHROME } : {}
/** Sends a browser to the server above for every address. */
export const here = [`--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, '--ignore-certificate-errors']
export const computer = await chromium.launchPersistentContext(join(tmp, 'profile'), {
  headless: false, viewport: { width: 1280, height: 900 }, ...executable, ignoreHTTPSErrors: true,
  args: ['--headless=new', '--disable-extensions-except=' + ext, '--load-extension=' + ext, ...here],
})
computer.setDefaultTimeout(6000)
export const worker = computer.serviceWorkers()[0] ?? await computer.waitForEvent('serviceworker')
export const stored = (k) => worker.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k)
/** Makes the last read look older, so the next visit reads again. */
export const age = (k) => worker.evaluate(async (key) => { const v = (await chrome.storage.local.get(key))[key]; await chrome.storage.local.set({ [key]: { ...v, at: v.at - 40 * 60000 } }) }, k)
export const until = async (f, what, n = 80) => {
  for (let i = 0; i < n; i++) { if (await Promise.resolve().then(f).catch(() => false)) return ok(true, what); await new Promise((r) => setTimeout(r, 100)) }
  ok(false, what)
}
export const errors = []
export const watch = (p, name) => { p.on('pageerror', (e) => errors.push(name + ': ' + e.message)); p.on('dialog', (d) => { errors.push(name + ': a script from a school page ran'); void d.dismiss() }) }
export const db = (who = 'ann') => rows.get(user(who).id)?.data
export const open = async (p, hash) => { await p.goto(S + '/#' + hash); await p.waitForSelector('h1') }
export const visit = async (url) => { const p = await computer.newPage(); watch(p, 'school'); await p.goto(url); return p }
export const text = (p) => p.locator('main').innerText()
export const item = (title) => db().deadlines.find((d) => d.title === title)
export const comeBack = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
export const shot = (p, name) => p.screenshot({ path: shots + 'school-' + name + '.png', fullPage: true })
export const done = async () => {
  await computer.close(); server.close(); server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true })
  console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0)
}
