// The whole week on a phone, by touch, 390 by 844. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/phone.mjs
import { done, engine, local, ok, S, shot, text, until, world } from './site.mjs'

console.log(`-- phone in ${engine}`)
const w = world('2027-03-01T16:00:00Z')
try {
  const ctx = await w.device({ viewport: { width: 390, height: 844 }, hasTouch: true, ...(engine === 'chromium' && { isMobile: true }) })
  const p = await w.page(ctx)
  const wide = () => p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('main')?.scrollWidth ?? 0))
  const fits = async (where) => ok(await wide() <= 390, `${where}: nothing is wider than the phone (${await wide()})`)
  const inside = async (l, what) => { const r = await l.boundingBox(); ok(!!r && r.x >= 0 && r.x + r.width <= 390.5 && r.y >= -0.5 && r.y + r.height <= 844.5, `${what} is inside the screen ${r ? `(${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)})` : '(missing)'}`) }
  const big = async (l, what) => { const r = await l.boundingBox(); ok(!!r && r.width >= 44 && r.height >= 44, `${what} is at least 44 px (${r ? `${Math.round(r.width)}x${Math.round(r.height)}` : 'missing'})`) }
  const press = (name, o) => p.getByRole('button', { name, ...o }).tap()

  await p.goto(S + '/'); await p.waitForSelector('h1')
  await p.getByRole('banner').getByRole('button', { name: 'Sign in' }).tap()
  const box = p.getByRole('textbox', { name: 'Course name' })
  await box.waitFor()
  for (const c of ['AP Chemistry', 'Ceramics']) { await box.fill(c); await p.keyboard.press('Enter') }
  for (let step = 1; step <= 3; step++) {
    const next = p.getByRole('button', { name: /^(Continue|Skip for now)$/ })
    await next.scrollIntoViewIfNeeded(); await inside(next, `setup step ${step}: the button`); await fits(`setup step ${step}`)
    await next.tap()
  }
  await until(async () => (await local(p))?.ready, 'setup is finished by touch')

  const tabs = p.getByRole('navigation')
  ok((await tabs.locator(':scope > button').allInnerTexts()).map((t) => t.trim()).join() === 'Today,Plan,Homework,Classes,More', 'the bottom bar')
  const more = p.locator('#more')
  await press('More')
  const names = (await more.locator(':scope > button').allInnerTexts()).map((t) => t.trim())
  ok(names.join() === 'Daily plans,Practice,Courses & accounts,Settings', 'More lists the rest, without Inbox or Notes: ' + names)
  await more.getByRole('button', { name: 'Practice' }).tap()
  await until(async () => !(await more.isVisible()) && (await p.locator('h1').innerText()).includes('Practice'), 'choosing one opens it and closes the list')

  await tabs.getByRole('button', { name: 'Plan' }).tap(); await p.getByRole('button', { name: "I'm busy…" }).waitFor()
  ok(await p.locator('[data-day]').count() === 1, 'the plan draws one day')
  await p.getByRole('group', { name: 'Day' }).getByRole('button', { name: /^Wed/ }).tap()
  const column = p.locator('[data-day="2"]')
  await column.waitFor()
  const first = await p.locator('main span.w-11').first().innerText()
  const h0 = parseInt(first) % 12 + (first.includes('PM') ? 12 : 0)
  const aim = async () => { const r = await column.boundingBox(); return { x: r.x + r.width / 2, y: r.y + (17.5 - h0) * 96 + 4 } }
  // Bring 5:30 into view, then tap that very point.
  await p.evaluate((y) => document.querySelector('main').scrollBy(0, y - 400), (await aim()).y)
  const at = await aim(); await p.touchscreen.tap(at.x, at.y)
  const draft = p.getByRole('dialog', { name: 'New session' })
  await draft.waitFor()
  ok((await draft.locator('xpath=..').innerText()).includes('5:30 – 6:00'), `a tap at 5:30 drafts 5:30 (hours start at ${first})`)
  await draft.getByLabel('Session name').fill('Glaze test'); await draft.getByRole('button', { name: 'Save' }).tap()
  await until(async () => (await local(p)).plan.some((s) => s.title === 'Glaze test' && s.day === 2 && s.start === 1050), 'and saves it there')
  const session = p.getByRole('button', { name: /^Glaze test,/ })
  await session.tap()
  const open = p.getByRole('dialog', { name: 'Glaze test' })
  await open.waitFor(); await open.scrollIntoViewIfNeeded(); await inside(open, 'a session’s box'); await fits('plan')
  await shot(p, 'phone-plan')
  await open.getByRole('button', { name: 'Close' }).tap()

  if (engine === 'chromium') {
    // A finger dragged up the hours scrolls the page and moves nothing.
    await p.evaluate(() => { document.querySelector('main').scrollTop = 0 })
    const top = () => p.evaluate(() => document.querySelector('main').scrollTop), was = JSON.stringify((await local(p)).plan)
    await session.scrollIntoViewIfNeeded(); const from = await top(), r = await session.boundingBox()
    const cdp = await ctx.newCDPSession(p), x = r.x + r.width / 2
    let y = r.y + r.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 0; i < 10; i++) { y -= 20; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await new Promise((z) => setTimeout(z, 16)) }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await new Promise((z) => setTimeout(z, 500))
    ok(await top() > from && JSON.stringify((await local(p)).plan) === was && !(await p.getByRole('dialog').count()), `dragging a finger up scrolls (${from} to ${await top()}) and moves nothing`)
  }

  await tabs.getByRole('button', { name: 'Homework' }).tap()
  await press('Add homework')
  await p.getByLabel('Title').fill('Read chapter 4 and answer every question at the end of it')
  await press('Add', { exact: true })
  const tick = p.getByRole('checkbox', { name: /^Read chapter 4.* done$/ })
  await big(tick.locator('..'), 'the tick'); await big(p.getByRole('button', { name: /^Remove Read/ }), 'Remove')
  await tick.tap()
  const undo = p.getByRole('button', { name: 'Undo' })
  await undo.waitFor()
  const u = await undo.boundingBox()
  ok(u.height >= 44, `Undo is at least 44 px tall (${Math.round(u.height)})`); await inside(undo, 'Undo')
  await undo.tap()
  await until(async () => (await local(p)).deadlines.some((d) => !d.done), 'ticked and taken back')
  await fits('homework'); await shot(p, 'phone-homework')

  // Another device saved something else while this one was not looking.
  await until(() => w.data()?.deadlines.length === 1, 'the phone’s week is saved online')
  w.write('ann', (d) => ({ ...d, deadlines: [...d.deadlines, { day: 2, title: 'From the computer', course: d.deadlines[0].course }] }))
  await p.getByRole('button', { name: /^Plan time for Read/ }).tap()
  await p.clock.fastForward(3000)
  const dialog = p.getByRole('dialog').filter({ hasText: 'Which week' })
  await dialog.waitFor()
  await inside(dialog.getByRole('button', { name: /this device/ }), '“this device’s”')
  await inside(dialog.getByRole('button', { name: /other/i }), '“the other one”')
  await shot(p, 'phone-two-weeks')
  await dialog.getByRole('button', { name: /other/i }).tap()
  await until(async () => (await local(p)).deadlines.some((d) => d.title === 'From the computer'), 'and a tap answers it')

  for (const [name, list] of [['Today'], ['Classes'], ['Daily plans', true], ['Courses & accounts', true], ['Settings', true]]) {
    if (list) await press('More')
    await (list ? more : tabs).getByRole('button', { name, exact: true }).tap()
    await p.waitForSelector('main h1'); await fits(name)
  }
  ok(!(await text(p)).includes('undefined') && !w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
