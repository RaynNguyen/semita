// Broken school pages, strange addresses, files and texts. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] [RUNS=2000] [SEED=n] node e2e/fuzz.mjs parse | page
import * as fc from 'fast-check'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { browser, done, engine, enter, ok, root, S, text, until, world } from './site.mjs'

const seed = Number(process.env.SEED ?? Date.now() % 1e9), runs = (n) => Number(process.env.RUNS ?? n)
/** One property as one line. fast-check's own message holds the smallest input that fails. */
const check = async (what, property, n) => { try { await fc.assert(property, { numRuns: runs(n), seed }); ok(true, `${what} (${runs(n)} times)`) } catch (e) { ok(false, `${what}: ${e.message.slice(0, 900)}`) } }
console.log(`-- ${process.argv[2]} in ${engine}, seed ${seed}`)

async function parse() {
  const p = await (await browser.newContext()).newPage()
  await p.addScriptTag({ path: join(root, 'extension/parse.js') })
  /** Runs every page reader on this page: what they gave, or the first error, and how long it took. */
  const read = (html) => p.evaluate((h) => {
    const P = globalThis.SemitaParse, t = performance.now(), out = {}
    try {
      const doc = new DOMParser().parseFromString(h, 'text/html')
      for (const f of ['signedOut', 'schoologyUser', 'schoologyGrades', 'powerSchoolHome', 'powerSchoolHistory']) out[f] = P[f](doc)
      out.materials = P.schoologyMaterials(doc, 'X'); out.kind = P.kind(doc, new URL('https://a.example/guardian/home.html')); out.ids = P.powerSchoolIds(h, 'scores.html?frn=00411')
      return { out: JSON.parse(JSON.stringify(out)), ms: performance.now() - t }
    } catch (e) { return { error: String(e), ms: performance.now() - t } }
  }, html)
  const item = (id, when) => `<tr class="item-row" data-id="I-${id}"><th class="title-column"><span class="title"><a href="/assignment/${id}">Work ${id}</a></span><span class="due-date"><span class="visually-hidden">Due </span>${when}</span></th></tr>`
  const grades = (cells) => `<ul class="s-grades"><li class="s-grades-course-item"><div id="s-js-gradebook-course-900"></div><div class="gradebook-course-title"><a>AP Chemistry</a></div><table><tr class="course-row"><td class="grade-column">A</td></tr>${cells.map((c, i) => item(i + 1, c)).join('')}</table></li></ul>`
  const home = '<title>PowerSchool</title><ul><li id="userName" title="Example, Ann"></li></ul><table class="linkDescList grid"><tr><th>Exp</th><th>Course</th><th>Q1</th><th>Absences</th></tr><tr id="ccid_11"><td>1(A)</td><td align="left">AP Chemistry&nbsp;<a title="Details about Teacher, Alex" href="t.html">i</a><a href="mailto:t@school.example">x</a> - Rm: B12</td><td><a href="scores.html?frn=00411">A<br>95</a></td><td>1</td></tr></table>'
  const history = '<table><tr><th>Date Compl</th><th>Grade Level</th><th>Course</th><th>Credit Earned</th><th>Grade</th></tr><tr><td>06/2026</td><td>10</td><td>Geometry</td><td>1.00</td><td>A-</td></tr></table>'
  const materials = '<table><tr class="dr"><td><div class="folder-title"><a href="/course/1/materials?f=5">Unit 1</a></div></td></tr><tr class="dr type-assignment" id="n-8"><td><div class="item-title"><a href="/assignment/8">Notebook</a></div><div class="item-subtitle">Due Wednesday, January 20, 2027 at 11:59 pm</div></td></tr></table>'
  const seeds = [grades(['9/10/26', '9/25/26 11:59 pm']), home, history, materials]
  for (const [i, f] of [[0, 'schoologyGrades'], [1, 'powerSchoolHome'], [2, 'powerSchoolHistory'], [3, 'materials']]) {
    const r = await read(seeds[i]); ok(r.out && JSON.stringify(r.out[f]).length > 60, `${f} reads its own good page`)
  }
  const edits = fc.array(fc.record({ at: fc.nat(5000), cut: fc.nat(60), put: fc.constantFrom('', '</table>', '<table>', '<tr>', '<!--', '<script>', '&#0;', '<template>', 'data-id=""', '<th>', '<svg>', '<select>', '%', '99999999999999999999', '\\u', '"') }), { minLength: 1, maxLength: 3 })
  await check('a damaged school page never stops the reader', fc.asyncProperty(fc.constantFrom(...seeds), edits, async (page, list) => {
    const r = await read(list.reduce((s, e) => { const at = e.at % (s.length + 1); return s.slice(0, at) + e.put + s.slice(at + e.cut) }, page))
    if (r.error || r.ms > 1000) throw new Error(r.error ?? `took ${r.ms} ms`)
  }), 250)

  // Both readings are worked out here by hand, not the way the reader does it.
  const long = (y, m) => [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0
  const real = (y, m, d) => (d >= 1 && d <= long(y, m) ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null)
  const part = fc.integer({ min: 0, max: 32 }), cell = fc.tuple(part, part, fc.constantFrom('26', '027', '2027', '2028', '0', ''))
  await check('a due date is one the page could mean, or none', fc.asyncProperty(fc.array(cell, { minLength: 1, maxLength: 6 }), async (cells) => {
    const r = await read(grades(cells.map((c) => c.join('/')))), work = r.out.schoologyGrades.work
    if (work.length !== cells.length) throw new Error('work was lost')
    cells.forEach(([a, b, y], i) => {
      const year = +y < 100 ? 2000 + +y : +y, may = y.length < 2 ? [] : [real(year, a, b), real(year, b, a)]
      if (work[i].due !== undefined && !may.includes(work[i].due)) throw new Error(`${cells[i].join('/')} became ${work[i].due}`)
      if (a > 12 && b > 12 && work[i].due !== undefined) throw new Error('a date nobody could mean')
    })
  }), 150)
  for (const [what, html] of [['5,000 rows', grades(Array(5000).fill('9/10/26'))], ['500 tables inside each other', '<table><tr><td>'.repeat(500) + home]]) { const r = await read(html); ok(!r.error && r.ms < 3000, `${what} in ${Math.round(r.ms)} ms`) }

  const work = (json) => p.evaluate((j) => { try { return { list: globalThis.SemitaParse.powerSchoolWork(JSON.parse(j), 'X') } } catch (e) { return { error: String(e) } } }, JSON.stringify(json) ?? 'null')
  const good = { assignmentid: 1, _assignmentsections: [{ name: 'Lab', duedate: '2027-01-20', totalpointvalue: 20, _assignmentscores: [{ scorepoints: 18 }], _assignmentcategoryassociations: [{ isprimary: true, _teachercategory: { name: 'Classwork' } }] }] }
  const odd = fc.oneof(fc.constantFrom(null, 0, '', [], {}, [null], 'x', true), fc.jsonValue({ maxDepth: 2 }))
  await check('odd answers from PowerSchool give a list or nothing, and never lose the good one', fc.asyncProperty(
    fc.array(fc.oneof(odd, fc.record({ assignmentid: odd, _assignmentsections: fc.oneof(odd, fc.array(fc.oneof(odd, fc.record({ name: odd, duedate: odd, _assignmentscores: odd, _assignmentcategoryassociations: odd })), { maxLength: 2 })) })), { maxLength: 4 }), fc.nat(4),
    async (list, at) => {
      const r = await work([...list.slice(0, at), good, ...list.slice(at)])
      if (r.error || !r.list.some((w) => w.title === 'Lab' && w.due === '2027-01-20' && w.score === '18/20') || r.list.some((w) => !w.title)) throw new Error(r.error ?? JSON.stringify(r.list))
    }), 200)
  ok((await work({ error: 'x' })).list === null, 'an answer that is not a list is nothing')
  const box = '<div hidden><input type="password"></div>'
  ok((await read(box)).out.signedOut === true, 'a login page is signed out')
  ok((await read(grades(['9/10/26']) + box)).out.signedOut === false && (await read(home + box)).out.signedOut === false, 'a grades page that also has a password box is not')
}

/** A one-colour picture this many pixels each way. */
function png(side) {
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]) }
  const head = Buffer.alloc(13); head.writeUInt32BE(side, 0); head.writeUInt32BE(side, 4); head[8] = 8
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc(side * (side + 1), 0))), chunk('IEND', Buffer.alloc(0))])
}

async function page() {
  const w = world('2027-03-01T16:00:00Z'), p = await w.page(await w.device())
  const wrong = /ZZJUNK|NaN|undefined|\[object Object\]/
  const looks = async (what) => {
    const t = await p.locator('body').innerText()
    if (t.trim().length < 20) throw new Error('a blank page at ' + what)
    if (wrong.test(t)) throw new Error(`"${wrong.exec(t)[0]}" is on the page at ${what}`)
    if (w.errors.length) throw new Error(w.errors.splice(0).join(' | ') + ' at ' + what)
  }
  const fixed = ['classes/%', 'classes/%E0%A4%A', 'classes/__proto__/6.4', 'classes/Chemistry/6.4/video/x', 'classes/Chemistry/__proto__', 'practice/review/%', 'classes/course/constructor', 'classes/course/%', 'practice/%/%', 'setup/x', 'privacy/x', '%', '__proto__', 'constructor', 'classes/' + 'x'.repeat(50_000)]
  const address = fc.oneof({ weight: 1, arbitrary: fc.constantFrom(...fixed) }, { weight: 3, arbitrary: fc.tuple(
    fc.constantFrom('today', 'plan', 'homework', 'classes', 'classes/Chemistry', 'classes/Statistics', 'classes/course', 'practice', 'practice/review', 'inbox', 'notes', 'connections', 'settings', 'setup', 'privacy', ''),
    fc.array(fc.oneof(fc.string({ maxLength: 8 }), fc.constantFrom('%', '..', '__proto__', '6.4', '5.1', '1', '-1', '1e9', 'ZZJUNK', '<b>', 'ü')), { maxLength: 3 })).map(([s, more]) => [s, 'ZZJUNK', ...more].join('/')) })
  const visit = async (hash) => { await p.evaluate((h) => { location.hash = h }, hash); await p.waitForTimeout(25); await looks('#' + hash.slice(0, 80)) }
  await p.goto(S + '/'); await p.waitForSelector('h1')
  for (const h of fixed) try { await visit(h) } catch (e) { ok(false, e.message.slice(0, 300)) }
  await check('no address blanks the demo', fc.asyncProperty(address, visit), 150)
  for (const q of ['?error=ZZJUNK&error_description=ZZJUNK', '?code=ZZJUNK', '?code=ZZJUNK#classes/ZZJUNK', '#error=ZZJUNK&error_description=ZZJUNK', '?error=access_denied#homework', '?ZZJUNK=1']) {
    w.extra = async (u) => (u.hostname.endsWith('supabase.co') ? { status: 400, type: 'application/json', body: '{"error":"ZZJUNK"}' } : null)
    await p.goto('about:blank'); await p.goto(S + '/' + q); await p.waitForSelector('h1'); await p.waitForTimeout(300)
    try { await looks(q); ok(!/[?&](error|code)=/.test(p.url()), `${q} opens, says nothing from the link, and leaves the address`) } catch (e) { ok(false, e.message.slice(0, 300)) }
  }
  w.extra = null; w.errors.length = 0
  const inside = p; await enter(inside, ['AP Chemistry']); await until(() => w.data()?.ready)
  for (const h of fixed) try { await visit(h) } catch (e) { ok(false, 'signed in: ' + e.message.slice(0, 300)) }
  await check('nor a signed-in page', fc.asyncProperty(address, visit), 60)
  await p.evaluate(() => localStorage.clear())

  const opens = async (hash) => { await p.goto('about:blank'); await p.goto(`${S}/#${hash}`); await p.waitForSelector('h1') }
  const nasty = '"><img src=x onerror=alert(1)>'
  const answers = async (what) => { const t = Date.now(); await p.locator('h1').first().click({ timeout: 5000 }); await looks(what); return Date.now() - t }
  const half = png(400).subarray(0, 90), svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script><rect width="9" height="9"/></svg>')
  for (const [name, mimeType, buffer] of [['x.png', 'image/png', Buffer.from('not a picture')], ['half.png', 'image/png', half], ['x.svg', 'image/svg+xml', svg], ['big.png', 'image/png', png(8000)], [nasty + '.png', 'image/png', png(4)], ['x.txt', 'text/plain', Buffer.from('hello')]]) {
    await opens('notes'); await p.locator('input[type=file]').setInputFiles({ name, mimeType, buffer })
    try {
      await until(async () => await p.locator('main img').count() + await p.locator('[role=alert]').count() > 0)
      const button = p.getByRole('button', { name: 'Read this photo' })
      if (await button.isEnabled()) { await button.click(); await until(async () => await p.locator('[role=alert]').count() > 0 || !(await button.isEnabled())) }
      await answers(name); ok(true, `photo ${name.slice(0, 20)}: a picture or a sentence`)
    } catch (e) { ok(false, `photo ${name}: ${e.message.slice(0, 300)}`) }
  }
  const calendar = (size, title = 'Moles') => { const s = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:20270114T090000Z\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nX-A:`, end = '\r\nEND:VCALENDAR\r\n'; return Buffer.from(s + 'x'.repeat(Math.max(0, size - s.length - end.length)) + end) }
  for (const [name, buffer, big] of [['a.ics', calendar(200_000), false], ['b.ics', calendar(200_001), true], [nasty + '.ics', calendar(400, nasty), false]]) {
    await opens('connections'); await p.getByLabel('Choose a Schoology file').setInputFiles({ name, mimeType: 'text/calendar', buffer }); await p.waitForTimeout(300)
    try { await answers(name); ok((await text(p)).includes('is larger than 200 KB') === big && (big || (await text(p)).includes(name)), `calendar ${name.slice(0, 20)} of ${buffer.length} bytes: ${big ? 'refused by size' : 'taken'}`) } catch (e) { ok(false, `calendar ${name}: ${e.message.slice(0, 300)}`) }
  }

  // The email reader only runs on the student's own computer, so this address is localhost.
  const quotes = ['C++ (a|b) [x] costs $5.00?', '\\d+ ^start* {2,}', 'the "same" ‘quote’ here'], email = `Hello all,\n\nThe quiz ${quotes[0]} is new.\nThe lab ${quotes[1]} too.\nAn essay on the “same” 'quote' here is due.\n\nThanks`
  w.extra = async (u, q) => {
    if (u.pathname === '/ai/health') return { status: 200, type: 'application/json', body: '{"model_ready":true}' }
    if (u.pathname !== '/ai/v1/chat/completions') return null
    const first = 'lines' in q.postDataJSON().response_format.json_schema.schema.properties
    return { status: 200, type: 'application/json', body: JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(first ? { lines: [] } : { items: quotes.map((quote, i) => ({ quote, kind: 'new', title: 'Work ' + i, course: '', date: '2027-01-14' })) }) } }] }) }
  }
  await p.goto('http://localhost/#inbox'); await p.waitForSelector('h1')
  await p.locator('nav button, section button, main li button').filter({ hasText: 'Paste an email' }).first().click()
  const own = p.locator('#mail-own'); await own.getByLabel('Email text').fill(email); await own.getByRole('button', { name: 'Read this email' }).click()
  await until(async () => await p.locator('main mark').count() === 3, 'three quotes full of symbols are highlighted')
  ok(await p.locator('main p:has(mark)').textContent() === email, 'and the email itself is unchanged')
  ok(!w.errors.length, 'no errors: ' + w.errors.join(' | '))
}
const run = { parse, page }[process.argv[2]]
if (!run) { console.log('Choose parse or page'); process.exit(2) }
try { await run() } catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
