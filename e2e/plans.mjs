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
    await page.goto(base + '#classes/plans'); await page.waitForSelector('h1:text("Daily plans")')
    const marked = () => page.locator('nav [aria-current="page"]').allTextContents()
    const tab = async () => (w > 800 ? (await marked()).join().trim() === 'Daily plans' : (await page.locator('#more [aria-current="page"]').textContent())?.trim() === 'Daily plans')
    ok(await tab(), `${w} the old #classes/plans link opens the Daily plans tab and marks it`)
    await page.goto(base + '#classes'); await page.goto(base + '#plans'); await page.waitForSelector('h1:text("Daily plans")')
    ok(await tab(), `${w} #plans opens it too`)
    return page
  }
  // A warning that is not red. The form's own status line is a paragraph, a warning is not.
  const warning = (page) => page.locator('form div[role]')
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)

  const demo = await open(false)
  await demo.route('**/ai/**', (r) => r.abort())
  await demo.getByRole('button', { name: 'Add the plan for AP Chemistry' }).click()
  await demo.getByRole('button', { name: 'Add the plan for Spanish' }).click(); await demo.setViewportSize({ width: w, height: 640 })
  ok(!(await demo.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)), `${w} demo: with a plan form open on a short screen, only the page's own area scrolls (no blank space under the app)`)
  await demo.setViewportSize({ width: w, height: h }); await demo.getByRole('button', { name: 'Add the plan for AP Chemistry' }).click()
  let text = ''
  // A sample with no recorded answer fails this part and lets the rest run.
  try {
    await demo.getByRole('button', { name: 'Try a sample plan' }).click()
    await demo.getByText('Is this right?').waitFor({ timeout: 5000 })
    text = await demo.locator('main').innerText()
    ok(/Recorded answer from Gemma/.test(text) && /1 already in Homework/.test(text) && /Watch 5\.3 video/.test(text), `${w} demo: says it is a recording, finds the homework line, and the lab already in Homework is not offered again`)
    await demo.screenshot({ path: `${S}${w}-plans-demo.png`, fullPage: true })
    await demo.getByRole('button', { name: /^Add \d+ to Homework$/ }).click()
    await demo.goto(base + '#homework'); ok((await demo.locator('main').innerText()).includes('Short quiz'), `${w} demo: the quiz is in Homework`)
  } catch (e) { ok(false, `${w} demo: the sample plan is read: ${e.message.split('\n')[0]}`) }

  const page = await open(true), sent = []
  let planGate = null, answer = { status: 503, json: { error: 'Semita’s free AI is used up for today. Try again tomorrow.' } }
  await page.route('**/api/plan', async (r) => { sent.push([r.request().postData(), r.request().headers().authorization]); await planGate; return r.fulfill(answer) })
  await page.getByRole('button', { name: 'Add the plan for World Literature' }).click()
  const paste = page.getByLabel(/paste it here/), find = page.getByRole('button', { name: 'Find work' })
  await paste.fill('Nothing with a date'); await find.click()
  ok((await page.getByRole('alert').innerText()).startsWith('Semita found no class dates') && (await page.getByRole('alert').innerText()).includes('Semita read this first: Nothing with a date') && !sent.length, `${w} text that is no plan is refused and not sent`)
  await page.getByLabel('Link (optional)').fill('https://docs.example/plan')
  await paste.fill(plan); await find.click()
  await page.getByText('Which are yours?').waitFor(); ok(await find.isDisabled() && !sent.length, `${w} asks which date is yours first`)
  await page.getByLabel('The second date').check(); await page.screenshot({ path: `${S}${w}-plans-form.png`, fullPage: true }); await find.click()
  ok((await warning(page).innerText()).includes('used up for today') && (await paste.inputValue()) === plan, `${w} when the free AI is used up it says so and keeps the text`)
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
  await page.goto(base + '#plans')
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
  const alertSays = async (t) => (await warning(page).innerText({ timeout: 3000 }).catch(() => '')).includes(t)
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
  ok(!sent.length && !(await page.getByText(/Is this right\?|Nothing new to add\./).count()) && !(await warning(page).count()), `${w} and the old read is dropped: nothing goes to the AI and no answer appears`)
  // A dropped read that then fails shows no error, and never opens Google's file window for the link that is gone.
  const other = `https://docs.google.com/spreadsheets/d/${FILE.replace('1Ab', '1Zz')}/edit`, reading = page.getByRole('button', { name: 'Reading…' })
  gate = new Promise((f) => { go = f }); once = 500
  await page.getByLabel('Link (optional)').fill(sheetLink); await fromGoogle.click(); await reading.waitFor(); await page.getByLabel('Link (optional)').fill(other)
  go(); gate = null; await page.waitForTimeout(500)
  ok(!(await warning(page).count()), `${w} a dropped read that then fails shows no error`)
  const picks = await page.evaluate(() => window.__picks)
  gate = new Promise((f) => { go = f }); once = 404
  await fromGoogle.click(); await reading.waitFor(); await page.getByLabel('Link (optional)').fill(sheetLink)
  go(); gate = null; await page.waitForTimeout(500)
  ok(await page.evaluate((n) => window.__picks === n, picks) && !(await warning(page).count()), `${w} and Google’s file window does not open for the link that is gone`)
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
  ok(!(await warning(page).count()) && !(await page.getByText(/Is this right\?|Nothing new to add\./).count()), `${w} an edit to the pasted text drops a read that then fails`)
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
  await page.route(/sheets\.googleapis\.com\/v4\/spreadsheets\/1(Tt|Pp|Bb|Ll|Cc|Mm|Kk|Nn|Oo)/, (r) => {
    const u = new URL(r.request().url()), tabs = books[u.pathname.split('/')[3]], names = u.searchParams.getAll('ranges'), found = names.map((name) => tabs.find((t) => `'${t.title}'` === name)?.values)
    tabAsked.push(decodeURIComponent(u.search))
    const fields = /properties\((.*)\)/.exec(u.searchParams.get('fields') ?? '')?.[1].split(',')
    if (fields) return r.fulfill({ json: { sheets: tabs.map((t) => ({ properties: Object.fromEntries(Object.entries(t).filter(([k]) => fields.includes(k))) })) } })
    return r.fulfill(found.every(Boolean) ? { json: { valueRanges: found.map((values) => ({ values })) } } : { status: 400, json: { error: { code: 400, message: 'Unable to parse range' } } })
  })
  /** What goes to the AI when this link is read, or the message shown instead. */
  const endedSays = page.getByRole('status').filter({ hasText: 'This plan ends on' })
  const readOf = async (link) => {
    if (await page.getByRole('button', { name: 'Back' }).count()) await page.getByRole('button', { name: 'Back' }).click()
    sent.length = 0; tabAsked.length = 0
    await page.getByLabel('Link (optional)').fill(link); await fromGoogle.click()
    await page.getByText(/Is this right\?|Nothing new to add\./).or(warning(page)).or(endedSays).first().waitFor()
    return sent[0]?.[0] ?? `nothing sent: ${await warning(page).or(endedSays).innerText().catch(() => '')}`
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
  got = await readOf(sheetOf(CHART, 0)); ok(got === '# Tue 3/2\n1 Class: Fables\n2 HW: Read fable 1\n# Thu 3/4\n3 Class: Fable quiz\n# Tue 3/9\n4 Class: Proverbs' && tabAsked[1] === "?ranges='Plan'", `${w} a tab that is only a chart does not stop the read: ${JSON.stringify(got)}`)
  const one = await review(); ok(one && !one.includes('From the tab'), `${w} with one tab to read, no tab is named`)
  got = await readOf(sheetOf(MANY, 13)); ok(got === '# Tue 3/2\n1 Class: Sagas\n2 HW: Read saga 1\n# Thu 3/4\n3 Class: Saga quiz\n# Tue 3/9\n4 Class: Myths' && tabAsked[1].startsWith(`?ranges='${longName}'&ranges='Unit 1'&`) && tabAsked[1].split('ranges=').length === 13, `${w} of 13 tabs, 12 are asked for and the linked last one is among them: ${JSON.stringify(got)}`)
  ok(await says(longName) && !(await wide(page)), `${w} a very long tab name fits`)
  // Blocks. PowerSchool says which block a class is, and a plan has a column of dates for each. Everything here is made up.
  const COURSES = [{ id: 'lit', name: 'World Literature' }, { id: 'chem', name: 'AP Chemistry' }, { id: 'econ', name: 'AP Economics' }, { id: 'c2', name: 'AP Macroeconomics' }, { id: 'c1', name: 'Ceramics' }]
  const PERIOD = [['World Literature', 'D(A)'], ['AP Chemistry', '3(M-F)'], ['AP Economics', 'B(A)']] // Macroeconomics is not listed by its own name
  /** Starts over as a student with these PowerSchool periods (none: never read) and these saved plans. */
  const as = async (periods, plans = {}, deadlines = [], picks = {}) => {
    await page.evaluate(([courses, periods, plans, deadlines, picks]) => {
      const a = JSON.parse(localStorage.getItem('semita.account'))
      Object.assign(a, { courses, plans, deadlines, picks, school: periods ? { who: { powerschool: 'Mai' }, at: { powerschool: Date.now() }, from: {}, courses: periods.map(([name, period]) => ({ name, period, from: 'powerschool' })), work: [], history: [] } : undefined })
      localStorage.setItem('semita.account', JSON.stringify(a))
    }, [COURSES, periods, plans, deadlines, picks])
    await page.goto(base + '#classes'); await page.reload()
  }
  const list = async () => { await page.goto(base + '#classes'); await page.goto(base + '#plans'); await page.waitForSelector('h1:text("Daily plans")') }
  const openPlan = async (name) => { await list(); await page.getByRole('button', { name: new RegExp(`(Add|Update) the plan for ${name}$`) }).click() }
  const status = (name) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) }).getByRole('status').first().innerText({ timeout: 3000 }).catch(() => '')
  const main = () => page.locator('main').innerText()
  /** Waits for a result, a refusal or the question, and never throws: the checks say what is wrong. */
  const settle = async () => {
    for (let i = 0; i < 50; i++) {
      const t = await main()
      if (/Is this right\?|Nothing new to add\./.test(t) || await warning(page).count() || t.includes('This plan ends on') || (t.includes('Which are yours?') && !t.includes('Reading…'))) return
      await page.waitForTimeout(100)
    }
  }
  const press = async () => { await page.locator('form button:not([type=button])').click({ timeout: 3000 }).catch(() => {}); await settle() }
  const pasted = async (name, text) => { await openPlan(name); sent.length = 0; await paste.fill(text); await press() }
  const found = (name) => page.getByRole('region', { name: `Found in ${name}` }).innerText({ timeout: 1000 }).catch(() => '')
  const asks = async () => (await main()).includes('Which are yours?')
  const tick = (name) => page.getByRole('radio', { name }).check({ timeout: 2000 }).catch(() => {})
  const ticked = (name) => page.getByRole('radio', { name }).isChecked({ timeout: 2000 }).catch(() => false)
  const back = async () => { await page.getByRole('button', { name: 'Back' }).click({ timeout: 2000 }).catch(() => {}) }
  const show = () => JSON.stringify(sent[0]?.[0])

  await as(PERIOD)
  await list()
  let line = await status('World Literature'); ok(line === 'Block D · No plan yet', `${w} the list starts with the class’s block: ${line}`)
  line = await status('AP Chemistry'); ok(line === 'Period 3 · No plan yet', `${w} a numbered period is called a period: ${line}`)
  line = await status('AP Macroeconomics'); ok(line === 'Block B · No plan yet', `${w} a class PowerSchool lists under a broader name gets its block: ${line}`)
  line = await status('Ceramics'); ok(line === 'No plan yet', `${w} nothing is added for a class PowerSchool does not list: ${line}`)

  const sheet = [['F Block', 'D Block', 'B Block', 'Class', 'Homework'], ['Mar 3', 'Mar 2', 'Mar 4', 'Haiku', 'Write three haiku'], ['Mar 8', 'Mar 5', 'Mar 9', 'Haiku quiz'], ['Mar 11', 'Mar 10', 'Mar 12', 'Free verse']].map((r) => r.join('\t')).join('\n')
  const cut = (a, b, c) => `# ${a}\n1 Class: Haiku\n2 HW: Write three haiku\n# ${b}\n3 Class: Haiku quiz\n# ${c}\n4 Class: Free verse`
  const dBlock = cut('Tue 3/2', 'Fri 3/5', 'Wed 3/10'), fBlock = cut('Wed 3/3', 'Mon 3/8', 'Thu 3/11'), bBlock = cut('Thu 3/4', 'Tue 3/9', 'Fri 3/12')
  answer = { status: 200, json: { answer: 'H|2|Write three haiku\nT|3|Haiku quiz' } }
  await pasted('World Literature', sheet)
  ok(!(await asks()) && sent.length === 1 && sent[0][0] === dBlock, `${w} three block columns are read with no question, and PowerSchool’s is the one sent: ${show()}`)
  text = await found('World Literature'); ok(text.includes('From the column “D Block”, your block in PowerSchool.'), `${w} the result says the column is from PowerSchool`)
  await back()
  const names = await page.getByRole('radio').count()
  ok(names === 3 && await ticked('D Block'), `${w} Back shows the three columns with the chosen one ticked (${names} shown)`)
  sent.length = 0; await tick('F Block'); await press(); text = await found('World Literature')
  ok(sent.length === 1 && sent[0][0] === fBlock, `${w} and choosing another column reads that one: ${show()}`)
  ok(text.includes('From the column “F Block”.') && !text.includes('your block in PowerSchool'), `${w} a column the student chose is not credited to PowerSchool`)
  await page.getByRole('button', { name: /^Add \d+ to Homework$|^Save plan$/ }).click({ timeout: 2000 }).catch(() => {})
  await list(); await page.reload(); await page.waitForSelector('h1:text("Daily plans")')
  line = await status('World Literature'); ok(line === 'Block D · Read Mar 1', `${w} a plan that was read keeps the block before the date: ${line}`)

  await as(PERIOD); await pasted('World Literature', sheet)
  await page.getByRole('button', { name: /^Add \d+ to Homework$|^Save plan$/ }).click({ timeout: 2000 }).catch(() => {})
  await pasted('World Literature', sheet); text = await found('World Literature')
  ok(sent[0]?.[0] === dBlock && text.includes('From the column “D Block”, your block in PowerSchool.'), `${w} an update still follows PowerSchool: the column it chose was not saved as the student’s own`)

  await pasted('AP Macroeconomics', sheet); text = await found('AP Macroeconomics')
  ok(sent[0]?.[0] === bBlock && text.includes('From the column “B Block”, your block in PowerSchool.'), `${w} and a plan for that broader class reads its block’s column: ${show()}`)

  await as(PERIOD, { lit: { read: Date.parse('2027-02-22T16:00:00Z'), block: 'F Block', lessons: [], work: [] } })
  await pasted('World Literature', sheet); text = await found('World Literature')
  ok(sent[0]?.[0] === fBlock && text.includes('From the column “F Block”.') && !text.includes('your block in PowerSchool'), `${w} the student’s saved column wins over PowerSchool: ${show()}`)

  const several = 'This plan has several dates for each lesson. Which are yours?'
  for (const [periods, why] of [[null, 'with nothing from PowerSchool'], [[['World Literature', 'A(A)']], 'when no column is the class’s block']]) {
    await as(periods); await pasted('World Literature', sheet)
    ok((await main()).includes(several) && !sent.length, `${w} ${why} it asks, says several, and sends nothing before an answer`)
  }
  await tick('F Block'); await press(); text = await found('World Literature')
  ok(sent[0]?.[0] === fBlock && text.includes('From the column “F Block”.') && !text.includes('your block in PowerSchool'), `${w} the answer is read, and the column is named: ${show()}`)

  // Column names that do not settle it: two that fit, and a range of periods. And the short ways of naming a period.
  const renamed = (...heads) => sheet.replace('F Block\tD Block\tB Block', heads.join('\t'))
  for (const [period, heads, why] of [['D(A)', ['A/D', 'D Block', 'B Block'], 'two columns fit the block'], ['3(A)', ['Period 3-5', 'Period 1', 'Period 2'], 'a column is a range of periods']]) {
    await as([['World Literature', period]]); await pasted('World Literature', renamed(...heads))
    ok(await asks() && !sent.length, `${w} when ${why} it asks`)
  }
  for (const heads of [['P1', 'P3', 'P5'], ['1st Period', '3rd Period', '5th Period']]) {
    await as([['World Literature', '3(A)']]); await pasted('World Literature', renamed(...heads))
    ok(sent[0]?.[0] === dBlock, `${w} “${heads[1]}” is period 3: ${show()}`)
  }
  // No block when PowerSchool gives two, when only another kind of economics is listed, or when the listed class was left out.
  for (const [periods, picks, name, why] of [[[['World Literature', 'D(A)'], ['World Literature', 'F(A)']], {}, 'World Literature', 'two blocks are listed'], [[['AP Macroeconomics', 'C(A)']], {}, 'AP Economics', 'only Macroeconomics is listed'], [[['AP Economics', 'B(A)']], { 'AP Economics': 'skip' }, 'AP Macroeconomics', 'the broader class was left out']]) {
    await as(periods, {}, [], picks); await list(); line = await status(name)
    ok(line === 'No plan yet', `${w} no block when ${why}: ${line}`)
  }

  // A tab for each term, each with a column per block. Only this class's column says which tab is now: the other column points at Term 1.
  const [BLOCKS, FIRST, SECOND] = ['1Kk', '1Nn', '1Oo'].map((x) => FILE.replace('1Ab', x)), cols = (...rows) => [['F Block', 'D Block', 'Class', 'Homework'], ...rows]
  books[BLOCKS] = [{ sheetId: 0, title: 'Term 1', values: cols(['Mar 2', 'Feb 12', 'Satire'], ['Mar 4', 'Feb 19', 'Satire quiz'], ['Mar 9', 'Feb 26', 'Satire review']) }, { sheetId: 5, title: 'Term 2', values: cols(['Mar 29', 'Mar 3', 'Ballads', 'Read ballad 2'], ['Mar 31', 'Mar 5', 'Ballad quiz'], ['Apr 5', 'Mar 10', 'Epics']) }]
  await as(PERIOD); await openPlan('World Literature'); sent.length = 0
  await page.getByLabel('Link (optional)').fill(sheetOf(BLOCKS, 0)); await press(); text = await found('World Literature')
  ok(!(await asks()) && sent[0]?.[0] === period3, `${w} in a Google Sheet the right tab and the right column are read together: ${show()}`)
  ok(text.includes('From the tab “Term 2”, column “D Block”, your block in PowerSchool.'), `${w} and both are named`)

  // What is sent: every class from the last one before today (no more than a week back) to the end of the plan.
  const days = (...list) => list.map(([day, what]) => `${day}\n${what}\n`).join('')
  await as(null); await openPlan('Ceramics')
  got = await readOf(sheetOf(LATE, 0)); ok(got === '# Mon 3/29\n1 Class: Novel\n2 HW: Read chapter 1\n# Wed 3/31\n3 Class: Novel quiz\n# Mon 4/5\n4 Class: Novel talk', `${w} a class four weeks away beats a tab with only its last class: ${JSON.stringify(got)}`)
  // A tab with classes now beside one that starts in April, later than three weeks away, in both orders, with the link on the April one.
  const nowTab = { sheetId: 4, title: 'Now', values: grid(['Mar 2', 'Odes', 'Read ode 1'], ['Mar 4', 'Ode quiz'], ['Mar 9', 'Elegy']) }, april = { sheetId: 6, title: 'April', values: grid(['Apr 19', 'Myths'], ['Apr 21', 'Myth quiz'], ['Apr 26', 'Legends']) }
  books[FIRST] = [nowTab, april]; books[SECOND] = [april, nowTab]
  for (const [id, order] of [[FIRST, 'first'], [SECOND, 'second']]) {
    got = await readOf(sheetOf(id, 6)); ok(got === period1, `${w} classes now beat classes much later, with that tab ${order}: ${JSON.stringify(got)}`)
  }

  await pasted('Ceramics', days(['Mar 15', 'Glazing'], ['Mar 29', 'Kiln loading'], ['Apr 5', 'Wheel work'], ['Jun 8', 'Critique']))
  ok(sent[0]?.[0] === '# Mon 3/15\n1 Glazing\n# Mon 3/29\n2 Kiln loading\n# Mon 4/5\n3 Wheel work\n# Tue 6/8\n4 Critique', `${w} the plan is sent to its end: ${show()}`)
  await pasted('Ceramics', days(['Mar 29', 'Glazing'], ['Mar 31', 'Kiln loading']))
  ok(sent[0]?.[0] === '# Mon 3/29\n1 Glazing\n# Wed 3/31\n2 Kiln loading', `${w} a next class more than three weeks away is read: ${show() ?? await warning(page).innerText({ timeout: 1000 }).catch(() => 'nothing sent')}`)

  await pasted('Ceramics', days(['Feb 26', 'Glazing'], ['Mar 15', 'Kiln loading']))
  ok(sent[0]?.[0] === '# Fri 2/26\n1 Glazing\n# Mon 3/15\n2 Kiln loading', `${w} the last class is sent even when the next is two weeks away: ${show()}`)
  await pasted('Ceramics', 'Date\tLesson\nMar 8\tRivers\nMar 10\tLakes\nMar 12\tHills\nMar 15 visit to the pottery studio\tClay')
  ok((await page.locator('main').innerText()).includes('Semita could not read this date: Mar 15. Check it in the plan.'), `${w} a date that was not read is named`)
  const over = 'This plan ends on Feb 26. The link is saved. If homework was set that day, add it in Homework. Check again when your teacher adds classes.'
  await pasted('Ceramics', days(['Feb 22', 'Glazing'], ['Feb 26', 'Kiln loading']))
  line = await page.locator('form').getByRole('status').innerText({ timeout: 1000 }).catch(() => ''); ok(line === over.replace(' The link is saved.', '') && !sent.length && !(await page.getByRole('alert').count()), `${w} a plan with no class to come says so, not as an error, and sends nothing: ${line} ${show() ?? ''}`)
  line = await status('Ceramics'); ok(line === 'Ended Feb 26.', `${w} and its row says it ended: ${line}`)
  books[FIRST] = [{ sheetId: 4, title: 'About', values: [['Just notes']] }, { sheetId: 6, title: 'Ended', values: grid(['Feb 12', 'Satire'], ['Feb 19', 'Satire quiz'], ['Feb 26', 'Satire review']) }]
  await openPlan('Ceramics'); got = await readOf(sheetOf(FIRST, 4)); ok(!got.includes('no class dates'), `${w} a tab with only its last class beats one that is no plan: ${JSON.stringify(got)}`)
  ok(got === `nothing sent: ${over}`, `${w} and a tab that is over says so: ${JSON.stringify(got)}`)

  // What the AI read is there to open: the very text that was sent.
  const details = page.getByRole('region', { name: /^Found in / }).locator('details').filter({ hasText: 'What the AI read' }), summary = details.locator('summary')
  const title = async () => (await summary.innerText({ timeout: 2000 }).catch(() => '')).trim()
  answer = { status: 200, json: { answer: 'T|1|Unit exam' } }
  await as(PERIOD); await pasted('World Literature', plan.replace('Read poem 3', `Read poem 3\n\tEssay ${'long'.repeat(30)}`))
  ok(await asks() && !sent.length, `${w} a block letter never chooses the first or second date`)
  await tick('The second date'); await press()
  ok(await details.evaluate((d) => !d.open, null, { timeout: 2000 }).catch(() => false), `${w} what the AI read starts closed`)
  let head = await title(); ok(head === 'What the AI read: 3 classes, Mar 2 to Mar 9', `${w} it says how many classes and which dates: ${head}`)
  await summary.click({ timeout: 2000 }).catch(() => {})
  const lines = (t) => t.split('\n').map((l) => l.trim().replace(/^# /, '')).filter(Boolean)
  const shown = lines(await details.innerText({ timeout: 2000 }).catch(() => '')).slice(1)
  ok(sent.length === 1 && JSON.stringify(shown) === JSON.stringify(lines(sent[0][0])), `${w} opened, it holds exactly what was sent, line by line: ${JSON.stringify(shown)}`)
  const look = (t) => details.getByText(t).first().evaluate((e) => ({ heading: !!e.closest('h1,h2,h3,h4,h5,h6,[role=heading]'), style: `${getComputedStyle(e).fontWeight} ${getComputedStyle(e).fontSize}` }), null, { timeout: 2000 }).catch(() => null)
  const dateLine = await look(/^(# )?Tue 3\/2$/), workLine = await look('2 Poems')
  ok(!!dateLine && !!workLine && (dateLine.heading || dateLine.style !== workLine.style), `${w} each class date is a small heading`)
  const fits = await details.evaluate((d) => [d, ...d.querySelectorAll('*')].every((e) => e.getBoundingClientRect().right <= innerWidth && (!e.clientWidth || e.scrollWidth <= e.clientWidth + 1)), null, { timeout: 2000 }).catch(() => false)
  ok(fits && !(await wide(page)), `${w} and it wraps, with nothing sticking out`)
  await page.screenshot({ path: `${S}${w}-plans-read.png`, fullPage: true })
  answer = { status: 200, json: { answer: '' } }
  await pasted('Ceramics', days(['Mar 2', 'Glazing']))
  head = await title(); ok(head === 'What the AI read: 1 class, Mar 2', `${w} one class is said as one: ${head}`)
  const isOpen = () => details.evaluate((d) => d.open, null, { timeout: 2000 }).catch(() => false)
  ok((await main()).includes('Nothing new to add.') && await isOpen(), `${w} with nothing to add, what the AI read starts open`)
  // The same plan a second time: the lines that were read are there to see.
  answer = { status: 200, json: { answer: 'H|1|Glazing' } }
  await as(null); await pasted('Ceramics', days(['Mar 2', 'Glazing'], ['Mar 4', 'Glaze test tiles due']))
  await page.getByRole('button', { name: /^Add \d+ to Homework$/ }).click({ timeout: 2000 }).catch(() => {})
  await pasted('Ceramics', days(['Mar 2', 'Glazing'], ['Mar 4', 'Glaze test tiles due']))
  ok((await main()).includes('Nothing new to add.') && await isOpen() && await details.getByText(/Glaze test tiles due/).isVisible(), `${w} a second read of the same plan shows the lines it read`)
  // A whole term: 30 classes, Tuesdays and Thursdays from Mar 2 to Jun 10. Work up to Mar 23, three weeks after the next class, is listed; the rest waits in a closed group.
  const on = (i) => new Date(Date.UTC(2027, 2, 2 + 7 * Math.floor(i / 2) + 2 * (i % 2))).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const term = (quizzes) => ['Date\tClass', ...Array.from({ length: 30 }, (_, i) => `${on(i)}\t${quizzes.includes(i + 1) ? 'Quiz on topic' : 'Topic'} ${i + 1}`)].join('\n')
  const named = (...list) => ({ status: 200, json: { answer: list.map((n) => `T|${n}|Quiz on topic ${n}`).join('\n') } })
  const region = page.getByRole('region', { name: 'Found in World Literature' }), group = region.locator('details').filter({ has: page.locator('summary', { hasText: /^\s*\d+ (more|later),/ }) })
  const words = async () => (await group.locator('summary').innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ').trim()
  const opened = () => group.evaluate((d) => d.open, null, { timeout: 2000 }).catch(() => null)
  const rows = () => region.getByRole('checkbox').count()
  const add = region.getByRole('button', { name: /^Add \d+ to Homework$|^Save plan$/ }), button = () => add.innerText({ timeout: 2000 }).catch(() => '')
  const all = [1, 3, 7, 8, 12, 20, 30] // classes with a quiz: the 7th is on Mar 23, the 8th on Mar 25
  await as(PERIOD); answer = named(...all); await pasted('World Literature', term(all))
  head = await words(); ok(head === '4 more, Mar 25 to Jun 10', `${w} work more than three weeks off is in a group that says how much and when: ${head}`)
  let n = await rows(); ok(await opened() === false && n === 3 && await region.getByRole('checkbox', { name: /topic 7\b/ }).count() === 1, `${w} the group is closed, and work up to three weeks after the next class is listed (${n} rows on show)`)
  const y = async (l) => (await l.boundingBox({ timeout: 2000 }).catch(() => null))?.y ?? NaN
  ok(await y(region.getByRole('checkbox', { name: /topic 7\b/ })) < await y(group) && await y(group) < await y(add), `${w} the group is under the list and above the buttons`)
  line = await button(); ok(line === 'Add 7 to Homework', `${w} the button counts the closed rows too: ${line}`)
  await group.locator('summary').click({ timeout: 2000 }).catch(() => {})
  n = await rows(); ok(await opened() === true && n === 7 && await group.getByRole('checkbox', { checked: true }).count() === 4, `${w} opening the group shows its rows, all ticked (${n} rows on show)`)
  ok(!(await wide(page)), `${w} the open group fits`); await page.screenshot({ path: `${S}${w}-plans-term.png`, fullPage: true })
  await group.getByRole('checkbox', { name: /topic 30\b/ }).uncheck({ timeout: 2000 }).catch(() => {})
  line = await button(); ok(line === 'Add 6 to Homework', `${w} unticking one in the group lowers the number: ${line}`)
  await add.click({ timeout: 2000 }).catch(() => {})
  await page.goto(base + '#homework'); text = await main()
  ok([1, 3, 7, 8, 12, 20].every((i) => new RegExp(`Quiz on topic ${i}\\b`).test(text)) && !/topic 30\b/.test(text), `${w} every ticked quiz is in Homework, those from the group too`)
  await pasted('World Literature', term(all))
  const read_ = region.locator('details').filter({ hasText: 'What the AI read' })
  ok((await main()).includes('Nothing new to add.') && await read_.evaluate((d) => d.open, null, { timeout: 2000 }).catch(() => false) && await read_.getByText(/Quiz on topic 30\b/).isVisible(), `${w} the term read again has nothing new and shows what the AI read`)

  await as(PERIOD); answer = named(1, 3, 7, 8, 30); await pasted('World Literature', term(all)) // the model misses the quizzes of the 12th and 20th
  head = await words(); line = await button()
  ok(head === '4 more, Mar 25 to Jun 10, 2 to check' && line === 'Add 5 to Homework', `${w} the group says how many rows need a look, and they start unticked: ${head}; ${line}`)
  await as(PERIOD); answer = named(1, 8); await pasted('World Literature', term([1, 8]))
  head = await words(); ok(head === '1 more, Mar 25', `${w} one later item is one date: ${head}`)
  await as(PERIOD); answer = named(8, 30); await pasted('World Literature', term([8, 30]))
  head = await words(); ok(head === '2 later, Mar 25 to Jun 10' && await opened() === true && await rows() === 2, `${w} with nothing due within three weeks the result starts with the group’s heading and dates: ${head}`)

  // Homework: a long "Later" is closed, like "Done".
  const later = (count) => Array.from({ length: count }, (_, i) => ({ day: 10 + i, title: `Reading log ${i + 1}`, course: 'lit' }))
  const homework = async (count) => { await as(null, {}, later(count)); await page.goto(base + '#homework'); await page.waitForSelector('h1:text("Homework")') }
  const shut = page.locator('main details').filter({ has: page.locator('summary', { hasText: 'Later' }) }), seen = () => page.getByRole('checkbox', { name: /^Reading log \d+ done$/ }).count()
  await homework(10); n = await seen()
  ok(!(await shut.count()) && n === 10 && await page.getByRole('list', { name: 'Later' }).isVisible(), `${w} ten later items are a plain list (${n} on show)`)
  await homework(11); n = await seen()
  head = (await shut.locator('summary').innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ').trim()
  ok(head === 'Later 11, Mar 11 to Mar 21' && n === 0, `${w} eleven are a closed group with their number and dates: ${head} (${n} on show)`)
  await shut.locator('summary').click({ timeout: 2000 }).catch(() => {}); n = await seen(); ok(n === 11, `${w} and opening it shows all eleven (${n})`)
  // Removing one unfolds the list at ten; Undo folds it again, and the row it brings back must still be on show.
  for (const name of ['Remove Reading log 3', 'Undo']) await page.getByRole('button', { name, exact: true }).click({ timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(200); ok(await page.getByRole('checkbox', { name: 'Reading log 3 done' }).isVisible(), `${w} Undo brings a row back where it can be seen`)

  // A pasted document with a line for each of two blocks.
  const both = days(['Mar 2', 'Poems\nG Block exam: 9:00\nH Block exam: 10:15'], ['Mar 4', 'Drama'])
  answer = { status: 200, json: { answer: '' } }
  await as([['World Literature', 'G(A)']]); await pasted('World Literature', both); text = await found('World Literature')
  ok(text.includes('exam: 9:00') && !text.includes('10:15') && sent[0]?.[0].includes('exam: 9:00') && !sent[0][0].includes('10:15'), `${w} only the student’s block’s line is shown and sent: ${show()}`)
  await as(null); await pasted('World Literature', both)
  ok(sent[0]?.[0].includes('G Block exam') && sent[0][0].includes('H Block exam'), `${w} with no block known, both lines stay: ${show()}`)
  // A date that moved is a change to Homework, not one more thing. The class has a block, so the status line keeps it.
  const act = () => page.evaluate(() => { const e = document.activeElement; return e.name === 'block' ? 'first choice' : e.getAttribute('aria-label') ?? e.textContent })
  const main_ = region.getByRole('button', { name: /^(Add \d+ to Homework|Save \d+ changes?|Save plan)$/ }), mainSays = () => main_.innerText({ timeout: 2000 }).catch(() => '')
  const press_ = () => main_.click({ timeout: 2000 }).catch(() => {})
  const two = (a, b) => days([a, 'Glaze quiz'], [b, 'Kiln quiz'])
  answer = { status: 200, json: { answer: 'T|1|Glaze quiz\nT|2|Kiln quiz' } }
  await as(PERIOD); await pasted('World Literature', two('Mar 9', 'Mar 16')); await press_()
  line = await status('World Literature'); ok(line === 'Block D · 2 added to Homework', `${w} new work is said as added: ${line}`)
  let at = await act(); ok(at === 'Update the plan for World Literature', `${w} after Add the keyboard is on the class’s button: ${at}`)
  await pasted('World Literature', two('Mar 11', 'Mar 16')); line = await mainSays()
  ok(line === 'Save 1 change', `${w} one moved date is one change: ${line}`)
  answer = { status: 200, json: { answer: 'T|1|Glaze quiz\nT|2|Kiln quiz\nT|3|Wheel quiz' } }
  await as(PERIOD, {}, [{ day: 8, title: 'Glaze quiz', course: 'lit', test: true }], {})
  await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('semita.account')); a.plans = { lit: { read: Date.now(), lessons: [], work: [{ on: '2027-03-09', title: 'Glaze quiz' }] } }; localStorage.setItem('semita.account', JSON.stringify(a)) }); await page.reload()
  await pasted('World Literature', two('Mar 11', 'Mar 16') + days(['Mar 18', 'Wheel quiz'])); line = await mainSays()
  ok(line === 'Save 3 changes', `${w} with a moved date among new work, the button counts changes: ${line}`)
  await press_(); line = await status('World Literature'); ok(line === 'Block D · Saved', `${w} and afterwards says Saved: ${line}`)

  // Where the keyboard goes, and what the column question says.
  await as(null); await pasted('World Literature', sheet); at = await act()
  ok(at === 'first choice', `${w} after the column question the keyboard is on the first choice: ${at}`)
  const names_ = (await page.locator('fieldset label').allInnerTexts()).join(' | ')
  ok(names_ === 'F Block · Mar 3 | D Block · Mar 2 | B Block · Mar 4', `${w} each column shows its next class: ${names_}`)
  const said_ = await page.locator('form [role=status]').innerText({ timeout: 2000 }).catch(() => '')
  ok(said_ === 'Choose your dates.', `${w} the status line says to choose: ${said_}`)
  answer = { status: 200, json: { answer: 'T|3|Haiku quiz' } }
  await tick('D Block'); await press(); await back(); at = await act()
  ok(at === 'Find work', `${w} after Back the keyboard is on Find work: ${at}`)
  await press(); await press_()
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('semita.account')).plans.lit?.block)
  ok(kept === 'D Block', `${w} the chosen column is saved under its plain name: ${kept}`)

  // A long wait is explained after five seconds, not before.
  let release; planGate = new Promise((f) => { release = f }); const long = page.getByText('A plan for the whole year can take half a minute.')
  await as(null); await openPlan('Ceramics'); await paste.fill(days(['Mar 2', 'Glaze quiz'])); await find.click()
  await page.getByRole('button', { name: 'Reading…' }).waitFor({ timeout: 3000 }).catch(() => {})
  await page.clock.runFor(3000); const early = await long.count(); await page.clock.runFor(2500)
  ok(!early && await long.isVisible(), `${w} after five seconds of waiting it says a whole year can take half a minute`)
  release(); planGate = null; await settle()

  // A date that is a guess says so: the last class of a plan has no next class to be due at.
  answer = { status: 200, json: { answer: 'H|2|Read chapter 1' } }
  await as(null); await pasted('Ceramics', days(['Mar 2', 'Glazing'], ['Mar 4', 'Read chapter 1'])); text = await found('Ceramics')
  ok(text.includes('Check the date') && !text.includes('Check this one'), `${w} a guessed date says to check the date`)

  // An answer that ran out of room: only the days before its last row count.
  const three = days(['Mar 2', 'Glaze quiz'], ['Mar 4', 'Kiln quiz'], ['Mar 9', 'Wheel work']), long_ = /The plan is long.*were (not )?read/
  for (const cut of [false, true]) {
    answer = { status: 200, json: { answer: 'T|1|Glaze quiz\nT|2|Kiln quiz', ...(cut && { cut }) } }
    await as(null); await pasted('Ceramics', three); text = await found('Ceramics'); n = await page.getByRole('region', { name: 'Found in Ceramics' }).getByRole('checkbox').count()
    ok(cut ? long_.test(text) && n === 1 : !long_.test(text) && n === 2, `${w} ${cut ? 'a cut answer keeps the days before its last row and says the rest was not read' : 'a whole answer keeps every row and says nothing of the kind'} (${n})`)
  }

  // "Check all plans": one click reads every linked plan, with Google's stand-ins, and no AI.
  {
    const page = await open(true), asked = []
    const rows = (...days) => [['Date', 'Class', 'Homework'], ...days], shelf = {
      A: rows(['Mar 2', 'Glazing', 'Sketch a bowl'], ['Mar 9', 'Kiln loading']),
      B: rows(['Feb 19', 'Satire'], ['Feb 26', 'Satire quiz']),
      D: rows(['Mar 3', 'Markets'], ['Mar 10', 'Prices']),
    }
    const id = (x) => `1Check${x}qRsTuVwXyZ0123456789`, link = (x) => `https://docs.google.com/spreadsheets/d/${id(x)}/edit`
    await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = Object.assign(window.google || {}, { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => { window.__asked = (window.__asked || 0) + 1; setTimeout(() => o.callback({ access_token: 'g-token', expires_in: 3600 })) } }) } } })` }))
    await page.route('https://apis.google.com/js/api.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.gapi = { load: (n, how) => { window.google = Object.assign(window.google || {}, { picker: { DocsView: class { setFileIds() {} setMode() {} }, DocsViewMode: { LIST: 1 }, PickerBuilder: class { setAppId() { return this } setDeveloperKey() { return this } setOAuthToken() { return this } addView() { return this } setCallback(f) { this.f = f; return this } build() { const f = this.f; return { setVisible() { window.__picks = (window.__picks || 0) + 1; setTimeout(() => f({ action: 'picked' })) } } } } } }); how.callback() } }` }))
    await page.route('https://sheets.googleapis.com/**', (r) => {
      const u = new URL(r.request().url()), key = /1Check(.)/.exec(u.pathname)[1]
      asked.push(key)
      if (!shelf[key]) return r.fulfill({ status: 403, json: { error: { code: 403 } } })
      return r.fulfill({ json: u.searchParams.get('fields') ? { sheets: [{ properties: { sheetId: 0, title: 'Plan', sheetType: 'GRID' } }] } : { valueRanges: [{ values: shelf[key] }] } })
    })
    let sent = 0
    await page.route('**/api/plan', (r) => { sent++; return r.fulfill({ json: { answer: 'H|2|Sketch a bowl' } }) })
    const old = Date.parse('2027-02-19T16:00:00Z'), plan = (x, more) => ({ read: old, link: link(x), lessons: [], work: [], ...more })
    await page.evaluate(([plans]) => {
      const a = JSON.parse(localStorage.getItem('semita.account'))
      a.courses = [{ id: 'c1', name: 'Ceramics' }, { id: 'lit', name: 'World Literature' }, { id: 'c2', name: 'Debate' }, { id: 'c3', name: 'Studio Art' }, { id: 'c4', name: 'AP Economics' }, { id: 'c5', name: 'AP Microeconomics', inside: 'c4' }]
      a.plans = plans; localStorage.setItem('semita.account', JSON.stringify(a))
    }, [{ c1: plan('A'), lit: plan('B'), c2: plan('C'), c5: plan('D') }])
    await page.reload(); await page.waitForSelector('h1:text("Daily plans")')
    const row = (name) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) }).getByRole('status').first()
    const says = async (name, want) => { const got = await row(name).innerText(); ok(got === want, `${w} check: ${name} says ${want} (${got})`) }
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('semita.account')).plans)
    const reminder = page.getByText(/last checked over 7 days ago/), check = page.getByRole('button', { name: 'Check all plans' })
    const shots = async (name) => { for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); await page.screenshot({ path: `${S}${w}-plans-${name}-${scheme}.png`, fullPage: true }) } await page.emulateMedia({ colorScheme: 'light' }) }
    ok(await reminder.innerText() === '4 plans were last checked over 7 days ago.', `${w} plans read over a week ago get a reminder`)
    await shots('reminder')
    await check.click(); await page.getByRole('button', { name: 'Check all plans' }).and(page.locator('[aria-disabled="false"]')).waitFor()
    await says('Ceramics', 'Not compared before. · Last read Feb 19')
    await says('World Literature', 'Ended Feb 26. New unit? Press Update and paste the new link. · Last checked Mar 1')
    await says('Debate', 'Semita cannot open this one yet. Press Update, then Read from Google once. · Last read Feb 19')
    await says('Studio Art', 'No link saved.')
    await says('AP Economics', 'Not compared before. · Last read Feb 19')
    const button = (what, name) => page.getByRole('button', { name: `${what} the plan for ${name}`, exact: true })
    ok(await button('Review', 'Ceramics').innerText() === 'Review' && await button('Review', 'AP Economics').count() === 1 && await button('Update', 'Debate').count() === 1, `${w} only a row with something to compare says Review`)
    ok(!(await reminder.count()), `${w} after a check the reminder is gone from Daily plans`)
    ok(await page.evaluate(() => window.__asked === 1 && !window.__picks) && !sent, `${w} one Google window for all, no file window and no AI`)
    ok(asked.filter((k) => k === 'D').length === 2, `${w} the combined class is read once`)
    let saved = await stored()
    ok(saved.c1.read === old && !saved.c1.sum && saved.c5.read === old && saved.lit.read > old && saved.lit.last === '2027-02-26', `${w} a changed plan keeps its old time, an ended one is checked off`)
    ok(!(await wide(page)), `${w} the checked list fits`)
    await shots('checked')
    // Review one: it reads the link at once, the AI runs now, and the fingerprint kept is the one the check compares.
    const keep = page.getByRole('button', { name: /^Add \d+ to Homework$|^Save plan$/ })
    const review = async (name, shot) => { await button('Review', name).click(); await keep.waitFor({ timeout: 5000 }).catch(() => {}); ok(await keep.count() === 1, `${w} Review reads the link with no second press: ${name}`); if (!(await keep.count())) { await page.getByRole('button', { name: 'Read from Google' }).click(); await keep.waitFor() } if (shot) await shots(shot); await keep.click() }
    await review('Ceramics', 'review')
    ok(await page.evaluate(() => window.__asked === 1 && !window.__picks), `${w} Review uses the check's permission`)
    saved = await stored()
    ok(sent === 1 && !!saved.c1.sum && saved.c1.last === '2027-03-09', `${w} a reviewed plan keeps its fingerprint and last class`)
    await check.click(); await page.getByRole('button', { name: 'Check all plans' }).and(page.locator('[aria-disabled="false"]')).waitFor()
    await says('Ceramics', 'No change · Last checked Mar 1')
    shelf.A = rows(['Mar 2', 'Glazing', 'Sketch two bowls'], ['Mar 9', 'Kiln loading'])
    await check.click(); await page.getByRole('button', { name: 'Check all plans' }).and(page.locator('[aria-disabled="false"]')).waitFor()
    await says('Ceramics', 'Changed. · Last read Mar 1')
    ok(sent === 1, `${w} checking never calls the AI`)
    await shots('changed')
    await review('AP Economics'); await review('Ceramics'); ok(sent === 3, `${w} each review asks the AI once (${sent})`)
    await check.click(); await page.getByRole('button', { name: 'Check all plans' }).and(page.locator('[aria-disabled="false"]')).waitFor()
    await says('Ceramics', 'No change · Last checked Mar 1'); await says('AP Economics', 'No change · Last checked Mar 1')

    // No class ahead, but a later date that was not read: the plan has not ended, and nothing is saved.
    const before = JSON.stringify(await stored())
    await page.getByRole('button', { name: 'Add the plan for Studio Art' }).click()
    await page.getByLabel(/paste it here/).fill('Date\tLesson\nFeb 22\tRivers\nFeb 24\tLakes\nFeb 26\tHills\nMar 15 visit to the pottery studio\tClay')
    await page.getByLabel('Link (optional)').fill('https://docs.example/art'); await page.getByRole('button', { name: 'Find work' }).click()
    await page.getByText('Semita could not read the dates from Mar 15 on.').waitFor()
    ok(await page.getByRole('link', { name: 'Open the plan' }).getAttribute('href') === 'https://docs.example/art' && await page.getByText('Paste that part, or check the dates in the plan.').isVisible(), `${w} it gives the link and what to do`)
    ok(JSON.stringify(await stored()) === before && sent === 3 && !(await page.getByText('This plan ends on').count()), `${w} and nothing is saved as ended, and no AI is asked`)
    await shots('unread')

    await page.goto(base + '#today')
    ok(await page.getByText('1 daily plan was last checked over 7 days ago.').waitFor({ timeout: 5000 }).then(() => true, () => false), `${w} after the reviews Today counts only the plan still not reviewed`)

    await page.goto(base + '#privacy'); await page.getByRole('heading', { level: 1 }).waitFor()
    ok((await page.locator('main').innerText()).includes('Opening Daily plans with a saved Google link, or typing one in, loads Google’s sign-in and file picker scripts.'), `${w} Privacy says when Google's scripts load`)

    // Today, on a Wednesday with a session missed on Monday: the reminder sits under the line that says it moved.
    await page.clock.setSystemTime(new Date('2027-03-03T16:00:00Z'))
    await page.evaluate(([plans]) => {
      const a = JSON.parse(localStorage.getItem('semita.account'))
      a.plans = plans; delete a.caughtUp; a.weekStart = '2027-03-01'; a.plan = [{ id: 's1', day: 0, start: 960, dur: 30, course: 'c1', title: 'Glaze notes' }]
      localStorage.setItem('semita.account', JSON.stringify(a))
    }, [{ c1: plan('A'), lit: plan('B'), c2: plan('C'), c5: plan('D') }])
    await page.goto(base + '#today'); await page.reload()
    const today = page.getByText('4 daily plans were last checked over 7 days ago.'), open_ = page.locator('main').getByRole('link', { name: 'Open Daily plans' })
    await today.waitFor({ timeout: 5000 }).catch(() => {})
    ok(await today.count() === 1 && await open_.getAttribute('href') === '#plans' && await page.getByText('1 missed session moved to a free time.').count() === 1, `${w} Today reminds in one line, under the moved session`)
    ok(!(await wide(page)) && (w > 800 || (await open_.boundingBox())?.height >= 44), `${w} Today's reminder fits and its link is big enough`)
    await shots('today')
    await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('semita.account')); a.plans = { lit: a.plans.lit }; localStorage.setItem('semita.account', JSON.stringify(a)) }); await page.reload()
    ok(await page.getByText('1 daily plan was last checked over 7 days ago.').waitFor({ timeout: 5000 }).then(() => true, () => false), `${w} and says one plan in the singular`)
  }
  ok(!errors.length, `${w} no errors ${errors.slice(0, 2)}`)
}
await browser.close()
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0)
