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
  let planGate = null, answer = { status: 503, json: { error: 'Semita’s free AI is used up for today. Try again tomorrow.' } }
  await page.route('**/api/plan', async (r) => { sent.push([r.request().postData(), r.request().headers().authorization]); await planGate; return r.fulfill(answer) })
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

  // The same student gives a Google Sheets link. Google's two scripts and its servers are stand-ins.
  const FILE = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789', asked = []
  let once = 0, gate = null // the next answer from Google's sheets is this refusal, or waits for this
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = Object.assign(window.google || {}, { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { window.__asked = (window.__asked || 0) + 1; window.__scope = o.scope; setTimeout(() => window.__closed ? o.error_callback({ type: 'popup_closed' }) : o.callback(window.__refuse ? { error: 'access_denied' } : { access_token: 'g-token', expires_in: 3600 })) } }) } } })` }))
  await page.route('https://apis.google.com/js/api.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.gapi = { load: (n, how) => { window.google = Object.assign(window.google || {}, { picker: { Action: { PICKED: 'picked', CANCEL: 'cancel', ERROR: 'error' }, DocsView: class { setFileIds(id) { window.__shown = id } setMode() {} }, DocsViewMode: { LIST: 1 }, PickerBuilder: class { setAppId() { return this } setDeveloperKey() { return this } setOAuthToken() { return this } addView() { return this } setCallback(f) { this.f = f; return this } build() { const f = this.f; return { setVisible() { window.__picks = (window.__picks || 0) + 1; setTimeout(() => f({ action: window.__pickerError ? 'error' : 'picked' })) } } } } } }); how.callback() } }` }))
  await page.route('https://sheets.googleapis.com/**', async (r) => {
    const u = new URL(r.request().url()); asked.push([u.pathname + u.search, r.request().headers().authorization])
    if (asked.length === 1) return r.fulfill({ status: 404, json: { error: { code: 404 } } })
    await gate
    if (once) { const status = once; once = 0; return r.fulfill({ status, json: { error: { code: status } } }) }
    if (u.searchParams.has('fields')) return r.fulfill({ json: { sheets: [{ properties: { sheetId: 0, title: 'Notes' } }, { properties: { sheetId: 7, title: 'Ms. O\'Neil plan' } }, { properties: { sheetId: 9, title: 'Old', hidden: true } }] } })
    return r.fulfill({ json: { valueRanges: u.searchParams.getAll('ranges').map((name) => ({ values: name === "'Notes'" ? [['Just notes']] : [['Lesson', 'Date', 'Class', 'Homework'], ['1', 'Mar 15', 'Sonnets', 'Read sonnet 18'], ['2', 'Mar 17', 'Sonnet quiz'], ['3', 'Mar 22', 'Staging', 'n/a']] })) } })
  })
  await page.goto(base + '#classes'); await page.getByRole('link', { name: 'Daily plans' }).click()
  await page.getByRole('button', { name: 'Update the plan for World Literature' }).click()
  ok(await page.getByRole('button', { name: 'Find work' }).isDisabled(), `${w} a link that is not Google’s still needs the pasted text`)
  const sheetLink = `https://docs.google.com/spreadsheets/d/${FILE}/edit?gid=7#gid=7`, fromGoogle = page.getByRole('button', { name: 'Read from Google' })
  await page.getByLabel('Link (optional)').fill(sheetLink)
  await page.evaluate(() => { window.__refuse = true }); await fromGoogle.click()
  ok((await page.getByRole('alert').innerText()).includes('Paste the plan instead') && !asked.length, `${w} when Google refuses it says to paste`)
  sent.length = 0; answer = { status: 200, json: { answer: 'H|2|Read sonnet 18\nT|3|Sonnet quiz' } }
  await page.evaluate(() => { window.__refuse = false }); await fromGoogle.click(); await page.getByText('Is this right?').waitFor()
  ok(await page.evaluate((id) => window.__shown === id && window.__picks === 1 && window.__scope === 'https://www.googleapis.com/auth/drive.file', FILE), `${w} Google’s window shows this one file, and only picked files are asked for`)
  ok(asked.length === 3 && asked.every((a) => a[1] === 'Bearer g-token' && a[0].startsWith(`/v4/spreadsheets/${FILE}`)) && decodeURIComponent(asked[2][0]).endsWith("values:batchGet?ranges='Ms. O''Neil plan'&ranges='Notes'"), `${w} the tab the link opens is asked for first, and the hidden tab never: ${asked.at(-1)?.[0]}`)
  ok(sent.length === 1 && sent[0][1] === 'Bearer a.b.c' && sent[0][0] === '# Mon 3/15\n1 Class: Sonnets\n2 HW: Read sonnet 18\n# Wed 3/17\n3 Class: Sonnet quiz\n# Mon 3/22\n4 Class: Staging', `${w} the sheet is cut like a pasted one, and Google’s key stays out of it: ${JSON.stringify(sent[0])}`)
  await page.getByRole('button', { name: /Add \d to Homework/ }).click()
  ok((await page.getByRole('link', { name: /Open/ }).getAttribute('href')) === sheetLink, `${w} the Google link is kept`)
  await page.getByRole('button', { name: 'Update the plan for World Literature' }).click(); await fromGoogle.click(); await page.getByText('Nothing new to add.').waitFor()
  ok(await page.evaluate(() => window.__asked === 2 && window.__picks === 1) && asked.length === 5, `${w} an update reads the saved link again with no new window`)
  // Google's permission can run out, its window can be closed and its file window can fail. Each says what to do next, and none leaves the button stuck.
  const alertSays = async (t) => (await page.getByRole('alert').innerText({ timeout: 3000 }).catch(() => '')).includes(t)
  await page.getByRole('button', { name: 'Back' }).click()
  once = 401; await fromGoogle.click()
  ok(await alertSays('Press Read from Google again'), `${w} when Google’s permission has run out it says to press again`)
  await page.evaluate(() => { window.__closed = true }); await fromGoogle.click()
  ok(await alertSays('window was closed') && await page.evaluate(() => window.__asked === 3), `${w} a closed Google window is not blamed on the school, and Google was asked afresh`)
  await page.evaluate(() => { window.__closed = false; window.__pickerError = true }); once = 404; await fromGoogle.click()
  ok(await alertSays('Google could not be reached') && await fromGoogle.isEnabled(), `${w} an error in Google’s file window ends the read`)
  await page.evaluate(() => { window.__pickerError = false })
  // An edit while Google is still answering drops that read: its answer belongs to what the form said before.
  let go; gate = new Promise((f) => { go = f }); sent.length = 0
  await fromGoogle.click(); await page.getByRole('button', { name: 'Reading…' }).waitFor()
  await page.getByLabel('Link (optional)').fill(`https://docs.google.com/spreadsheets/d/${FILE.replace('1Ab', '1Zz')}/edit`)
  ok(!(await page.getByRole('button', { name: 'Reading…' }).count()) && await fromGoogle.isEnabled(), `${w} editing the link during a read gives the button back`)
  go(); gate = null; await page.waitForTimeout(500)
  ok(!sent.length && !(await page.getByText(/Is this right\?|Nothing new to add\./).count()) && !(await page.getByRole('alert').count()), `${w} and the old read is dropped: nothing goes to the AI and no answer appears`)
  // A dropped read that then fails shows no error, and never opens Google's file window for the link that is gone.
  const other = `https://docs.google.com/spreadsheets/d/${FILE.replace('1Ab', '1Zz')}/edit`, reading = page.getByRole('button', { name: 'Reading…' })
  gate = new Promise((f) => { go = f }); once = 500
  await page.getByLabel('Link (optional)').fill(sheetLink); await fromGoogle.click(); await reading.waitFor(); await page.getByLabel('Link (optional)').fill(other)
  go(); gate = null; await page.waitForTimeout(500)
  ok(!(await page.getByRole('alert').count()), `${w} a dropped read that then fails shows no error`)
  const picks = await page.evaluate(() => window.__picks)
  gate = new Promise((f) => { go = f }); once = 404
  await fromGoogle.click(); await reading.waitFor(); await page.getByLabel('Link (optional)').fill(sheetLink)
  go(); gate = null; await page.waitForTimeout(500)
  ok(await page.evaluate((n) => window.__picks === n, picks) && !(await page.getByRole('alert').count()), `${w} and Google’s file window does not open for the link that is gone`)
  // Closing the form drops its read as well: no AI read is spent for a form the student closed.
  gate = new Promise((f) => { go = f }); sent.length = 0
  await fromGoogle.click(); await reading.waitFor(); await page.getByRole('button', { name: 'Close the plan for World Literature' }).click()
  go(); gate = null; await page.waitForTimeout(500)
  ok(!sent.length, `${w} closing the form during a read spends no AI read`)
  await page.getByRole('button', { name: 'Update the plan for World Literature' }).click()
  // The same for the block: a read for one block must not come back under the other.
  planGate = new Promise((f) => { go = f }); sent.length = 0
  await paste.fill(plan); await find.click(); await page.getByLabel('The second date').check(); await find.click()
  await page.getByRole('button', { name: 'Reading…' }).waitFor(); await page.getByLabel('The first date').check()
  ok(!(await page.getByRole('button', { name: 'Reading…' }).count()) && await find.isEnabled(), `${w} choosing the other block during a read gives the button back`)
  go(); planGate = null; await page.waitForTimeout(500)
  ok(sent.length === 1 && !(await page.getByText(/Is this right\?|Nothing new to add\./).count()), `${w} and the answer for the old block is dropped`)
  // An edit to the pasted text drops a read that then fails: its error does not land on the edited form.
  planGate = new Promise((f) => { go = f }); answer = { status: 503, json: { error: 'Semita’s free AI is used up for today. Try again tomorrow.' } }
  await find.click(); await reading.waitFor(); await paste.fill(plan + '\n')
  go(); planGate = null; await page.waitForTimeout(500)
  ok(!(await page.getByRole('alert').count()) && !(await page.getByText(/Is this right\?|Nothing new to add\./).count()), `${w} an edit to the pasted text drops a read that then fails`)
  answer = { status: 200, json: { answer: 'H|2|Read sonnet 18\nT|3|Sonnet quiz' } }
  // A Google Doc, through the same stand-ins. It reads like a pasted plan, and only the tab the link names is read.
  const para = (text, bullet) => ({ paragraph: { ...(bullet && { bullet: { listId: 'kix.1' } }), elements: [{ textRun: { content: text + '\n' } }] } })
  const docAsked = []
  await page.route('https://docs.googleapis.com/**', (r) => { const u = new URL(r.request().url()); docAsked.push([u.pathname + u.search, r.request().headers().authorization]); return r.fulfill({ json: { tabs: [{ tabProperties: { tabId: 't.0' }, documentTab: { body: { content: [para('Mar 16: Another class'), para('Other work', true)] } } }, { tabProperties: { tabId: 't.abc12' }, documentTab: { body: { content: [para('World Literature'), para('Mar 15: Sonnets'), para('Read sonnet 18', true), para('Mar 17: Sonnet quiz')] } } }] } }) })
  await paste.fill(''); sent.length = 0
  await page.getByLabel('Link (optional)').fill(`https://docs.google.com/document/d/${FILE}/edit?tab=t.abc12`); await fromGoogle.click()
  await page.getByText(/Is this right\?|Nothing new to add\./).first().waitFor()
  ok(sent[0]?.[0] === '# Mon 3/15\n1 Sonnets\n2 Read sonnet 18\n# Wed 3/17\n3 Sonnet quiz', `${w} a Google Doc reads like a pasted plan, and only the tab the link names: ${JSON.stringify(sent[0]?.[0])}`)
  ok(docAsked.length === 1 && docAsked[0][0] === `/v1/documents/${FILE}?includeTabsContent=true` && docAsked[0][1] === 'Bearer g-token', `${w} the Doc is asked for once, with the student’s own permission: ${docAsked[0]?.[0]}`)
  // A sheet with a tab for each term. The address bar names whichever tab was open, and the classes may be in another.
  const [TERMS, PERIODS, BREAK, LATE, CHART, MANY] = ['1Tt', '1Pp', '1Bb', '1Ll', '1Cc', '1Mm'].map((x) => FILE.replace('1Ab', x)), grid = (...days) => [['Date', 'Class', 'Homework'], ...days], tabAsked = []
  const ended = { sheetId: 0, title: 'Term 1', sheetType: 'GRID', values: grid(['Feb 12', 'Satire'], ['Feb 19', 'Satire quiz'], ['Feb 26', 'Satire review', 'Fix the essay']) }, longName = `Unit-13-${'long'.repeat(20)}`
  const books = {
    [TERMS]: [{ sheetId: 0, title: 'Term 1', values: grid(['Jan 12', 'Epic poems', 'Read book 1'], ['Jan 19', 'Epic quiz'], ['Feb 16', 'Term review', 'Term essay']) }, { sheetId: 5, title: 'Term 2', values: grid(['Mar 2', 'Haiku', 'Write three haiku'], ['Mar 4', 'Haiku quiz'], ['Mar 9', 'Free verse', 'n/a']) }, { sheetId: 8, title: 'Last year', hidden: true, values: grid(['Mar 2', 'Old class', 'Old work'], ['Mar 4', 'Old quiz'], ['Mar 9', 'Old verse']) }],
    // Two classes in one file, both meeting now. The tab numbered 0 comes without its number, as Google leaves out a zero in some answers.
    [PERIODS]: [{ sheetId: 4, title: 'Period 1', values: grid(['Mar 2', 'Odes', 'Read ode 1'], ['Mar 4', 'Ode quiz'], ['Mar 9', 'Elegy']) }, { title: 'Period 3', values: grid(['Mar 3', 'Ballads', 'Read ballad 2'], ['Mar 5', 'Ballad quiz'], ['Mar 10', 'Epics']) }],
    // A term that ended three days ago, beside the next one: a week away, and four weeks away.
    [BREAK]: [ended, { sheetId: 5, title: 'Term 2', sheetType: 'GRID', values: grid(['Mar 8', 'Novel', 'Read chapter 1'], ['Mar 10', 'Novel quiz'], ['Mar 15', 'Novel talk']) }],
    [LATE]: [ended, { sheetId: 5, title: 'Term 2', sheetType: 'GRID', values: grid(['Mar 29', 'Novel', 'Read chapter 1'], ['Mar 31', 'Novel quiz'], ['Apr 5', 'Novel talk']) }],
    // A tab that is only a chart has no cells to ask for.
    [CHART]: [{ sheetId: 0, title: 'Plan', sheetType: 'GRID', values: grid(['Mar 2', 'Fables', 'Read fable 1'], ['Mar 4', 'Fable quiz'], ['Mar 9', 'Proverbs']) }, { sheetId: 3, title: 'Scores', sheetType: 'OBJECT' }],
    // More tabs than are read. The link opens the last one, and its name is as long as names get.
    [MANY]: [...Array.from({ length: 12 }, (_, i) => ({ sheetId: i + 1, title: `Unit ${i + 1}`, sheetType: 'GRID', values: [['Just notes']] })), { sheetId: 13, title: longName, sheetType: 'GRID', values: grid(['Mar 2', 'Sagas', 'Read saga 1'], ['Mar 4', 'Saga quiz'], ['Mar 9', 'Myths']) }],
  }
  // Like Google, it gives only the fields asked for. It refuses the whole request when one of the tabs has no cells, which is the worst Google could do.
  await page.route(/sheets\.googleapis\.com\/v4\/spreadsheets\/1(Tt|Pp|Bb|Ll|Cc|Mm)/, (r) => {
    const u = new URL(r.request().url()), tabs = books[u.pathname.split('/')[3]], names = u.searchParams.getAll('ranges'), found = names.map((name) => tabs.find((t) => `'${t.title}'` === name)?.values)
    tabAsked.push(decodeURIComponent(u.search))
    const fields = /properties\((.*)\)/.exec(u.searchParams.get('fields') ?? '')?.[1].split(',')
    if (fields) return r.fulfill({ json: { sheets: tabs.map((t) => ({ properties: Object.fromEntries(Object.entries(t).filter(([k]) => fields.includes(k))) })) } })
    return r.fulfill(found.every(Boolean) ? { json: { valueRanges: found.map((values) => ({ values })) } } : { status: 400, json: { error: { code: 400, message: 'Unable to parse range' } } })
  })
  /** What goes to the AI when this link is read, or the message shown instead. */
  const readOf = async (link) => {
    if (await page.getByRole('button', { name: 'Back' }).count()) await page.getByRole('button', { name: 'Back' }).click()
    sent.length = 0; tabAsked.length = 0
    await page.getByLabel('Link (optional)').fill(link); await fromGoogle.click()
    await page.getByText(/Is this right\?|Nothing new to add\./).or(page.getByRole('alert')).first().waitFor()
    return sent[0]?.[0] ?? `nothing sent: ${await page.getByRole('alert').innerText().catch(() => '')}`
  }
  const sheetOf = (id, gid) => `https://docs.google.com/spreadsheets/d/${id}/edit${gid === undefined ? '' : `?gid=${gid}#gid=${gid}`}`
  const term2 = '# Tue 3/2\n1 Class: Haiku\n2 HW: Write three haiku\n# Thu 3/4\n3 Class: Haiku quiz\n# Tue 3/9\n4 Class: Free verse', period1 = '# Tue 3/2\n1 Class: Odes\n2 HW: Read ode 1\n# Thu 3/4\n3 Class: Ode quiz\n# Tue 3/9\n4 Class: Elegy', period3 = '# Wed 3/3\n1 Class: Ballads\n2 HW: Read ballad 2\n# Fri 3/5\n3 Class: Ballad quiz\n# Wed 3/10\n4 Class: Epics'
  let got = await readOf(sheetOf(TERMS, 0))
  ok(got === term2, `${w} a link that opens a finished tab reads the tab with classes now: ${JSON.stringify(got)}`)
  ok(tabAsked.length === 2 && tabAsked[1] === "?ranges='Term 1'&ranges='Term 2'", `${w} every tab on show is asked for, the linked one first and the hidden one never: ${tabAsked[1]}`)
  got = await readOf(sheetOf(TERMS)); ok(got === term2, `${w} and so does a link that names no tab: ${JSON.stringify(got)}`)
  got = await readOf(sheetOf(PERIODS, 0)); ok(got === period3, `${w} of two tabs with classes now, the one the link opens is read: ${JSON.stringify(got)}`)
  got = await readOf(sheetOf(PERIODS)); ok(got === period1, `${w} and the first of them when the link names none: ${JSON.stringify(got)}`)
  // Another tab than the linked one can be read, so the student is told which before anything is added.
  const review = () => page.getByRole('region', { name: 'Found in World Literature' }).innerText({ timeout: 3000 }).catch(() => ''), says = async (t) => (await review()).includes(t)
  ok(await says('From the tab “Period 1”.'), `${w} the tab that was read is named`)
  got = await readOf(sheetOf(TERMS, 8)); ok(got === term2 && await says('From the tab “Term 2”.') && !tabAsked[1].includes('Last year'), `${w} a link that opens a hidden tab reads the one with classes now, and never the hidden one: ${tabAsked[1]}`)
  got = await readOf(sheetOf(BREAK, 0)); ok(got === '# Mon 3/8\n1 Class: Novel\n2 HW: Read chapter 1\n# Wed 3/10\n3 Class: Novel quiz\n# Mon 3/15\n4 Class: Novel talk', `${w} days after a term ends, the tab with classes to come is read: ${JSON.stringify(got)}`)
  got = await readOf(sheetOf(LATE, 5)); ok(got === '# Fri 2/26\n1 Class: Satire review\n2 HW: Fix the essay', `${w} when no class comes soon, the tab with the last class is read: ${JSON.stringify(got)}`)
  got = await readOf(sheetOf(CHART, 0)); ok(got === '# Tue 3/2\n1 Class: Fables\n2 HW: Read fable 1\n# Thu 3/4\n3 Class: Fable quiz\n# Tue 3/9\n4 Class: Proverbs' && tabAsked[1] === "?ranges='Plan'", `${w} a tab that is only a chart does not stop the read: ${JSON.stringify(got)}`)
  const one = await review(); ok(one && !one.includes('From the tab'), `${w} with one tab to read, no tab is named`)
  got = await readOf(sheetOf(MANY, 13)); ok(got === '# Tue 3/2\n1 Class: Sagas\n2 HW: Read saga 1\n# Thu 3/4\n3 Class: Saga quiz\n# Tue 3/9\n4 Class: Myths' && tabAsked[1].startsWith(`?ranges='${longName}'&ranges='Unit 1'&`) && tabAsked[1].split('ranges=').length === 13, `${w} of 13 tabs, 12 are asked for and the linked last one is among them: ${JSON.stringify(got)}`)
  ok(await says(longName) && !(await wide(page)), `${w} a very long tab name fits`)
  ok(!errors.length, `${w} no errors ${errors.slice(0, 2)}`)
}
await browser.close()
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0)
