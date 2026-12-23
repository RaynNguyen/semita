// Daily plans in a real browser: the demo's sample, and a signed-in student who pastes one. The model and the login are stand-ins; nothing is sent anywhere.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [URL=http://localhost:5173/] node e2e/plans.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { [process.env.ENGINE ?? 'chromium']: engine } = await import(process.env.PLAYWRIGHT ?? 'playwright')
const base = process.env.URL ?? 'http://localhost:5173/', S = fileURLToPath(new URL('./shots/', import.meta.url))
mkdirSync(S, { recursive: true })
const browser = await engine.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
let bad = 0
const ok = (c, what) => { console.log(c ? 'ok' : 'FAIL', what); if (!c) bad++ }
const cloud = `import { roll } from '/src/state.ts'
export const useSaveState = () => ({ at: 'saved' })
export const asking = () => false
export async function startCloud() { roll(); return false }
export async function flush() {}
export async function pull() {}
export async function choose() {}`
const plan = 'Literature\nUpcoming: Mar 11/12 → Unit exam\n\tMar 1/2\n\tPoems\n* Pair work\n\tRead poem 3\n\tMar 3/4\n\tPoem quiz\n\tEssay plan due next class\n\tMar 8/9\n\tDrama\n\tn/a\n'
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const errors = [], open = async (signed) => {
    const page = await (await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'UTC', hasTouch: w < 800 })).newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    if (signed) {
      await page.clock.install({ time: new Date('2027-03-01T16:00:00Z') })
      await page.route('**/src/cloud.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: cloud }))
      await page.route('**/src/auth.ts*', async (r) => r.fulfill({ contentType: 'text/javascript', body: `export const client = async () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'a.b.c' } } }) } })\nexport const useUser = () => ({ email: 'mai@school.example' })\nexport const useAuthError = () => null\nexport const clearAuthError = () => {}\nexport const signIn = async () => {}\nexport const signOut = async () => {}\nexport const deleteAccount = async () => {}` }))
      await page.addInitScript(() => { localStorage.setItem('semita.signedIn', '1'); localStorage.getItem('semita.account') ?? localStorage.setItem('semita.account', JSON.stringify({ version: 1, plan: [], answers: [], cards: {}, history: [], blocked: [], deadlines: [], mastery: {}, testDay: 365, ready: true, startPlan: false, explain: 'text', weekStart: '2027-03-01', courses: [{ id: 'lit', name: 'World Literature' }, { id: 'c1', name: 'Ceramics' }] })) })
    }
    await page.goto(base + '#classes'); await page.getByRole('link', { name: 'Daily plans' }).click(); await page.waitForSelector('h1:text("Daily plans")')
    return page
  }
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)

  const demo = await open(false)
  await demo.route('**/ai/**', (r) => r.abort())
  await demo.getByRole('button', { name: 'Add the plan for AP Chemistry' }).click()
  await demo.getByRole('button', { name: 'Add the plan for Spanish' }).click(); await demo.setViewportSize({ width: w, height: 640 })
  ok(!(await demo.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)), `${w} demo: with a plan form open on a short screen, only the page's own area scrolls (no blank space under the app)`)
  await demo.setViewportSize({ width: w, height: h }); await demo.getByRole('button', { name: 'Add the plan for AP Chemistry' }).click()
  await demo.getByRole('button', { name: 'Try a sample plan' }).click()
  await demo.getByText('Is this right?').waitFor()
  let text = await demo.locator('main').innerText()
  ok(/Recorded answer from Gemma/.test(text) && /1 already in Homework/.test(text), `${w} demo: says it is a recording, and the lab already in Homework is not offered again`)
  await demo.screenshot({ path: `${S}${w}-plans-demo.png`, fullPage: true })
  await demo.getByRole('button', { name: /^Add \d+ to Homework$/ }).click()
  await demo.goto(base + '#homework'); ok((await demo.locator('main').innerText()).includes('Short quiz'), `${w} demo: the quiz is in Homework`)

  const page = await open(true), sent = []
  let answer = { status: 503, json: { error: 'Semita’s free AI is used up for today. Try again tomorrow.' } }
  await page.route('**/api/plan', (r) => { sent.push([r.request().postData(), r.request().headers().authorization]); return r.fulfill(answer) })
  await page.getByRole('button', { name: 'Add the plan for World Literature' }).click()
  const paste = page.getByLabel(/paste it here/), find = page.getByRole('button', { name: 'Find work' })
  await paste.fill('Nothing with a date'); await find.click()
  ok((await page.getByRole('alert').innerText()).startsWith('No class dates') && !sent.length, `${w} text that is no plan is refused and not sent`)
  await page.getByLabel('Link (optional)').fill('https://docs.example/plan')
  await paste.fill(plan); await find.click()
  await page.getByText('Which are yours?').waitFor(); ok(await find.isDisabled() && !sent.length, `${w} asks which date is yours first`)
  await page.getByLabel('The second date').check(); await page.screenshot({ path: `${S}${w}-plans-form.png`, fullPage: true }); await find.click()
  ok((await page.getByRole('alert').innerText()).includes('used up for today') && (await paste.inputValue()) === plan, `${w} when the free AI is used up it says so and keeps the text`)
  ok(sent[0][1] === 'Bearer a.b.c' && sent[0][0] === '# Top of the plan\n1 Upcoming: Mar 11/12 → Unit exam\n# Tue 3/2\n2 Poems\n3 Pair work\n--\n4 Read poem 3\n# Thu 3/4\n5 Poem quiz\n--\n6 Essay plan due next class\n# Tue 3/9\n7 Drama', `${w} only the numbered lines are sent: ${JSON.stringify(sent[0][0])}`)
  answer = { status: 200, json: { answer: 'H|4|Read poem 3\nP|6|Essay plan\nT|1|Unit exam\nH|7|Bring a <img src=x onerror=alert(1)>' } }
  await find.click(); await page.getByText('Is this right?').waitFor()
  text = await page.locator('main').innerText()
  ok(/Poem quiz[\s\S]*Check this one/.test(text) && !text.includes('onerror'), `${w} the quiz the model missed is shown to check, and words not in the plan are not`)
  ok(/Read poem 3[\s\S]*Thu, Mar 4/.test(text) && /Unit exam[\s\S]*Fri, Mar 12/.test(text), `${w} dates are this block’s`)
  ok(!(await wide(page)), `${w} nothing sticks out`); await page.screenshot({ path: `${S}${w}-plans-review.png`, fullPage: true })
  await page.getByRole('checkbox', { name: /Poem quiz/ }).check(); await page.getByRole('checkbox', { name: /Drama/ }).uncheck()
  await page.getByRole('button', { name: 'Add 4 to Homework' }).click()
  ok(/4 added to Homework/.test(await page.locator('main').innerText()) && (await page.getByRole('link', { name: /Open/ }).getAttribute('href')) === 'https://docs.example/plan', `${w} says what it added and keeps the link`)
  await page.reload(); await page.waitForSelector('h1:text("Daily plans")')
  await page.goto(base + '#homework'); text = await page.locator('main').innerText()
  ok(['Read poem 3', 'Poem quiz', 'Essay plan', 'Unit exam'].every((t) => text.includes(t)) && !text.includes('Drama'), `${w} still in Homework after a reload`)
  await page.goto(base + '#today'); text = await page.locator('main').innerText()
  ok(/In class tomorrow[\s\S]*World Literature Poems/.test(text), `${w} Today says what class does tomorrow`); ok(!(await wide(page)), `${w} Today fits`)
  await page.screenshot({ path: `${S}${w}-plans-today.png`, fullPage: true })
  ok(!errors.length, `${w} no errors ${errors.slice(0, 2)}`)
}
await browser.close()
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0)
