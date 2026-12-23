// The marks on a school page that the extension's reader needs, one changed at a time. No build needed.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] node e2e/school-contract.mjs
// The pages are invented and only record what the reader relies on. A real school page may differ.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { fileURLToPath } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')
const root = fileURLToPath(new URL('..', import.meta.url))
const { stored } = JSON.parse(readFileSync(join(root, 'src/extension.fixture.json'), 'utf8'))
const PS = stored.powerschool.site, SG = stored.schoology.site, AT = stored.powerschool.at

let bad = 0
const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++ }
/** A fault that is known and not fixed. It turns into FAIL once it is fixed, so the line gets updated. */
const xred = (safe, what) => { if (safe) { console.log('FAIL', what, '(now safe: make this an ok line)'); bad++ } else console.log('XRED', 'BUG:', what) }

// ---- the two sites. `change` rewrites one page before it is sent.
let change = (path, body) => body
const row = ([id, name, grade]) => `<tr id="ccid_${id}"><td>${id}(A)</td><td align="left">${name}&nbsp;<a title="Details about Teacher, Alex" href="teacherinfo.html">i</a><br><a href="mailto:teacher@school.test">Email Teacher, Alex</a> - Rm: B12</td><td><a href="scores.html?frn=004${id}&fg=Q1">${grade}</a></td><td>${grade}</td><td>1</td><td>0</td></tr>`
const home = `<title>Grades and Attendance</title><ul><li id="userName" title="Example, Ann"></li></ul><table class="linkDescList grid"><tr><th>Exp</th><th>Course</th><th>Q1</th><th>S1</th><th>Absences</th><th>Tardies</th></tr>${[['11', 'AP Chemistry'], ['12', 'Ceramics'], ['13', 'Honors Physics']].map(([id, n]) => row([id, n, 'A<br>95'])).join('')}</table>`
const one = (assignmentid, name, duedate, ...scores) => ({ assignmentid, _assignmentsections: [{ name, duedate, totalpointvalue: 20, weight: 1, _assignmentcategoryassociations: [{ isprimary: true, _teachercategory: { name: 'Classwork' } }], _assignmentscores: scores }] })
const work = { 11: [one(1, 'Buffer lab report', '2027-01-20'), one(2, 'Moles quiz', '2026-12-10', { scorepoints: 18, scorepercent: 90 })], 12: [one(3, 'Glaze sample', '2027-01-21', { ismissing: true })] }
const history = '<table><tr><th>Date Compl</th><th>Grade Level</th><th>School</th><th>Course #</th><th>Course</th><th>Credit Earned</th><th>Credit Attempted</th><th>Grade</th></tr><tr><td>06/2026</td><td>10</td><td>X</td><td>1</td><td>Geometry</td><td>1</td><td>1</td><td>A-</td></tr></table>'
const sgCourse = (id, name, grade, items) => `<li class="s-grades-course-item"><div id="s-js-gradebook-course-${id}"></div><div class="gradebook-course-title"><a>${name}<span class="visually-hidden">Course</span></a></div><table><tr class="course-row"><td class="grade-column">${grade}</td></tr>${items}</table></li>`
const grades = `<title>Grades | Schoology</title><script>window.x={"default_domain":"app.schoology.com","user":{"uid":"101"},"nav":"{\\"uid\\":101,\\"name\\":\\"Example, Ann\\"}"}</script><div id="main-content-wrapper"><ul class="s-grades">${sgCourse('900', 'AP Chemistry: Section 1', '—', '<tr class="category-row" data-id="c9"><th class="title-column">Projects<span class="visually-hidden">Category</span></th></tr><tr class="item-row" data-id="I-77900" data-parent-id="c9"><th class="title-column"><span class="title"><a href="/assignment/77900">Buffer lab report</a></span><span class="due-date">1/20/27 11:59pm</span></th><td class="grade-column">—</td></tr>')}${sgCourse('901', 'Ceramics: Section 2', 'B+ 88', '')}</ul></div>`
const materials = (id, folder) => id !== '900' ? '<table></table>' : folder
  ? '<table><tr class="dr type-document" id="n-55900"><td><div class="item-title"><a href="/course/900/materials/gp/5">Safety sheet</a></div></td></tr></table>'
  : '<table><tr class="dr material-row-folder" id="f-5"><td><div class="folder-title"><a href="/course/900/materials?f=5900">Unit 1</a></div></td></tr><tr class="dr type-assignment" id="n-88900"><td><div class="item-title"><a href="/assignment/88900">Notebook check</a></div><div class="item-subtitle">Due Friday, January 22, 2027 at 11:59 pm</div></td></tr></table>'

const asked = [], outside = []
function answer(url) {
  const u = new URL(url)
  if (u.origin === PS) {
    if (u.pathname === '/guardian/home.html') return home
    if (u.pathname === '/guardian/termgrades.html') return history
    const id = u.searchParams.get('frn')?.slice(3)
    if (u.pathname === '/guardian/scores.html') return id === '13' ? null : `<script>var studentFRN = '001101'</script><div data-sectionid="${id}"></div>`
  }
  if (u.origin === SG) {
    if (u.pathname === '/grades/grades') return grades
    const c = /^\/course\/(\d+)\/materials$/.exec(u.pathname)
    if (c) return materials(c[1], u.searchParams.get('f'))
  }
  return '<h1>page</h1>'
}

// ---- a page with the reader on it, and the extension's storage kept here
let store = {}
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const context = await browser.newContext()
await context.route('**/*', (r) => {
  const q = r.request(), u = new URL(q.url())
  if (u.origin !== PS && u.origin !== SG) { outside.push(u.origin); return r.abort() }
  if (u.pathname === '/ws/xte/assignment/lookup') { const b = q.postDataJSON(); asked.push(b); return r.fulfill({ contentType: 'application/json', body: change('lookup', JSON.stringify(work[b.section_ids[0]] ?? [])) }) }
  const body = answer(q.url())
  return body === null ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ contentType: 'text/html; charset=utf-8', body: change(u.pathname, body) })
})
await context.exposeFunction('stored', (op, a) => {
  if (op === 'get') return a in store ? { [a]: store[a] } : {}
  if (op === 'set') Object.assign(store, a); else delete store[a]
})
await context.addInitScript(() => { window.chrome = { storage: { local: { get: (k) => window.stored('get', k), set: (o) => window.stored('set', o), remove: (k) => window.stored('remove', k) } } } })
async function read(url) {
  const page = await context.newPage()
  await page.goto(url)
  for (const f of ['parse.js', 'read.js']) await page.addScriptTag({ path: join(root, 'extension', f) })
  await page.waitForFunction(() => globalThis.semitaReading === false, undefined, { timeout: 15000 })
  await page.close()
}
const copy = (v) => JSON.parse(JSON.stringify(v))
const stamped = (s) => { const v = copy(s); for (const site of [v.powerschool, v.schoology]) if (site) { site.at = AT; for (const m of Object.values(site.materials ?? {})) m.at = AT } return v }

console.log('-- a good read gives the record the page is tested with')
await read(PS + '/guardian/home.html')
await read(SG + '/grades/grades')
const good = copy(store)
for (const site of ['powerschool', 'schoology']) {
  const got = stamped(good)[site], same = isDeepStrictEqual(got, stored[site])
  ok(same, `${site} is stored as in the fixture${same ? '' : ': ' + JSON.stringify(got)}`)
}
ok(isDeepStrictEqual(asked.map((b) => [b.section_ids, b.student_ids]), [[[11], [101]], [[12], [101]]]) && asked.every((b) => b.start_date && b.end_date), 'assignments are asked for with the section, the student and two dates')

/** Reads again after a good read, with one page changed. Gives what is stored then. */
async function again(site, path, from, to) {
  store = copy(good); store.force = true
  for (const m of Object.values(store.schoology.materials)) m.at = 0
  let hit = 0
  change = (p, body) => { if (p !== path) return body; const out = body.replace(from, to); if (out !== body) hit++; return out }
  await read(site === 'powerschool' ? PS + '/guardian/home.html' : SG + '/grades/grades')
  change = (p, body) => body
  if (!hit) ok(false, `the change to ${path} touched nothing`)
  return store[site]
}
const kept = (now, k) => isDeepStrictEqual(now[k], good[now.site === PS ? 'powerschool' : 'schoology'][k])
/** Said so, and nothing the student had is gone. */
const refused = (now) => now.state === 'error' && /looks different/.test(now.error) && kept(now, 'courses') && kept(now, 'work')
const HOME = '/guardian/home.html', SCORES = '/guardian/scores.html', GRADES = '/grades/grades', TOP = '/course/900/materials'

console.log('-- one mark changed: the reader says so and keeps the last good copy')
ok(refused(await again('powerschool', HOME, /id="ccid_/g, 'id="row_')), 'the course rows are renamed')
ok(refused(await again('powerschool', HOME, /align="left"/g, '')), 'the course cell loses its alignment')
ok(refused(await again('powerschool', HOME, ' title="Example, Ann"', '')), 'the student’s name is gone')
let now = await again('powerschool', SCORES, 'studentFRN', 'studentKey')
ok(now.state === 'ok' && now.missed.join() === 'AP Chemistry,Ceramics,Honors Physics' && kept(now, 'work'), 'the student number is renamed: every course is named as not read')
now = await again('powerschool', SCORES, 'data-sectionid', 'data-section')
ok(now.state === 'ok' && now.missed.join() === 'Honors Physics' && kept(now, 'work'), 'the section number is renamed: the address still has it')
now = await again('powerschool', 'lookup', /^.*$/s, '{"items":[]}')
ok(now.missed.join() === 'AP Chemistry,Ceramics,Honors Physics' && kept(now, 'work'), 'the assignments are no longer a list')
now = await again('powerschool', '/guardian/termgrades.html', '<th>Course</th>', '<th>Class</th>')
ok(now.missed.includes('Grade history') && kept(now, 'history'), 'the past grades lose their Course heading')
ok(refused(await again('schoology', GRADES, /class="s-grades-course-item"/g, 'class="s-course"')), 'the Schoology course rows are renamed')
ok(refused(await again('schoology', GRADES, '"user":{"uid"', '"user":{"id"')), 'the page no longer says who is signed in')

console.log('-- changes the reader takes without a word')
now = await again('powerschool', HOME, '<th>Course</th>', '<th>Class</th>')
xred(now.state === 'error' || kept(now, 'courses'), `the "Course" heading is renamed and the grades vanish: state ${now.state}, terms ${JSON.stringify(now.courses[0]?.terms)}`)
now = await again('schoology', TOP, /class="dr /g, 'class="entry ')
xred(now.state === 'error' || kept(now, 'materials'), `the materials rows are renamed and the items vanish: state ${now.state}, ${now.materials['900']?.items.length} items left in the course`)
now = await again('schoology', TOP, 'item-subtitle', 'item-meta')
const lab = now.materials['900'].items.find((i) => i.title === 'Notebook check')
xred(now.state === 'error' || lab?.due === '2027-01-22', `the line under a material is renamed and its due date vanishes: state ${now.state}, due ${lab?.due}`)
// Fragile, not a known fault: no real page with such a cell has been seen.
now = await again('powerschool', HOME, /(<td align="left">.*?<\/td>)/g, '$1<td>P</td>')
console.log('info', 'a cell with no heading before Q1 shifts the grades:', JSON.stringify(now.courses[0].terms))

console.log('-- which site is it')
const page = await context.newPage()
await page.goto(PS + '/blank')
await page.addScriptTag({ path: join(root, 'extension/parse.js') })
const kinds = await page.evaluate((cases) => cases.map(([html, host, path]) => globalThis.SemitaParse.kind(new DOMParser().parseFromString(html, 'text/html'), { hostname: host, pathname: path })), [
  ['<ul><li id="userName"></li></ul>', 'grades.school.test', '/guardian/home.html'], ['<h1>x</h1>', 'grades.school.test', '/guardian/home.html'],
  ['<script>x={"default_domain":"app.schoology.com"}</script>', 'learn.school.test', '/home'], ['<h1>x</h1>', 'learn.school.test', '/home'],
])
ok(isDeepStrictEqual(kinds, ['powerschool', null, 'schoology', null]), 'a school’s own address is recognised by the page: ' + kinds)
ok(!outside.length, 'nothing else was asked for: ' + outside)
await browser.close()
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0)
