// School pages unlike the ones the extension was built on. All invented: it says how these layouts go, not how any real school's do. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/full/chromium] node e2e/odd-school.mjs
// XRED marks a known fault that is still there.
import { PS, SG, age, answer, classes, done, ok, one, psWork, school, server, stored, until, visit } from './school-sites.mjs'

let password = true
server.removeAllListeners('request')
server.on('request', (q, r) => {
  let body = ''
  q.on('data', (d) => { body += d }).on('end', () => {
    const u = new URL('https://' + q.headers.host + q.url)
    let a = answer(u.href, q.method, q.headers, body)
    if (password && u.origin === SG && u.pathname === '/course/900/materials' && !u.search) a = { ...a, body: a.body + '<form><label>Quiz password <input type="password"></label></form>' }
    r.writeHead(a.status, { 'content-type': a.type, ...a.more }).end(a.body)
  })
})
const known = (right, what) => { if (right) ok(false, what + ': fixed now, make this a plain check'); else console.log('XRED', what) }
try {
  for (const o of [PS, SG]) await visit(o + '/enter?as=ann')

  // Two sections of one course under one name. One loses its work, and the other cannot be read that day.
  classes.push(['15', 'Ceramics', 'Tutor, Sam', 'A3', 'B 80']); psWork[15] = () => [one(9, 'Other section work', 4, null)]
  await visit(PS + '/guardian/home.html')
  const titles = async () => (await stored('powerschool')).work.filter((w) => w.course === 'Ceramics').map((w) => w.title)
  await until(async () => (await titles()).length === 2, 'both sections are read')
  psWork[12] = () => []; school.broken = '15'; await age('powerschool'); await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool')).missed.length === 1, 'the section that failed is named')
  known(!(await titles()).includes('Glaze sample'), 'work removed at school comes back when another course of the same name could not be read')

  await visit(SG + '/home')
  await until(async () => (await stored('schoology'))?.state !== undefined && (await stored('schoology')).work.length === 2, 'the grades page is read')
  await new Promise((r) => setTimeout(r, 4000))
  const sg = await stored('schoology')
  known(sg.state === 'ok' && Object.keys(sg.materials ?? {}).length === 2, `a password box on one materials page reads as signed out (state ${sg.state})`)
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 600)) }
await done()
