// A new account from empty to a second week, at desktop and phone width. Needs a dev server:
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [URL=http://localhost:5173/] node e2e/account.mjs
// Screenshots go to e2e/shots/. Nobody signs in and nothing is sent anywhere.
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')
const base = process.env.URL ?? 'http://localhost:5173/', S = fileURLToPath(new URL('./shots/', import.meta.url))
mkdirSync(S, { recursive: true })
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:moles-worksheet', 'DTSTAMP:20270301T020000Z', 'SUMMARY:Moles worksheet', 'CATEGORIES:AP Chemistry', 'DTSTART:20270304T235900', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
// cloud.ts is still a stub: stand in for what it will do, roll the week once on load.
const cloud = `import { roll } from '/src/state.ts'
export const useSaveState = () => ({ at: 'saved' })
export const asking = () => false
export async function startCloud() { roll(); return false } // false: setup is reached through Today here
export async function flush() {}
export async function pull() {}
export async function choose() {}`
let bad = 0
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what) } }
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'UTC', hasTouch: w < 800 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install({ time: new Date('2027-03-01T16:00:00Z') })
  await page.route('**/src/cloud.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: cloud }))
  await page.addInitScript(() => localStorage.setItem('semita.signedIn', '1'))
  const shot = async (name) => { await page.screenshot({ path: `${S}${w}-${name}.png`, fullPage: true }) }
  const go = async (hash) => { await page.goto(base + '#' + hash); await page.waitForSelector('h1') }
  const text = () => page.locator('body').innerText()
  const made = /Linh|Unit 4 (test|skill)|[Ss]tandard error|Use sample|sample files|Gmail|Google Calendar|next test|Lab 3|Maintenance/
  const clean = async (where) => { const t = await text(); ok(!made.test(t), `${w} ${where}: demo words: ${t.match(made)?.[0]}`) }
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('semita.account') ?? 'null'))
  const screens = ['today', 'plan', 'homework', 'classes', 'practice', 'connections', 'settings']
  for (const s of screens) { await go(s); await shot('empty-' + s); if (s !== 'settings') await clean('empty ' + s) }

  await go('today')
  await page.getByRole('link', { name: 'Add your courses' }).click()
  const next = page.getByRole('button', { name: /^(Continue|Skip for now)$/ })
  await next.waitFor(); await shot('empty-setup'); await clean('setup 1')
  ok(await next.isDisabled(), 'continue with no course')
  await page.getByRole('button', { name: 'AP Chemistry' }).click()
  await page.getByRole('textbox', { name: 'Course name' }).fill('Ceramics')
  await page.keyboard.press('Enter')
  await page.getByRole('textbox', { name: 'Course name' }).fill('AP Biology') // an AP course Semita has no units for
  await page.keyboard.press('Enter')
  await shot('use-setup1')
  await next.click(); await shot('use-setup2'); await clean('setup 2')
  await next.click(); await shot('use-setup3'); await clean('setup 3')
  ok(!(await text()).includes('Explain my mistakes'), 'explain toggle shown')
  await next.click(); await page.waitForTimeout(100)
  let s = await save()
  ok(s.ready && s.courses.map((c) => c.name).join() === 'AP Chemistry,Ceramics,AP Biology', 'setup save ' + JSON.stringify([s.ready, s.courses]))
  await go('classes'); ok((await page.locator('main li').allInnerTexts()).map((t) => t.split('\n')[0]).join() === 'AP Chemistry,AP Biology,Ceramics', 'every course is on Classes: ' + await page.locator('main li').allInnerTexts()); await go('today')
  await shot('ready-today'); await clean('ready today')
  // A school file.
  await go('connections')
  await page.getByLabel('Choose a Schoology file').setInputFiles({ name: 'work.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) })
  await page.getByRole('button', { name: 'Add 1 due date' }).click()
  ok((await text()).includes('1 added. Homework lists them.'), 'import note')
  ok((await save()).deadlines.some((d) => d.title === 'Moles worksheet' && d.course === 'chem'), 'imported deadline')
  await go('classes/Biology'); await shot('use-biology'); ok((await text()).includes('YouTube channels'), 'class without units')
  await go('today')
  await page.getByRole('link', { name: 'Plan a unit' }).click()
  await page.getByRole('link', { name: /AP Chemistry/ }).first().click()
  await shot('use-class')
  await page.getByRole('button', { name: 'Add a test' }).click()
  await page.getByLabel('Date', { exact: true }).fill('2027-03-12')
  await page.getByRole('button', { name: 'Add test' }).click()
  await page.locator('a[href="#classes/Chemistry/1"]').click()
  await page.getByRole('button', { name: 'Plan this unit' }).click()
  await shot('use-unit')
  s = await save(); ok(s.plan.length > 0, 'unit planned ' + s.plan.length)
  await go('today'); await shot('use-today'); await clean('use today')
  ok((await text()).includes('11 days') || /11\s*days/.test(await text()), 'countdown 11 days')

  await go('plan'); await shot('use-plan'); await clean('use plan')
  await page.getByRole('button', { name: 'I\'m busy…' }).click()
  const box = page.getByRole('textbox', { name: 'When are you busy?' })
  await box.fill('my week is chaos'); await page.keyboard.press('Enter')
  ok((await text()).includes('Try “busy Friday” or “Friday after 7pm”, or pick the dates.'), 'no-AI message')
  await page.getByRole('button', { name: 'Pick dates' }).click()
  ok(!(await text()).includes('Test date'), 'test date picker shown')
  await page.getByRole('button', { name: 'Close' }).last().click()
  await page.getByRole('button', { name: 'I\'m busy…' }).click()
  await box.fill('busy tomorrow'); await shot('use-busy')
  await page.getByRole('button', { name: 'Squeeze my week' }).click()
  await page.waitForTimeout(1500)
  s = await save(); ok(s.blocked.join() === '1' && s.plan.every((x) => x.day !== 1) && s.testDay === 365, 'busy ' + JSON.stringify([s.blocked, s.testDay]))

  await go('practice'); await shot('use-practice'); await clean('practice')
  ok(!(await text()).includes('Planned review'), 'planned review shown')
  await page.locator('ul[aria-label="AP Chemistry topics"] a').first().click()
  await page.getByRole('region', { name: 'Questions' }).waitFor()
  await page.getByRole('region', { name: 'Questions' }).locator('input[type=radio], button[aria-pressed]').first().click()
  await page.getByRole('button', { name: /^Check/ }).first().click()
  await shot('use-topic-practice')
  s = await save(); ok(Object.values(s.topics ?? {}).some((t) => t.questions?.some((q) => q.at)), 'answer saved')
  await go('practice/review'); ok((await text()).includes('Choose a course'), 'review address goes to chooser')

  // A week on.
  const before = await save()
  await page.clock.setSystemTime(new Date('2027-03-08T16:00:00Z'))
  await go('today'); await page.reload(); await page.waitForSelector('h1'); await page.waitForTimeout(200)
  s = await save()
  ok(before.weekStart === '2027-03-01' && s.weekStart === '2027-03-08', 'week rolled ' + s.weekStart)
  ok(s.plan.length >= before.plan.length && s.plan.every((x) => x.day >= -1 && x.day < 7), 'rolled plan ' + JSON.stringify(s.plan.map((x) => x.day)))
  console.log(w, 'testDay after a week:', s.testDay)
  // Squeezing a busy day may swap two topics, so the new week is held to the order it started with.
  const order = (plan) => plan.filter((x) => x.topic && x.day >= 0).sort((a, b) => a.day - b.day || a.start - b.start).map((x) => x.topic.split(' ')[1]).join(' ')
  ok(order(s.plan) === order(before.plan), `topic order changed in the new week: ${order(before.plan)} became ${order(s.plan)}`)
  await shot('next-week-today'); await clean('next week today')
  ok(/4\s*days/.test(await text()), 'countdown 4 days')
  for (const sc of screens) { await go(sc); await shot('use2-' + sc) }

  // Remove the AP course: its class goes, sessions stay.
  await go('connections')
  await page.getByRole('button', { name: 'Remove AP Chemistry' }).click()
  await page.getByRole('button', { name: 'Remove AP Biology' }).click()
  await shot('removed-connections')
  await go('classes'); ok((await text()).includes('Add your AP classes'), 'class removed'); await shot('removed-classes')
  for (const sc of ['today', 'plan', 'practice']) { await go(sc); await shot('removed-' + sc) }
  s = await save(); ok(s.aps.length === 0 && s.plan.length > 0, 'removed state')
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ok(over <= 0, 'sideways scroll ' + over)
  ok(!errors.length, `${w} errors: ${errors.join(' | ')}`)
  // A save that cannot be opened is handed back as it is before a backup replaces it.
  const good = await page.evaluate(() => localStorage.getItem('semita.account'))
  await page.evaluate(() => localStorage.setItem('semita.account', '{damaged'))
  await page.reload(); await go('settings')
  const [copy] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null),
    page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(good) })])
  ok(copy?.suggestedFilename() === 'semita-damaged-data.json' && (await readFile(await copy.path(), 'utf8')) === '{damaged', `${w} the damaged save is downloaded first`)
  await page.waitForFunction((g) => localStorage.getItem('semita.account') === g, good, { timeout: 5000 }).catch(() => ok(false, `${w} the backup is imported`))
  await ctx.close()
}
// A student whose AP class has no units, plus a course typed by hand. Dark, on a phone.
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/src/cloud.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: cloud }))
await page.addInitScript(() => localStorage.setItem('semita.signedIn', '1'))
const see = async (hash, name) => { await page.goto(base + '#' + hash); await page.waitForSelector('h1'); if (name) await page.screenshot({ path: `${S}dark-${name}.png` }) }
await see('today', 'today'); await see('setup', 'setup')
for (const name of ['AP Biology', 'Ceramics']) { await page.getByRole('textbox', { name: 'Course name' }).fill(name); await page.keyboard.press('Enter') }
for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^(Continue|Skip for now)$/ }).click()
ok(await page.getByRole('link', { name: 'Add homework' }).count() === 1, 'no units: next step is homework')
await see('practice', 'practice'); ok((await page.locator('main').innerText()).includes('Add one in Classes'), 'no units: practice')
await see('classes', 'classes'); ok((await page.locator('main').innerText()).includes('AP Biology'), 'no units: class listed')
await see('plan'); await see('connections', 'connections')
ok(!errors.length, 'no units errors: ' + errors.join(' | '))
await browser.close()
console.log('failures', bad)
process.exit(bad ? 1 : 0)
