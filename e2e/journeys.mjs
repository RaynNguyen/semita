// Whole visits, as a student makes them. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/journeys.mjs demo | judge | fresh | returning | settings | shared
import { readFile } from 'node:fs/promises'
import { comeBack, done, engine, enter, go, local, ok, S, shot, text, until, world } from './site.mjs'

const journeys = {
  async demo() {
    const w = world('2027-06-01T09:00:00Z') // the demo has its own date and must ignore this one
    const p = await w.page(await w.device())
    await p.goto(S + '/'); await p.waitForSelector('h1')
    const body = await p.locator('body').innerText()
    ok(body.includes('Made-up student: Linh') && /Monday|Mon/.test(body) && /11/.test(body) && body.includes('Sign in with Google'), 'a visitor sees whose week it is, its date, and how to sign in')
    const headings = []
    for (const name of ['Plan', 'Homework', 'Classes', 'Practice', 'Inbox', 'Notes', 'Courses & accounts', 'Settings', 'Today']) {
      await p.getByRole('navigation').getByRole('button', { name, exact: true }).click()
      headings.push(await p.locator('h1').first().innerText())
    }
    ok(new Set(headings).size === 9, 'nine screens from the menu, each with its own heading: ' + headings.join(', '))
    await go(p, 'homework')
    const quiz = p.getByRole('checkbox', { name: /Vocab/ }).or(p.getByRole('button', { name: /Vocab/ })).first()
    await quiz.click()
    await go(p, 'plan'); ok(!(await text(p)).includes('Vocab quiz'), 'ticked homework leaves the plan')
    await p.reload(); await p.waitForSelector('h1')
    ok((await local(p, 'semita.study')).deadlines.find((d) => /Vocab/.test(d.title))?.done === true, 'and stays ticked after a reload')
    await go(p, 'classes/Statistics/5.1')
    ok(await p.locator('iframe').count() === 0 && !w.hits.some((h) => h.includes('youtube')), 'no video player before it is asked for')
    await p.getByRole('button', { name: /: play / }).first().click()
    await until(() => w.hits.filter((h) => h.includes('youtube-nocookie.com/embed')).length === 1, 'one press opens one player, on YouTube’s no-cookie address')
    w.extra = async (u) => (u.hostname === 'i.ytimg.com' ? { status: 200, type: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' } : null)
    await go(p, 'classes/Statistics/5'); await p.getByRole('button', { name: /video/i }).first().click()
    await until(() => p.locator('main img').evaluateAll((l) => l.length > 0 && l.every((i) => i.naturalWidth > 0)), 'a topic’s video list shows its pictures')
    await go(p, 'practice/review')
    await p.locator('main button[aria-pressed]', { hasText: /^A\s*-?[\d.]/ }).first().click()
    await p.getByRole('button', { name: 'Sure', exact: true }).click(); await p.getByRole('button', { name: 'Check', exact: true }).click()
    await until(async () => (await local(p, 'semita.study')).answers.length > 0, 'an answer is saved')
    const count = (await local(p, 'semita.study')).answers.length
    await p.reload(); await p.waitForSelector('h1'); ok((await local(p, 'semita.study')).answers.length === count, 'and is there after a reload')
    await go(p, 'inbox'); await p.getByRole('button', { name: /Read this email/ }).first().click()
    await until(async () => /Recorded answer/i.test(await text(p)), 'a sample email shows a recorded answer and says so')
    await go(p, 'notes'); await p.getByRole('button', { name: /sample/i }).first().click()
    const read = p.getByRole('button', { name: /^Read/ }); if (await read.count()) await read.first().click()
    await until(async () => (await p.getByLabel('Your notes as text').inputValue()).length > 40, 'the sample page is read')
    await p.getByRole('button', { name: 'Make questions' }).click()
    await until(async () => await p.locator('section[aria-label="Questions from your notes"] li').count() >= 4, 'and gives four questions')
    ok(/Recorded answer from/.test(await text(p)), 'the sample is marked as recorded')
    await p.getByLabel('Your notes as text').fill('My own notes about photosynthesis.')
    await until(async () => !/Recorded answer from/.test(await text(p)), 'a student’s own text is not')
    const out = w.hits.filter((h) => !h.startsWith('GET ' + S) && !/i\.ytimg\.com|youtube-nocookie\.com/.test(h) && !/ (data|blob):/.test(h))
    ok(!out.length && !w.hits.some((h) => h.includes('/ai')), 'nothing about the visitor was sent anywhere: ' + out.slice(0, 3))
    return w
  },

  async judge() {
    // The README's "Try it in two minutes", word for word, then what a curious person presses next.
    const w = world('2026-12-29T09:00:00Z'), p = await w.page(await w.device()), week = () => local(p, 'semita.study')
    await p.goto(S + '/'); await p.getByRole('link', { name: 'I’m busy…' }).click()
    ok(await p.getByRole('textbox', { name: 'When are you busy?' }).inputValue() === "I'm busy the next 2 days", '1. the sentence is already typed')
    await p.getByRole('button', { name: 'Squeeze my week' }).click()
    await until(async () => (await text(p)).includes('4 moved · 1 shorter · all 11 kept'), '2. four move, one is shorter, all 11 stay'); await shot(p, 'judge-squeeze')
    const { plan, blocked } = await week()
    ok(plan.filter((s) => s.day >= 0).length === 11 && plan.every((s) => !blocked.includes(s.day)), '2. and that is what is saved')
    await p.locator('.ev.moved').first().click()
    await until(async () => (await p.locator('body').innerText()).includes('Why here?'), '3. a moved session explains itself')
    await go(p, 'practice'); await p.getByRole('link', { name: 'Start 8 questions' }).or(p.getByRole('button', { name: 'Start 8 questions' })).click()
    await p.locator('main button[aria-pressed]', { hasText: /^A\s*12$/ }).first().click(); await p.getByRole('button', { name: 'Not sure' }).click(); await p.getByRole('button', { name: 'Check', exact: true }).click()
    await until(async () => (await text(p)).includes('Forgot to divide'), '4. a wrong answer names the mistake'); await shot(p, 'judge-wrong')
    await p.getByRole('navigation').getByRole('button', { name: 'Inbox' }).click(); await p.getByRole('button', { name: 'Read this email' }).first().click()
    await until(async () => await p.locator('main mark').count() > 0, '5. the email’s own sentence is highlighted')
    await go(p, 'classes')
    ok((await text(p)).match(/of \d+/g)?.reduce((n, x) => n + +x.slice(3), 0) === 224, 'Classes counts 224 topics, as the README says')

    await go(p, 'plan')
    for (const t of ['busy the whole week', "I'm busy the next 6 days", 'busy today', 'asdf', '<b>busy</b> tomorrow']) {
      const open = p.getByRole('button', { name: "I'm busy…" }); if (await open.count()) await open.click()
      const box = p.getByRole('textbox', { name: 'When are you busy?' }); await box.fill(t); await box.press('Enter'); await p.waitForTimeout(400)
      const close = p.getByRole('button', { name: 'Close' }); if (await close.count()) await close.last().click()
    }
    ok((await week()).plan.length === 11 && (await text(p)).length > 50, 'no sentence loses a session')
    await go(p, 'connections')
    for (let i = 0; i < 2; i++) { const b = p.getByRole('button', { name: /sample files/i }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(400) } const add = p.getByRole('button', { name: /^Add \d+ due/ }); if (await add.count() && await add.first().isEnabled()) await add.first().click() }
    const list = (await week()).deadlines.map((d) => d.title + d.day + d.course)
    ok(new Set(list).size === list.length, 'the sample files twice add nothing twice')
    await go(p, 'settings'); await p.getByRole('button', { name: 'Delete everything' }).click(); await p.getByRole('button', { name: 'Delete', exact: true }).click()
    await p.reload(); await p.waitForSelector('h1'); await go(p, 'today'); ok(/Made-up student: Linh/.test(await p.locator('body').innerText()) && !(await week())?.blocked?.length, 'Delete everything starts the demo again')
    return w
  },

  async fresh() {
    // A new student puts in four things, and every screen that shows one must agree on it.
    const w = world('2027-03-01T15:00:00Z'), p = await w.page(await w.device())
    await enter(p, ['Spanish 1', 'AP Chemistry'])
    await p.getByRole('link', { name: 'Plan a unit' }).or(p.getByRole('link', { name: 'Add homework' })).first().waitFor(); ok(true, 'an empty Today says what to do first')
    await go(p, 'homework')
    const add = async (title, date) => { if (!await p.getByRole('form', { name: 'Add homework' }).count()) await p.getByRole('button', { name: 'Add homework' }).click(); const f = p.getByRole('form', { name: 'Add homework' }); await f.getByLabel('Title').fill(title); await f.getByLabel('Due').fill(date); await f.getByRole('button', { name: 'Add' }).click() }
    await add('Verb table', '2027-03-01'); await add('Spanish essay', '2027-03-05')
    await p.getByRole('listitem').filter({ hasText: 'Spanish essay' }).getByRole('button', { name: /^Plan/ }).click()
    await until(async () => (await local(p)).plan.length === 1, 'homework gets time in the plan')
    await go(p, 'classes/Chemistry'); await p.getByRole('button', { name: 'Add a test' }).click(); await p.getByLabel('Date', { exact: true }).fill('2027-03-12'); await p.getByRole('button', { name: 'Add test' }).click()
    await go(p, 'plan'); await p.getByRole('button', { name: "I'm busy…" }).click(); await p.getByRole('textbox', { name: 'When are you busy?' }).fill('busy tomorrow 4 to 6'); await p.getByRole('button', { name: 'Squeeze my week' }).click()
    await until(async () => (await local(p)).events?.length === 1, 'a busy afternoon is understood')
    const essay = (await local(p)).plan[0], hour = (m) => `${Math.floor(m / 60) % 12 || 12}`
    for (const when of ['at once', 'after a reload', 'on another device']) {
      let q = p
      if (when === 'after a reload') await p.reload()
      if (when === 'on another device') { await p.clock.fastForward(3000); await until(() => w.data()?.events?.length === 1); q = await w.page(await w.device(), 'second device'); await enter(q); await until(async () => (await local(q)).events?.length === 1) }
      const seen = {}
      for (const h of ['today', 'plan', 'homework', 'classes', 'classes/Chemistry']) { await go(q, h); seen[h] = await text(q) }
      ok(seen.today.includes('Verb table') && /Today[^]*Verb table/.test(seen.homework), `${when}: work due today is on Today and on Homework`)
      ok(/Test[^]*11\s*days|11\s*days[^]*Test|in 11 days/i.test(seen.today) && /Mar(ch)? 12/.test(seen['classes/Chemistry']), `${when}: the test is in 11 days on Today and March 12 in Classes`)
      ok(seen.plan.includes('Spanish essay') && seen.plan.includes(hour(essay.start)) && (essay.day > 0 || seen.today.includes('Spanish essay')), `${when}: the planned homework is in the plan`)
      ok(seen.plan.includes('Busy') && !(await local(q)).plan.some((s) => s.day === 1 && s.start < 18 * 60 && s.start + s.dur > 16 * 60), `${when}: and nothing is planned over the busy time`)
    }
    return w
  },

  async returning() {
    const w = world('2027-03-01T16:00:00Z'), one = await w.device(), two = await w.device()
    let p = await w.page(one)
    await enter(p, ['AP Chemistry'])
    await go(p, 'classes/Chemistry/1'); await p.getByRole('button', { name: 'Plan this unit' }).click()
    await until(() => w.data()?.plan.length > 2, 'a unit is planned and saved online')
    const other = await w.page(two, 'second device'); await enter(other); await until(async () => (await local(other)).plan.length === w.data().plan.length)
    await p.close(); await other.close()

    await w.travel('2027-03-04T20:00:00Z'); p = await w.page(one); w.refreshed = 0
    await p.goto(S + '/'); await p.waitForSelector('h1')
    const missed = () => w.data().plan.filter((s) => s.day >= 0 && s.day * 1440 + s.start + s.dur < 3 * 1440 + 20 * 60)
    const before = missed().length, titles = missed().map((s) => s.title)
    await until(async () => before > 0 && (await text(p)).includes('Missed this week'), `on Thursday it says what was missed (${before})`)
    ok(w.refreshed > 0 && !(await text(p)).includes('Sign in with Google'), 'an old login is renewed without asking')
    await shot(p, 'returning-missed')
    await p.getByRole('button', { name: /Find new times/ }).click()
    await until(async () => missed().length === 0 && !(await text(p)).includes('Missed this week'), 'one press gives each a new time, saved online')
    ok(titles.every((t) => w.data().plan.some((s) => s.title === t)), 'and none of them is lost')
    await p.reload(); await p.waitForSelector('h1'); ok(!(await text(p)).includes('Missed this week'), 'it is still so after a reload')
    await p.close()

    await w.travel('2027-03-08T16:00:00Z')
    p = await w.page(one); await p.goto(S + '/'); await p.waitForSelector('h1')
    const late = await w.page(two, 'second device'); await late.goto(S + '/'); await late.waitForSelector('h1')
    for (const [q, name] of [[p, 'the first'], [late, 'the second']]) await until(async () => (await local(q)).weekStart === '2027-03-08', `next Monday, ${name} device shows the new week`)
    await p.clock.fastForward(5000); await late.clock.fastForward(5000)
    ok(!(await p.locator('body').innerText()).includes('Which week') && !(await late.locator('body').innerText()).includes('Which week'), 'two devices moving on is not a conflict')
    ok(new Set(w.data().plan.map((s) => s.id)).size === w.data().plan.length, 'no session is there twice')
    await late.close()

    // Away for a while. A page with nothing half-typed starts again with today's date.
    const mark = () => p.evaluate(() => { window.here = 1 }), kept = () => p.evaluate(() => window.here === 1)
    const away = async (minutes) => { await w.travel(w.now + minutes * 60_000, p); await comeBack(p); await new Promise((r) => setTimeout(r, 700)); await p.waitForSelector('h1') }
    await go(p, 'homework'); await p.reload(); await p.waitForSelector('h1'); await mark()
    await away(14); ok(await kept(), 'after 14 minutes away nothing happens')
    await away(3); ok(!(await kept()), 'after 17 it starts again')
    await go(p, 'classes'); await p.reload(); await p.waitForSelector('h1'); await mark(); await away(17); ok(await kept(), 'Classes never does')
    await go(p, 'homework'); await p.reload(); await p.getByRole('button', { name: /Add homework/ }).first().click()
    const title = p.locator('main form input[type=text], main form input:not([type])').first(); await title.fill('Read chapter 4')
    await away(17); ok(await title.inputValue().catch(() => '') === 'Read chapter 4', 'a half-typed homework is still there')
    await go(p, 'plan'); await p.reload(); await p.getByRole('button', { name: "I'm busy…" }).click()
    const busy = p.getByRole('textbox', { name: 'When are you busy?' }); await busy.fill('busy fri')
    await away(17); ok(await busy.inputValue().catch(() => '') === 'busy fri', 'and a half-typed busy time')
    return w
  },

  async settings() {
    const w = world('2027-03-01T16:00:00Z')
    let p = await w.page(await w.device())
    const pick = (name, body) => p.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
    const file = async (act) => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); return [d.suggestedFilename(), await readFile(await d.path(), 'utf8')] }
    await enter(p, ['AP Chemistry', 'Ceramics'])
    await until(() => w.data()?.ready)
    for (const [key, where] of [['semita.account', 'an account'], ['semita.study', 'the demo']]) {
      const saved = () => p.evaluate((k) => localStorage.getItem(k), key)
      if (key === 'semita.study') {
        p = await w.page(await w.device(), 'demo')
        await go(p, 'homework'); await p.getByRole('checkbox', { name: /Vocab/ }).or(p.getByRole('button', { name: /Vocab/ })).first().click()
      }
      await go(p, 'settings')
      const [name, backup] = await file(() => p.getByRole('button', { name: 'Export my data' }).click())
      ok(name === 'semita-data.json' && backup === await saved(), `${where}: the file is the saved week`)
      const changed = JSON.stringify({ ...JSON.parse(backup), deadlines: [{ day: 3, title: 'From the backup', course: 'chem' }] })
      await p.evaluate(() => { window.old = 1 })
      const [, copy] = await file(() => pick('backup.json', changed))
      ok(copy === backup, `${where}: what was here is downloaded before it is replaced`)
      await until(async () => (await saved()) === changed, `${where}: the backup is in place`)
      await p.waitForFunction(() => !window.old && document.querySelector('h1')) // the page starts again by itself
      await go(p, 'homework'); await until(async () => (await text(p)).includes('From the backup'), `${where}: and on the screen`)
      if (key === 'semita.account') await until(() => w.data().deadlines[0]?.title === 'From the backup', 'and online')
      await go(p, 'settings')
      for (const [wrong, body] of [['photo.json', '\u0089PNG'], ['newer.json', '{"version":9}'], ['cut.json', backup.slice(0, -40)], ['cut.json', backup.slice(0, -40)]]) {
        const was = await saved()
        await pick(wrong, body)
        await until(async () => (await text(p)).includes(`${wrong} was not imported.`), `${where}: ${wrong} is refused by name`)
        ok(await saved() === was, `${where}: and changes nothing`)
      }
    }
    return w
  },

  async shared() {
    const w = world('2027-03-01T16:00:00Z'), ctx = await w.device(), p = await w.page(ctx, 'ann')
    const keys = (q) => q.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'semita.study' && k !== 'semita.theme'))
    const add = async (q, title) => { await go(q, 'homework'); await q.getByRole('button', { name: /Add homework/ }).first().click(); await q.locator('main form input[type=text], main form input:not([type])').first().fill(title); await q.keyboard.press('Enter'); await until(async () => (await local(q)).deadlines.some((d) => d.title === title)) }
    const out = (q) => q.getByRole('button', { name: 'Sign out', exact: true }).click()
    await enter(p, ['AP Chemistry']); await until(() => w.data()?.ready)
    await add(p, 'Ann essay'); await p.clock.fastForward(2000); await until(() => w.data().deadlines.length === 1, 'ann’s homework is online')

    w.down = true
    await add(p, 'Not sent yet'); await go(p, 'settings'); await out(p)
    const dialog = p.getByRole('dialog', { name: 'Your changes are not saved' })
    await dialog.waitFor().catch(async (e) => { await shot(p, 'shared-stuck'); throw e }); await p.getByRole('button', { name: 'Stay signed in' }).click()
    ok((await local(p)).deadlines.length === 2, 'with no internet, signing out asks first, and staying keeps the week')
    await out(p); await dialog.waitFor(); await p.getByRole('button', { name: 'Sign out anyway' }).click()
    await until(async () => (await keys(p)).length === 0, 'signing out anyway leaves nothing on the computer')
    await p.waitForSelector('h1'); await p.goBack().catch(() => {}); await p.waitForSelector('h1')
    ok(!/Ann essay|Not sent yet/.test(await p.locator('body').innerText()), 'the Back button does not bring the week back')

    w.down = false
    await enter(p); await until(async () => (await local(p))?.deadlines.length === 1)
    const second = await w.page(ctx, 'second tab'); await go(second, 'homework'); await go(p, 'settings'); await out(p)
    await until(async () => (await second.locator('body').innerText()).includes('Made-up student: Linh'), 'the other tab goes back to the demo by itself')
    await second.close()

    // Another device saved something, and its copy arrives while this one is signing out.
    await enter(p); await until(async () => (await local(p))?.deadlines.length === 1); await go(p, 'settings')
    w.write('ann', (d) => ({ ...d, deadlines: [...d.deadlines, { day: 2, title: 'From the phone', course: 'chem' }] }))
    let release = () => {}; w.holdRead = new Promise((r) => { release = r }); w.held = 0
    await comeBack(p); await until(() => w.held > 0, 'a read is on its way')
    let load = () => {}; const slow = new Promise((r) => { load = r })
    w.extra = async (u) => { if (u.origin === S && u.pathname === '/') await slow; return null }
    await out(p); await new Promise((r) => setTimeout(r, 2500)) // the old page keeps running until the new one answers
    w.holdRead = null; release(); await new Promise((r) => setTimeout(r, 600)); w.extra = null; load()
    await p.waitForSelector('h1'); await until(async () => (await p.locator('body').innerText()).includes('Made-up student: Linh'))
    ok((await keys(p)).length === 0, 'a week that arrives late is not written back: ' + await keys(p))

    w.who = 'bob'
    const ann = JSON.stringify(w.row('ann'))
    await enter(p, ['Spanish']); await until(() => w.data('bob')?.ready)
    let all = ''
    for (const h of ['today', 'homework', 'classes', 'connections', 'settings']) { await go(p, h); all += await p.locator('body').innerText() }
    ok(!/Ann essay|From the phone|ann@/.test(all) && w.data('bob').courses.map((c) => c.name).join() === 'Spanish', 'the next student sees nothing of ann’s: ' + (/Ann essay|From the phone|ann@/.exec(all) ?? ''))
    ok(JSON.stringify(w.row('ann')) === ann, 'and ann’s saved week is untouched')
    return w
  },
}
const run = journeys[process.argv[2]]
if (!run) { console.log('Choose one of: ' + Object.keys(journeys).join(', ')); process.exit(2) }
console.log(`-- ${process.argv[2]} in ${engine}`)
try { const w = await run(); ok(!w.errors.length, 'no errors, and nothing the security rules blocked: ' + [...new Set(w.errors)].join(' | ')) } catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
