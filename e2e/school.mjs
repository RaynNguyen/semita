// The real extension, from two made-up school sites to a student's phone. Run `npm run build` first: this serves dist/ with its real security headers.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/full/chromium] [PHONE=webkit] node e2e/school.mjs
// Every address is answered here, so nothing leaves this computer. Every person, grade and course below is invented.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const { chromium, webkit, devices } = await import(process.env.PLAYWRIGHT ?? 'playwright')
const root = fileURLToPath(new URL('..', import.meta.url)), tmp = mkdtempSync(join(tmpdir(), 'semita-school-')), shots = join(root, 'e2e/shots/')
mkdirSync(shots, { recursive: true })
let bad = 0
const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++ }
const S = 'https://semita.ryanguyen.com', PS = 'https://ps.school.example', SG = 'https://school.schoology.com'
const iso = (d) => new Date(Date.now() + d * 864e5).toLocaleDateString('sv-SE')
const us = (d) => { const [y, m, day] = iso(d).split('-'); return `${+m}/${+day}/${y.slice(2)}` }

// The two school sites. `school` is what a test changes.
const people = { ann: { n: 101, name: 'Example, Ann' }, bob: { n: 202, name: 'Sample, Bob' } }
const school = { changed: false, broken: '', closed: '', labDay: 3, labScore: null, hits: [] }
const classes = [['11', 'AP Chemistry', 'Teacher, Alex', 'B12', 'A 95'], ['12', 'Ceramics', 'Tutor, Sam', 'A3', 'B+ 88'], ['13', 'Honors Physics', 'Guide, Kim', 'C7', 'A- 91'], ['14', 'Advisory', '', '', '']]
const login = '<title>Student Sign In</title><form action="/login"><input name="account"><input type="password" name="pw"></form>'
const psRow = ([id, name, t, room, g]) => `<tr id="ccid_${id}"><td>${id}(A)</td><td align="left">${name}&nbsp;${t && `<a title="Details about ${t}" href="teacherinfo.html">i</a><br><a href="mailto:${t.split(',')[0].toLowerCase()}@school.example">Email ${t}</a> - Rm: ${room}`}</td>
  <td>${g ? `<a href="scores.html?frn=0040${id}&begdate=1&enddate=2&fg=Q1&schoolid=9">${g.replace(' ', '<br>')}</a>` : '[ i ]'}</td><td>${g.replace(' ', '<br>')}</td><td>1</td><td>0</td></tr>`
const psHome = (who) => `<title>Grades and Attendance</title><ul id="tools"><li id="userName" title="${who.name}"></li></ul>
  <table class="linkDescList grid"><tr><th>Exp</th><th>Course</th><th>Q1</th><th>S1</th><th>Absences</th><th>Tardies</th></tr>${classes.map(psRow).join('')}</table>`
const one = (id, name, day, score, flags) => ({ assignmentid: id, _assignmentsections: [{
  name, duedate: iso(day), totalpointvalue: 20, weight: 1, _assignmentcategoryassociations: [{ isprimary: true, _teachercategory: { name: 'Classwork' } }],
  _assignmentscores: score === null && !flags ? [] : [{ ...(score !== null && { scorepoints: score, scorepercent: score * 5 }), ...flags }],
}] })
const psWork = {
  11: () => [one(1, 'Buffer lab report', school.labDay, school.labScore), one(2, 'Moles quiz', -20, 18)],
  12: () => [one(3, 'Glaze sample', 5, null)],
  13: () => [one(4, 'Motion problems', 2, null), one(5, 'Vectors sheet', -4, 0, { ismissing: true })],
}
const history = '<table id="grades-tbl"><thead><tr><th>Date Compl</th><th>Grade Level</th><th>School</th><th>Course #</th><th>Course</th><th>Credit Earned</th><th>Credit Attempted</th><th>Grade</th></tr></thead><tr><td>06/2026</td><td>10</td><td>X</td><td>1</td><td>Geometry</td><td>1</td><td>1</td><td>A-<br></td></tr></table>'
const sgCourse = ([id, name, work, day]) => `<li class="s-grades-course-item"><div id="s-js-gradebook-course-${id}"></div><div class="gradebook-course-title"><a>${name}<span class="visually-hidden">Course</span></a></div><table>
  <tr class="course-row"><td class="grade-column">—</td></tr><tr class="category-row" data-id="c${id}"><th class="title-column">Projects<span class="visually-hidden">Category</span></th></tr>
  <tr class="item-row" data-id="I-77${id}" data-parent-id="c${id}"><th class="title-column"><span class="title"><a href="/assignment/77${id}">${work}</a></span><span class="due-date"><span class="visually-hidden">Due </span>${us(day)} 11:59pm</span></th><td class="grade-column"><span class="no-grade">—</span></td></tr></table></li>`
// The second title is an attack: a teacher's page, or anyone who can write on one, must not run code in Semita.
const sgHome = (who) => `<title>Grades | Schoology</title><script>window.x={"default_domain":"app.schoology.com","user":{"uid":"${who.n}"}}</script><div id="main-content-wrapper"><ul class="s-grades">${[['900', 'AP Chemistry: Section 1', 'Buffer lab report', school.labDay], ['901', 'Ceramics: Section 2', 'Clay journal &lt;img src=x onerror=alert(1)&gt;', 6]].map(sgCourse).join('')}</ul></div>`
const longDate = (d) => new Date(iso(d) + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
const sgMaterials = (id, folder) => folder
  ? `<table><tr class="dr type-document" id="n-55${id}"><td><div class="item-title"><a href="/course/${id}/materials/gp/5">Safety sheet ${id}</a></div></td></tr></table>`
  : `<table><tr class="dr material-row-folder" id="f-5"><td><div class="folder-title"><a href="/course/${id}/materials?f=5${id}">Unit 1</a></div></td></tr>
     <tr class="dr type-assignment" id="n-88${id}"><td><div class="item-title"><a href="/assignment/88${id}">Notebook check ${id}</a></div><div class="item-subtitle">Due ${longDate(7)} at 11:59 pm</div></td></tr></table>`

// Supabase, for as much as Semita uses.
const rows = new Map(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const user = (who) => ({ id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: `${who}@school.example`, app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' })
const token = (who) => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user(who).id, exp, role: 'authenticated' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: who, user: user(who) } }
function database(u, m, h, body) {
  const json = (status, o) => ({ status, type: 'application/json', body: o === undefined ? '' : JSON.stringify(o) })
  if (m === 'OPTIONS') return json(200)
  if (u.pathname === '/auth/v1/authorize') return { status: 200, type: 'text/html', body: `<script>location.replace(${JSON.stringify(`${u.searchParams.get('redirect_to')}/?code=ann`)})</script>` }
  if (u.pathname === '/auth/v1/token') return json(200, token('ann'))
  const me = JSON.parse(Buffer.from((h.authorization ?? '').split('.')[1] ?? 'e30', 'base64url')).sub, row = rows.get(me)
  if (!me || u.pathname !== '/rest/v1/saves') return json(401, {})
  if (m === 'GET') return json(200, row ? [row] : [])
  const at = new Date().toISOString(), b = JSON.parse(body)
  if (m === 'POST') { rows.set(me, { data: b.data, rev: 1, updated_at: at }); return json(201, [{ rev: 1 }]) }
  if (`eq.${row?.rev}` !== u.searchParams.get('rev')) return json(200, [])
  rows.set(me, { ...b, updated_at: at }); return json(200, [{ rev: b.rev }])
}
const csp = /Content-Security-Policy: (.*)/.exec(readFileSync(join(root, 'public/_headers'), 'utf8'))[1]
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html', '.woff2': 'font/woff2' }
function answer(url, m, h, body) {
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
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(tmp, 'k'), '-out', join(tmp, 'c'), '-days', '2', '-subj', '/CN=test'], { stdio: 'ignore' })
const server = https.createServer({ key: readFileSync(join(tmp, 'k')), cert: readFileSync(join(tmp, 'c')) }, (q, r) => {
  let body = ''
  q.on('data', (d) => { body += d }).on('end', () => {
    const a = answer('https://' + q.headers.host + q.url, q.method, q.headers, body)
    r.writeHead(a.status, { 'content-type': a.type, ...(q.headers.host.endsWith('supabase.co') && cors), ...a.more }).end(a.body)
  })
}).listen(0)

// Nobody can press Chrome's own question in a hidden browser, so the test copy starts with these two sites allowed. Nothing else in it differs.
const ext = join(tmp, 'ext')
// It is the file a student downloads, not the folder in the repo.
execFileSync('unzip', ['-q', join(root, 'dist/semita-extension.zip'), '-d', tmp]); cpSync(join(tmp, 'semita-extension'), ext, { recursive: true })
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')))
manifest.host_permissions = [PS + '/*', SG + '/*']
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest))
const executable = process.env.CHROME ? { executablePath: process.env.CHROME } : {}
const computer = await chromium.launchPersistentContext(join(tmp, 'profile'), {
  headless: false, viewport: { width: 1280, height: 900 }, ...executable, ignoreHTTPSErrors: true,
  args: ['--headless=new', '--disable-extensions-except=' + ext, '--load-extension=' + ext, `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, '--ignore-certificate-errors'],
})
computer.setDefaultTimeout(6000)
const worker = computer.serviceWorkers()[0] ?? await computer.waitForEvent('serviceworker')
const stored = (k) => worker.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k)
/** Makes the last read look older, so the next visit reads again. */
const age = (k) => worker.evaluate(async (key) => { const v = (await chrome.storage.local.get(key))[key]; await chrome.storage.local.set({ [key]: { ...v, at: v.at - 40 * 60000 } }) }, k)
const until = async (f, what, n = 80) => {
  for (let i = 0; i < n; i++) { if (await Promise.resolve().then(f).catch(() => false)) return ok(true, what); await new Promise((r) => setTimeout(r, 100)) }
  ok(false, what)
}
const errors = []
const watch = (p, name) => { p.on('pageerror', (e) => errors.push(name + ': ' + e.message)); p.on('dialog', (d) => { errors.push(name + ': a script from a school page ran'); void d.dismiss() }) }
const db = () => rows.get(user('ann').id)?.data
const open = async (p, hash) => { await p.goto(S + '/#' + hash); await p.waitForSelector('h1') }
const visit = async (url) => { const p = await computer.newPage(); watch(p, 'school'); await p.goto(url); return p }
const text = (p) => p.locator('main').innerText()
const item = (title) => db().deadlines.find((d) => d.title === title)
const comeBack = (p) => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
const shot = (p, name) => p.screenshot({ path: shots + 'school-' + name + '.png', fullPage: true })

try {
  console.log('-- a new student')
  const a = await computer.newPage(); watch(a, 'computer')
  await a.goto(S + '/'); await a.getByRole('button', { name: 'Sign in with Google' }).first().click()
  await a.getByRole('textbox', { name: 'Course name' }).waitFor()
  await a.getByRole('button', { name: 'AP Chemistry' }).click()
  for (let i = 0; i < 3; i++) await a.getByRole('button', { name: /^(Continue|Skip for now)$/ }).or(a.locator('main button').last()).first().click()
  await until(() => db()?.ready, 'setup is saved online')
  await open(a, 'connections')
  await until(async () => (await text(a)).includes('press Connect'), 'with nothing read, it says what to do')

  console.log('-- signed out of school')
  const out = await visit(PS + '/public/home.html'); await out.waitForTimeout(600)
  ok(!(await stored('powerschool')), 'a login page gives nothing')

  console.log('-- signed in to school')
  for (const o of [PS, SG]) await visit(o + '/enter?as=ann')
  await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool'))?.state === 'ok', 'PowerSchool is read')
  const ps = await stored('powerschool'), chem = ps.courses[0]
  ok(ps.courses.length === 4 && chem.teacher === 'Teacher, Alex' && chem.room === 'B12' && chem.email === 'teacher@school.example' && chem.terms[0].grade === 'A 95', 'courses, teacher, room, email and grade: ' + JSON.stringify(chem))
  ok(ps.work.length === 5 && ps.work.find((w) => w.id === 'p2').score === '18/20', 'assignments and scores')
  ok(ps.history.length === 1 && ps.history[0].grade === 'A-' && ps.missed.length === 0, 'grade history')
  ok(!/Example|"101"/.test(JSON.stringify(ps)), 'the student’s school name and number are not kept')
  const quick = await visit(SG + '/home')
  await until(async () => (await stored('schoology'))?.state === 'ok', 'Schoology is read'); await quick.close()
  ok(Object.keys((await stored('schoology')).materials).length < 2, 'a student who leaves at once has no full materials yet')
  await visit(SG + '/home')
  await until(async () => Object.keys((await stored('schoology'))?.materials ?? {}).length === 2, 'Schoology and its materials are read')
  const sg = await stored('schoology'), found = sg.materials['900'].items
  ok(sg.work[0].due === iso(3) && sg.work[0].time === '23:59' && found.length === 2 && found[0].due === iso(7), 'due dates, times, and what is inside folders')

  const blank = await computer.newPage(); await blank.addScriptTag({ path: join(ext, 'parse.js') })
  const read = (html, fn, ...more) => blank.evaluate(([h, f, m]) => globalThis.SemitaParse[f](new DOMParser().parseFromString(h, 'text/html'), ...m), [html, fn, more])
  const row = (name, more, href = '/course/1/materials/gp/5', body = '') => `<table><tr class="dr type-document" id="n-1"><td><div class="item-title"><a href="${href}">${name}</a></div><div class="item-body">${body}</div><div class="item-subtitle">${more}</div></td></tr></table>`
  const due = async (...a) => (await read(row(...a), 'schoologyMaterials', 'X')).items[0].due
  ok(await due('Reading for Sep 30, 2026', '') === undefined && await due('Sheet', 'Due 30 September 2026') === '2026-09-30' && await due('Lab', 'Due Wednesday, September 30, 2026 at 11:59 pm', '/assignment/4') === '2026-09-30', 'a date in a name is not a due date, and both ways of writing one work')
  ok(await due('Lab', 'Due Thursday, September 10, 2026 at 11:59 pm', '/assignment/4', 'Bring it (Due Thursday 10 September)') === '2026-09-10' && await due('Trip', '', '/assignment/5', 'Due to rain we moved to May 5, 2026') === undefined, 'a description that says "due" does not hide or invent a date')
  const grouped = await read('<table class="grid">' + ['Q1', 'S1'].map((t) => `<tr><th colspan="5">${t}</th></tr><tr><th>Course</th><th>Grade</th><th>%</th><th>Cit</th><th>Hrs</th></tr><tr><td>Geometry</td><td>A-</td><td>--</td><td></td><td>0.50</td></tr><tr><td>Advisory</td><td></td><td>--</td><td></td><td>0.00</td></tr>`).join('') + '</table>', 'powerSchoolHistory')
  ok(JSON.stringify(grouped.map((g) => [g.date, g.course, g.grade, g.credit])) === '[["Q1","Geometry","A-","0.50"],["S1","Geometry","A-","0.50"]]', 'grades grouped under their term are read too')
  const graded = (when) => `<ul class="s-grades"><li class="s-grades-course-item"><div class="gradebook-course-title"><a>X</a></div><table><tr class="item-row" data-id="I-1"><th class="title-column"><span class="title"><a href="/assignment/1">w</a></span><span class="due-date">${when}</span></th></tr></table></li></ul>`
  const first = await read(graded('25/9/26'), 'schoologyGrades'), then = await read(graded('3/10/26'), 'schoologyGrades', first.dayFirst)
  ok(first.dayFirst && then.work[0].due === '2026-10-03', 'a school that writes the day first is remembered')

  console.log('-- into Semita')
  await comeBack(a)
  const add = a.getByRole('button', { name: 'Add to my week' })
  await until(() => add.isVisible(), 'Semita shows what was found and waits')
  ok(!db().school && db().deadlines.length === 0, 'nothing is saved before the student agrees')
  await shot(a, 'found')
  const where = (n) => a.getByLabel(`Where ${n} goes`)
  ok(await where('Advisory').inputValue() === 'skip' && await where('Honors Physics').inputValue() === 'new', 'advisory starts left out, a real course starts added')
  ok(await a.getByLabel(/^Where Ceramics/).count() === 1, 'a course with a different name in each place is asked about once')
  await add.click()
  await until(() => db()?.school, 'it is saved online')
  const w = db(), titles = w.deadlines.filter((d) => !d.done).map((d) => d.title).sort().join('|')
  ok(w.courses.map((c) => c.name).join() === 'AP Chemistry,Ceramics,Honors Physics', 'courses: ' + w.courses.map((c) => c.name))
  ok(titles === 'Buffer lab report|Clay journal <img src=x onerror=alert(1)>|Glaze sample|Motion problems|Notebook check 900|Notebook check 901', 'open work once each, graded work left out: ' + titles)
  ok(item('Buffer lab report')?.src?.startsWith('s'), 'work in both places is one item, from Schoology')
  ok(w.grades?.chem === 'A 95 (S1)', 'grade: ' + JSON.stringify(w.grades))
  await shot(a, 'added')
  await open(a, 'classes/course/chem')
  const page = await text(a)
  ok(/Alex Teacher/.test(page) && /Room B12/.test(page) && /18\/20/.test(page) && /A 95/.test(page), 'the course page shows teacher, room, scores and grade')
  await shot(a, 'course')
  await open(a, 'connections')

  console.log('-- the phone')
  const safari = process.env.PHONE === 'webkit', phones = await (safari ? webkit : chromium).launch(safari ? {} : executable)
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 15'], pocket = await phones.newContext(iphone); pocket.setDefaultTimeout(6000)
  const reply = async (r) => {
    const q = r.request(), x = answer(q.url(), q.method(), await q.allHeaders(), q.postData() ?? '')
    await r.fulfill({ status: x.status, body: x.body, headers: { 'content-type': x.type, ...(q.url().includes('supabase') && cors), ...x.more } })
  }
  await pocket.route('**/*', reply)
  const b = await pocket.newPage(); watch(b, 'phone')
  await b.goto(S + '/'); await b.getByRole('button', { name: /^Sign in/ }).first().click()
  await until(() => b.evaluate(() => JSON.parse(localStorage.getItem('semita.account') ?? 'null')?.school?.work.length > 0), 'the phone gets the school data with no extension')
  for (const [hash, want] of [['homework', 'Buffer lab report'], ['classes', 'A 95'], ['classes/course/chem', '18/20'], ['connections', 'It updates on your computer']]) {
    await open(b, hash); await b.waitForTimeout(200)
    ok((await text(b)).includes(want), `phone ${hash} shows ${want}`)
    ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `phone ${hash} does not scroll sideways`)
    await shot(b, 'phone-' + hash.replace(/\W/g, '-'))
  }
  await open(b, 'homework')
  await b.getByRole('button', { name: /Glaze sample/ }).or(b.getByRole('checkbox', { name: /Glaze sample/ })).first().click()
  await until(() => item('Glaze sample')?.done, 'a tick on the phone is saved')

  console.log('-- a returning student')
  school.labDay = 6; school.hits.length = 0
  await (await visit(PS + '/guardian/home.html')).waitForTimeout(500)
  ok(school.hits.length === 1, 'a second visit soon after reads nothing more: ' + school.hits)
  await age('powerschool'); await age('schoology')
  await visit(PS + '/guardian/home.html'); await visit(SG + '/home')
  await until(async () => (await stored('schoology')).work[0].due === iso(6) && (await stored('powerschool')).work[0].due === iso(6), 'a later visit reads both again')
  const oldDay = w.deadlines.find((d) => d.title === 'Buffer lab report')?.day
  await comeBack(a)
  await until(() => item('Buffer lab report').day === oldDay + 3, 'the moved date reaches the database by itself')
  ok(item('Glaze sample')?.done === true, 'the tick from the phone survives')
  ok(!/other device/i.test(await a.locator('body').innerText()), 'no false conflict between the two')
  ok(db().deadlines.length === new Set(db().deadlines.map((d) => d.title + d.course)).size, 'nothing appears twice')

  console.log('-- when things go wrong')
  school.closed = '900'
  await worker.evaluate(async () => { const { schoology: s } = await chrome.storage.local.get('schoology'); s.at = 0; for (const m of Object.values(s.materials)) m.at = 0; await chrome.storage.local.set({ schoology: s }) })
  await visit(SG + '/home')
  await until(async () => { const m = (await stored('schoology')).materials; return m['900'].at && m['901'].at && m['900'].items.length === 2 }, 'one closed course keeps its last copy and does not stop the next')
  school.closed = ''
  school.broken = '12'; await age('powerschool'); await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool')).missed.join() === 'Ceramics', 'one failed course is named')
  ok((await stored('powerschool')).work.some((x) => x.course === 'Ceramics'), 'and keeps its last good copy')
  const last = JSON.stringify((await stored('powerschool')).work)
  const early = await visit(PS + '/guardian/bulletin.html'); await age('powerschool'); school.broken = ''; school.changed = true
  await worker.evaluate((o) => chrome.tabs.query({ url: o + '/guardian/bulletin.html' }).then(([t]) => chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['parse.js', 'read.js'] })), PS)
  await early.waitForTimeout(800)
  await visit(PS + '/guardian/home.html'); await new Promise((r) => setTimeout(r, 800))
  const redesigned = await stored('powerschool')
  ok(redesigned.state === 'error' && /different/.test(redesigned.error), 'a redesigned page is reported: ' + redesigned.state + ' ' + redesigned.error)
  ok(JSON.stringify(redesigned.work) === last, 'and the last good copy stays')
  school.changed = false; await computer.clearCookies({ domain: 'ps.school.example' }); await visit(PS + '/public/home.html')
  await until(async () => (await stored('powerschool')).state === 'signedOut', 'signed out is noticed')
  await comeBack(a); await until(async () => (await text(a)).includes('You are signed out there'), 'and Semita says so')
  await shot(a, 'signedout')
  await a.waitForTimeout(3000)
  const mine = JSON.stringify(db())
  await visit(PS + '/enter?as=bob'); await age('powerschool'); await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool')).state === 'ok', 'another student signs in on this computer')
  await comeBack(a); await until(async () => (await text(a)).includes('Someone else is signed in'), 'Semita notices')
  await a.waitForTimeout(3000)
  ok(JSON.stringify(db()) === mine, 'and adds nothing of theirs')

  console.log('-- who may ask')
  const id = worker.url().split('/')[2]
  const say = (p, m) => Promise.race([p.evaluate(([i, x]) => new Promise((r) => {
    if (!globalThis.chrome?.runtime?.sendMessage) return r('refused')
    chrome.runtime.sendMessage(i, x, (v) => r(chrome.runtime.lastError ? 'refused' : v))
  }), [id, m]), new Promise((r) => setTimeout(() => r('refused'), 1500))])
  ok(await say(await visit('https://evil.example/'), { type: 'get' }) === 'refused', 'another website gets nothing')
  ok(await say(a, { type: 'everything' }) === 'refused', 'an unknown question gets no answer')
  ok((await say(a, { type: 'get' })).version === 1, 'Semita still gets one')

  console.log('-- like a bot: many tabs at once')
  school.hits.length = 0; await age('powerschool')
  await Promise.all(Array.from({ length: 6 }, () => visit(PS + '/guardian/home.html'))); await new Promise((r) => setTimeout(r, 5000))
  const posts = school.hits.filter((h) => h.startsWith('POST')).length
  ok(posts <= 3, `six tabs do not read six times: ${posts} assignment requests for 3 courses`)

  console.log('-- leaving, while a read is still under way')
  await age('powerschool'); await visit(PS + '/guardian/home.html')
  for (let i = 0; i < 2; i++) await a.getByRole('button', { name: 'Disconnect' }).click()
  await until(() => !db().school && !db().grades, 'grades, teachers and links are gone online')
  await a.waitForTimeout(3500)
  ok(!(await stored('powerschool')) && !(await stored('schoology')), 'and from the extension, for good')
  ok(db().deadlines.length > 0, 'due dates stay')
  await visit(PS + '/enter?as=ann'); await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool'))?.state === 'ok', 'it can be read again')
  await open(a, 'settings'); await a.getByRole('button', { name: 'Sign out' }).click()
  await until(async () => !(await stored('powerschool')), 'signing out of Semita clears it, so the next student is not offered it')
  const none = await (await phones.newContext(safari ? iphone : { viewport: { width: 1280, height: 900 } })), c = await none.newPage(); watch(c, 'no extension'); none.setDefaultTimeout(6000)
  await none.route('**/*', reply)
  await c.goto(S + '/'); await c.getByRole('button', { name: /^Sign in/ }).first().click(); await c.waitForFunction(() => localStorage.getItem('semita.account'))
  await open(c, 'connections'); await c.getByRole('button', { name: 'Set up' }).click()
  ok(await c.getByRole('link', { name: 'Download the extension' }).getAttribute('href') === '/semita-extension.zip' && (await text(c)).includes('Load unpacked'), 'a student without the extension is shown how to get it')
  await shot(c, 'setup')
  ok(!errors.length, 'no errors: ' + [...new Set(errors)].join(' | '))
  await phones.close()
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 600)) }
await computer.close(); server.close(); server.closeAllConnections(); rmSync(tmp, { recursive: true, force: true })
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0)
