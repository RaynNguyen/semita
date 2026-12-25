// The extension's second week, and other people on the same computer. Run `npm run build` first. Chromium only, like the extension.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/full/chromium] node e2e/school-more.mjs
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PS, S, SG, age, chromium, comeBack, computer, db, done, errors, executable, google, here, iso, ok, open, root, school, shot, stored, text, until, visit, watch, worker } from './school-sites.mjs'

const setup = async (p, course) => {
  await p.goto(S + '/'); await p.getByRole('button', { name: 'Sign in with Google' }).first().click()
  const box = p.getByRole('textbox', { name: 'Course name' }); await box.waitFor(); await box.fill(course); await p.keyboard.press('Enter')
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: /^(Continue|Skip for now)$/ }).click()
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('semita.account')).ready)
}
const labs = () => db().deadlines.filter((d) => d.title === 'Buffer lab report')
const day = (n) => Math.round((Date.parse(iso(n)) - Date.parse(db().weekStart)) / 864e5)
const readAgain = async (site, url, done) => { await age(site); await visit(url); await until(done, `${site} is read again`, 250) } // the extension pauses between pages, so a busy computer needs longer than the usual 8 s
const shown = async (p, found) => Number(/ and (\d+) due date/.exec(await found.innerText())?.[1] ?? 0)

try {
  console.log('-- downloading it')
  // A download goes around Playwright's own interception, so this browser is sent here for every address.
  const plain = await chromium.launch({ ...executable, args: here }), ctx = await plain.newContext({ acceptDownloads: true, ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } }); ctx.setDefaultTimeout(6000)
  const n = await ctx.newPage(); google.who = 'bob'; await setup(n, 'Spanish'); await open(n, 'connections'); await n.getByRole('button', { name: 'Set up' }).click()
  const [file] = await Promise.all([n.waitForEvent('download'), n.getByRole('link', { name: 'Download the extension' }).click()])
  const got = await readFile(await file.path()), want = readFileSync(join(root, 'dist/semita-extension.zip'))
  ok(got.equals(want), 'the link gives the file this test has installed')
  await plain.close()

  console.log('-- PowerSchool first')
  google.who = 'ann'
  const a = await computer.newPage(); watch(a, 'computer'); await setup(a, 'AP Chemistry')
  await visit(PS + '/enter?as=ann'); await visit(PS + '/guardian/home.html')
  await until(async () => (await stored('powerschool'))?.state === 'ok', 'PowerSchool is read')
  await open(a, 'connections'); await comeBack(a); await a.getByRole('button', { name: 'Yes', exact: true }).click()
  const found = a.getByRole('region', { name: 'What was found' })
  let promised = await shown(a, found), before = db().deadlines.length
  await found.getByRole('button', { name: 'Add to my week' }).click(); await until(() => db().school, 'it is added')
  const open_ = () => db().deadlines.filter((d) => !d.done).length
  ok(promised > 0 && open_() - before === promised, `it said ${promised} due dates and added ${open_() - before}`)

  console.log('-- another student is signed in to Schoology')
  await visit(SG + '/enter?as=bob'); await visit(SG + '/home')
  // Their tab holds the reading lock until the last course's materials are in: a visit before that reads nothing.
  await until(async () => Object.keys((await stored('schoology'))?.materials ?? {}).length === 2, 'their Schoology is read')
  await comeBack(a); await until(async () => (await text(a)).includes('Sample, Bob'), 'Semita shows whose it is, and asks')
  await shot(a, 'other-name')
  await a.getByRole('button', { name: 'No', exact: true }).click(); await a.waitForTimeout(2000)
  ok(!db().school.who.schoology && !db().deadlines.some((d) => d.src?.startsWith('s')), 'No adds nothing of theirs')

  console.log('-- Schoology as herself')
  await visit(SG + '/enter?as=ann'); await readAgain('schoology', SG + '/home', async () => (await stored('schoology')).name === 'Example, Ann' && Object.keys((await stored('schoology')).materials ?? {}).length === 2)
  await open(a, 'connections'); await comeBack(a); await until(async () => (await text(a)).includes('Example, Ann'), 'now with her own name'); await a.getByRole('button', { name: 'Yes', exact: true }).click()
  promised = await shown(a, found); before = open_()
  await found.getByRole('button', { name: 'Add to my week' }).click(); await until(() => db().school.who.schoology, 'it is added')
  ok(open_() - before === promised, `with PowerSchool’s already here, it said ${promised} and added ${open_() - before}`)
  ok(labs().length === 1, 'the lab report in both places is there once')

  console.log('-- the teacher moves it, and only Schoology is opened')
  school.labDay = 6
  await readAgain('schoology', SG + '/home', async () => (await stored('schoology')).work[0].due === iso(6)); await comeBack(a)
  await until(() => labs().some((d) => d.day === day(6)), 'the new day arrives')
  ok(labs().length === 1, 'and the old day is gone: ' + labs().map((d) => d.day))
  await readAgain('powerschool', PS + '/guardian/home.html', async () => (await stored('powerschool')).work[0].due === iso(6)); await comeBack(a); await a.waitForTimeout(2500)
  ok(labs().length === 1 && labs()[0].day === day(6), 'it stays once when PowerSchool says the same')

  console.log('-- she hands it in, and the teacher moves it again')
  await open(a, 'homework'); await a.getByRole('checkbox', { name: 'Buffer lab report done' }).click()
  await until(() => labs()[0].done, 'it is ticked')
  school.labDay = 9; await open(a, 'connections')
  await readAgain('schoology', SG + '/home', async () => (await stored('schoology')).work[0].due === iso(9)); await comeBack(a); await a.waitForTimeout(2500)
  ok(labs().every((d) => d.done), 'finished work does not come back as open: ' + JSON.stringify(labs().map((d) => [d.day, !!d.done])))

  console.log('-- Schoology, between two reads and on a bad day')
  await worker.evaluate(async () => { const { schoology } = await chrome.storage.local.get('schoology'); delete schoology.materials['901']; await chrome.storage.local.set({ schoology }) })
  await visit(SG + '/home'); await until(async () => !!(await stored('schoology')).materials['901'], 'the next page they open goes on with the materials')
  const had = (await stored('schoology')).courses.length
  school.empty = true; await age('schoology'); await visit(SG + '/home')
  await until(async () => (await stored('schoology')).state === 'error', 'a grades page that suddenly shows no courses is not believed')
  ok(had === 2 && (await stored('schoology')).courses.length === had, 'and the last good copy stays')
  school.empty = false

  console.log('-- the button in the toolbar')
  const popup = await computer.newPage(); watch(popup, 'popup'); await popup.goto(`chrome-extension://${worker.url().split('/')[2]}/popup.html`)
  await until(async () => (await popup.locator('#sites').innerText()).match(/Last read/g)?.length === 2, 'says when each site was read')
  await computer.clearCookies({ domain: 'ps.school.example' }); await visit(PS + '/public/home.html')
  await until(async () => (await popup.locator('#sites').innerText()).includes('You are signed out'), 'and that she is signed out')

  console.log('-- the next student at this computer')
  await open(a, 'settings'); await a.getByRole('button', { name: 'Sign out', exact: true }).click()
  await until(async () => !(await stored('schoology')) && !(await stored('powerschool')), 'signing out empties the extension')
  const ann = JSON.stringify(db()); google.who = 'bob'
  // Signing out reloads the page by itself, which can cut this load off: then once more.
  await a.goto(S + '/').catch(() => a.goto(S + '/')); await a.getByRole('button', { name: /^Sign in/ }).first().click(); await a.waitForFunction(() => localStorage.getItem('semita.account'))
  await open(a, 'connections'); await a.waitForTimeout(1200)
  ok(!/Is this you|Add to my week|Example|Honors|Ceramics/.test(await text(a)), 'he is offered nothing of hers')
  ok(JSON.stringify(db()) === ann && !db('bob').school, 'and neither week has changed')
  ok(!errors.length, 'no errors: ' + [...new Set(errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 600)) }
await done()
