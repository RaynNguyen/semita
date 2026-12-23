// How hard the extension leans on the school's site: a pause between pages, and a limit on material pages in one visit. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/full/chromium] [BREAK=gap|cap] node e2e/reader-pace.mjs
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PS, SG, answer, chromium, classes, computer, done, executable, ext, here, ok, people, psWork, server, sgCourse, sgHome, tmp } from './school-sites.mjs'

await computer.close()
// Eight PowerSchool courses, and three Schoology courses of 21 material pages each.
for (let i = 1; i <= 5; i++) { classes.push([`2${i}`, `Course ${i}`, 'Teacher, Alex', 'A1', 'A 90']); psWork[`2${i}`] = () => [] }
const sg = ['900', '901', '902'], hits = []
const folders = (id) => `<table>${Array.from({ length: 20 }, (_, i) => `<tr class="dr material-row-folder"><td><div class="folder-title"><a href="/course/${id}/materials?f=${100 + i}">Unit ${i}</a></div></td></tr>`).join('')}</table>`
const one = (id, f) => `<table><tr class="dr type-document" id="n-${id}${f}"><td><div class="item-title"><a href="/course/${id}/materials/gp/${f}">Sheet ${f}</a></div></td></tr></table>`
server.removeAllListeners('request')
server.on('request', (q, r) => {
  let body = ''
  q.on('data', (d) => { body += d }).on('end', () => {
    const u = new URL('https://' + q.headers.host + q.url), m = /^\/course\/(\d+)\/materials$/.exec(u.pathname)
    if (!u.pathname.includes('favicon')) hits.push({ t: performance.now(), site: u.origin, path: u.pathname + u.search })
    let a = answer(u.href, q.method, q.headers, body)
    if (u.origin === SG && m) a = { ...a, body: u.searchParams.get('f') ? one(m[1], u.searchParams.get('f')) : folders(m[1]) }
    if (u.origin === SG && (u.pathname === '/home' || u.pathname === '/grades/grades')) a = { ...a, body: sgHome(people.ann).replace(/<ul class="s-grades">.*<\/ul>/s, () => `<ul class="s-grades">${sg.map((id) => sgCourse([id, 'Course ' + id, 'Work', 3])).join('')}</ul>`) }
    r.writeHead(a.status, { 'content-type': a.type, ...a.more }).end(a.body)
  })
})
const copy = join(tmp, 'ext-pace')
cpSync(ext, copy, { recursive: true })
const breaks = { gap: ['GAP = 500', 'GAP = 0'], cap: ['MATERIAL_PAGES = 25', 'MATERIAL_PAGES = 100'] }
if (process.env.BREAK) {
  const [from, to] = breaks[process.env.BREAK], s = readFileSync(join(copy, 'read.js'), 'utf8')
  if (!s.includes(from)) throw new Error('read.js has no ' + from)
  writeFileSync(join(copy, 'read.js'), s.replace(from, to))
}

const browser = await chromium.launchPersistentContext(join(tmp, 'pace'), { headless: false, ...executable, ignoreHTTPSErrors: true, args: ['--headless=new', '--disable-extensions-except=' + copy, '--load-extension=' + copy, ...here] })
browser.setDefaultTimeout(10000)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker')
  const stored = (k) => worker.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k)
  /** Opens a school page and waits until the site has heard nothing for a while. Returns what was asked after the page itself. */
  const visit = async (url) => {
    const from = hits.length, p = await browser.newPage()
    await p.goto(url)
    for (let n = hits.length; ; n = hits.length) { await wait(2000); if (hits.length === n) break }
    await p.close()
    const site = new URL(url).origin
    return hits.slice(from).filter((h) => h.site === site).slice(1)
  }
  /** The shortest pause before any of these pages, counted from the request before it on the same site. */
  const pause = (list, paced) => Math.min(...list.flatMap((h, i) => (i && paced.test(h.path) ? [h.t - list[i - 1].t] : [])))
  for (const o of [PS, SG]) { const p = await browser.newPage(); await p.goto(o + '/enter?as=ann'); await p.close() }

  const ps = await visit(PS + '/guardian/home.html')
  ok((await stored('powerschool'))?.state === 'ok' && (await stored('powerschool')).courses.length === 9, 'PowerSchool with 8 courses to open is read')
  ok(ps.length <= 18, `it asks for at most 18 pages: ${ps.length}`)
  const psGap = pause(ps, /scores\.html|termgrades/)
  ok(psGap >= 400, `and waits before each course: at least ${Math.round(psGap)} ms`)

  const materials = (list) => list.filter((h) => h.path.includes('/materials'))
  for (let v = 1; v <= 4; v++) {
    const list = materials(await visit(SG + '/home'))
    if (v === 4) { ok(!list.length, `with everything read, a fourth visit asks for no material: ${list.length}`); break }
    const gap = pause(list, /materials/)
    ok(list.length > 0 && list.length <= 25 && gap >= 400, `Schoology visit ${v}: ${list.length} material pages (limit 25), at least ${Math.round(gap)} ms apart`)
  }
  const got = (await stored('schoology')).materials
  ok(sg.every((id) => got[id]?.items.length === 20), 'and all three courses are there whole: ' + sg.map((id) => got[id]?.items.length))

  const p = await browser.newPage()
  await p.goto('about:blank'); await p.addScriptTag({ path: join(copy, 'parse.js') })
  const long = await p.evaluate(() => {
    const row = (i) => `<tr class="dr type-assignment" id="n-${i}"><td><div class="item-title"><a href="/assignment/${i}">Work ${i}</a></div><div class="item-subtitle">Due Wednesday, January 20, 2027 at 11:59 pm</div></td></tr>`
    const doc = new DOMParser().parseFromString(`<table>${Array.from({ length: 2000 }, (_, i) => row(i)).join('')}</table>`, 'text/html'), t = performance.now()
    return { n: globalThis.SemitaParse.schoologyMaterials(doc, 'X').items.length, ms: performance.now() - t }
  })
  ok(long.n === 2000 && long.ms < 3000, `2000 materials on one page are read in ${Math.round(long.ms)} ms`)
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 600)) }
await browser.close()
await done()
