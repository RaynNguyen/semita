// A busy week on a computer, in the demo: homework, then the planner by mouse and keyboard. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/week.mjs
import { done, engine, enter, go, local, ok, S, shot, text, until, world } from './site.mjs'

console.log(`-- week in ${engine}`)
const w = world('2027-03-01T16:00:00Z')
try {
  const p = await w.page(await w.device({ viewport: { width: 1440, height: 900 } }))
  await p.goto(S + '/#homework'); await p.waitForSelector('h1')
  const week = async () => (await local(p, 'semita.study'))
  const list = (name) => p.getByRole('list', { name, exact: true })
  const count = async (name) => (await list(name).count()) ? list(name).getByRole('listitem').count() : 0
  const focused = (l) => l.evaluate((e) => e === document.activeElement)
  const ids = async () => (await week())?.plan.map((s) => s.id) ?? null

  // Homework: tick, undo, the keyboard, remove, add, plan time.
  ok(await count('Overdue') === 1, 'late work is under Overdue')
  const box = p.getByRole('checkbox', { name: 'Unit 5 HW done' })
  await box.click()
  ok(await count('Overdue') === 0 && !(await ids()).includes('hw'), 'ticked: it leaves Overdue and its session leaves the plan')
  await until(() => focused(p.getByRole('button', { name: 'Undo' })), 'the keyboard is on Undo')
  await p.keyboard.press('Enter')
  ok(await count('Overdue') === 1 && (await ids()).includes('hw'), 'Undo brings both back')
  await until(() => focused(box), 'and the keyboard returns to the row')
  await p.keyboard.press('Space'); ok(await count('Overdue') === 0, 'Space ticks'); await p.keyboard.press('Enter'); ok(await count('Overdue') === 1, 'Enter undoes')
  await p.getByRole('button', { name: 'Remove Vocab quiz' }).click()
  ok(await p.getByRole('checkbox', { name: 'Vocab quiz done' }).count() === 0, 'removed')
  await p.getByRole('button', { name: 'Undo' }).click()
  ok(await p.getByRole('checkbox', { name: 'Vocab quiz done' }).count() === 1, 'and back with Undo')
  const opener = p.getByRole('button', { name: 'Add homework' }), form = p.getByRole('form', { name: 'Add homework' })
  const closes = async (how, what) => {
    await opener.click(); await how()
    await until(async () => !(await form.count()) && await focused(opener), what)
  }
  await closes(() => form.getByRole('button', { name: 'Cancel' }).click({ timeout: 2000 }).catch(() => {}), 'Cancel closes the form, and the keyboard is on "Add homework"')
  for (const name of ['Title', 'Course', 'Due']) {
    if (await form.count()) await opener.click() // a failed step must not leave it open for the next
    await closes(async () => { await form.getByLabel(name).focus(); await p.keyboard.press('Escape') }, `Escape in ${name} does the same`)
  }
  if (await form.count()) await opener.click()
  await p.getByRole('button', { name: 'Add homework' }).click()
  await p.getByLabel('Title').fill('Read chapter 7 and write the questions at the end of every section')
  await p.keyboard.press('Enter')
  await p.getByRole('button', { name: /^Plan time for Read chapter/ }).click()
  await until(async () => /Planned|No free time/.test(await list('Tomorrow').innerText()), 'added for tomorrow, and it can be given time')
  await p.getByRole('checkbox', { name: 'Lab 3 report due done' }).click()
  await p.getByRole('button', { name: 'Remove Vocab quiz' }).click()
  await p.reload(); await p.waitForSelector('h1'); await p.getByText(/^Done/).click()
  ok(await count('Done') === 1 && await p.getByRole('checkbox', { name: 'Vocab quiz done' }).count() === 0, 'done and removed stay so after a reload')

  // The planner. A day column runs from 14:00 to 22:00.
  await go(p, 'plan')
  const at = async (day, minute) => { const r = await p.locator(`[data-day="${day}"]`).boundingBox(); return [r.x + r.width / 2, r.y + r.height * (minute - 840) / 480] }
  const drag = async (from, to) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up() }
  const start = async () => (await week()).plan
  const before = JSON.stringify(await start())
  await drag(await at(1, 17 * 60 + 32), await at(1, 18 * 60 + 20))
  ok((await p.getByRole('dialog', { name: 'New session' }).innerText()).length > 0 && (await text(p)).includes('5:30 – 6:30'), 'a drag draws 5:30 to 6:30')
  await p.getByLabel('Session name').fill('Group work'); await p.getByRole('button', { name: 'Save' }).click()
  const mine = async () => (await start()).find((s) => s.title === 'Group work')
  await until(async () => (await mine())?.day === 1 && (await mine()).start === 1050 && (await mine()).dur === 60, 'and saves it')
  const block = p.getByRole('button', { name: /^Group work,/ })
  const middle = async () => { const r = await block.boundingBox(); return [r.x + r.width / 2, r.y + 10] }
  const over = async (day) => { const [x, y] = await middle(); const [x2] = await at(day, 1050); return [x2 - x + x, y] }
  await p.waitForTimeout(500)
  await drag(await middle(), await over(2))
  await until(async () => (await text(p)).includes('Overlaps Catch-up: Unit 5 HW.'), 'moving it onto other work is refused, by name')
  ok((await mine()).day === 1, 'and it stays on Tuesday')
  await p.waitForTimeout(500)
  await drag(await middle(), await over(4))
  await until(async () => (await mine()).day === 4 && (await mine()).start === 1050, 'it moves to Friday')
  await p.waitForTimeout(700)
  const edge = async () => { const r = await block.locator('xpath=..').locator('[data-resize]').boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2] }
  const half = (await p.locator('[data-day="4"]').boundingBox()).height / 16
  const from = await edge(); await drag(from, [from[0], from[1] + half])
  await until(async () => (await mine()).dur === 90, 'its lower edge makes it end at 7:00')
  await p.waitForTimeout(700)
  const grip = await middle(); await p.mouse.move(...grip); await p.mouse.down(); await p.mouse.move(grip[0], grip[1] + 2 * half, { steps: 8 }); await p.keyboard.press('Escape'); await p.mouse.up()
  await p.waitForTimeout(300)
  ok((await mine()).start === 1050 && (await mine()).day === 4, 'Escape during a drag puts it back')
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Undo', exact: true }).click()
  await until(async () => JSON.stringify(await start()) === before, 'three presses of Undo give back the week as it was')

  const busy = async () => ({ plan: (await week()).plan, events: (await week()).events ?? [] })
  const then = await busy()
  await p.getByRole('button', { name: "I'm busy…" }).click()
  await p.getByRole('textbox', { name: 'When are you busy?' }).fill('busy tomorrow 4 to 6')
  await p.getByRole('button', { name: 'Squeeze my week' }).click()
  await until(async () => (await busy()).events.length === then.events.length + 1, 'a busy afternoon is kept')
  const hit = (s) => s.day === 1 && s.start < 1080 && s.start + s.dur > 960
  const now = await busy()
  ok(!now.plan.some(hit) && then.plan.some(hit), 'nothing is left in it')
  ok(then.plan.filter((s) => !hit(s)).every((s) => { const n = now.plan.find((x) => x.id === s.id); return n && n.day === s.day && n.start === s.start }), 'the rest has not moved')
  await shot(p, 'week-squeezed')
  await p.getByRole('button', { name: 'Undo squeeze' }).click()
  await until(async () => JSON.stringify(await busy()) === JSON.stringify(then), 'Undo squeeze restores the plan and the busy time')

  // Tonight's session, in a browser of its own: homework above took Lab 3 away.
  const r = await w.page(await w.device({ viewport: { width: 1440, height: 900 } }), 'tonight')
  await r.goto(S + '/#plan'); await r.waitForSelector('h1')
  const lab = () => r.getByRole('button', { name: /^Catch-up: Lab 3,/ })
  const labNow = async () => (await local(r, 'semita.study'))?.plan.find((s) => s.id === 'lab') ?? { day: 0, start: 1140 }
  await lab().click(); await r.getByRole('button', { name: 'Done', exact: true }).click()
  await until(async () => /done/.test(await lab().getAttribute('aria-label')), 'tonight’s session is marked done')
  if (!(await r.getByRole('button', { name: 'Not done', exact: true }).count())) await lab().click()
  await r.getByRole('button', { name: 'Not done', exact: true }).click()
  await until(async () => !/done/.test(await lab().getAttribute('aria-label')), 'and not done again')
  const was = await labNow()
  if (!(await r.getByRole('button', { name: 'I missed this' }).count())) await lab().click()
  await r.getByRole('button', { name: 'I missed this' }).click()
  await until(async () => { const s = await labNow(); return s.day * 1440 + s.start > was.day * 1440 + was.start }, '"I missed this" gives it a later time')

  // The "No free time left" message must stay with its own row when a row above it goes.
  const q = await w.page(await w.device(), 'full week')
  await q.goto(S + '/#homework'); await q.waitForSelector('h1')
  const addOn = async (title, day) => {
    if (!await q.getByRole('form', { name: 'Add homework' }).count()) await q.getByRole('button', { name: 'Add homework' }).click()
    const f = q.getByRole('form', { name: 'Add homework' })
    await f.getByLabel('Title').fill(title); await f.getByLabel('Due').fill(day); await f.getByRole('button', { name: 'Add' }).click()
  }
  await addOn('Map sketch', '2027-01-13'); await addOn('Poster draft', '2027-01-14')
  await go(q, 'plan'); await q.getByRole('button', { name: "I'm busy…" }).click(); await q.getByRole('button', { name: 'Pick dates' }).click() // Monday and Tuesday are already marked
  await q.getByRole('button', { name: 'Squeeze my week' }).click()
  await go(q, 'homework')
  const row = (title) => q.getByRole('listitem').filter({ hasText: title })
  await row('Map sketch').getByRole('button', { name: /^Plan time/ }).click()
  await until(async () => (await row('Map sketch').innerText()).includes('No free time left'), 'a full week says so on that row')
  await q.getByRole('button', { name: 'Remove Vocab quiz' }).click()
  ok(await row('Poster draft').getByRole('button', { name: /^Plan time/ }).count() === 1 && !(await row('Poster draft').innerText()).includes('No free time'), 'removing a row above does not move the message to another one')
  // An impatient double click on "Add": the form closes and the rows move up under the second click.
  const t = await w.page(await w.device({ viewport: { width: 1440, height: 900 } }), 'double click')
  await t.goto(S + '/#homework'); await t.waitForSelector('h1')
  const have = async () => (await local(t, 'semita.study'))?.deadlines.map((d) => d.title) ?? []
  await t.getByRole('button', { name: 'Add homework' }).click(); await t.getByLabel('Title').fill('Twice pressed')
  await t.getByRole('form', { name: 'Add homework' }).getByRole('button', { name: 'Add' }).dblclick()
  await t.waitForTimeout(400)
  const kept = await have(), removed = await t.getByText(/^Removed /).count()
  ok(!removed && kept.length === 4, 'a double click on "Add" removes nothing' + (removed ? `: ${await t.getByText(/^Removed /).innerText()}` : ''))
  // A signed-in student: lock, "My week", re-planning and busy hours, each with its Undo, and Escape.
  const a = world('2027-03-01T16:00:00Z')
  const m = await a.page(await a.device({ viewport: { width: 1440, height: 900 } }), 'account')
  await enter(m, ['AP Chemistry', 'Pre-Calculus'])
  await go(m, 'homework')
  for (const [title, day] of [['Map sketch', '2027-03-03'], ['Poster draft', '2027-03-04'], ['Garden notes', '2027-03-05']]) {
    await m.getByRole('button', { name: 'Add homework' }).click()
    await m.getByLabel('Title').fill(title); await m.getByLabel('Due').fill(day); await m.keyboard.press('Enter')
    if (title !== 'Garden notes') await m.getByRole('button', { name: `Plan time for ${title}` }).click() // the third waits for "My week"
  }
  await go(m, 'plan')
  const saved = () => local(m)
  const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v
  // No busy times and no list of them are the same week.
  const exact = async () => JSON.stringify(sorted({ ...(await saved()), events: (await saved()).events ?? [] }))
  const session = async (title) => (await saved()).plan.find((s) => s.title === title)
  await until(async () => (await session('Map sketch'))?.day >= 0 && (await session('Poster draft'))?.day >= 0, 'an account has two planned sessions')
  const map = m.getByRole('button', { name: /^Map sketch,/ }), details = m.getByRole('dialog', { name: 'Map sketch' })
  const lock = details.getByRole('button', { name: 'Lock this time' })
  const undoBy = (name) => m.getByRole('button', { name, exact: true }).click()
  const open = await exact()
  await map.click(); await lock.click()
  await until(async () => (await session('Map sketch')).locked === true && await lock.getAttribute('aria-pressed') === 'true', 'locked in its details')
  await lock.click()
  await until(async () => !('locked' in (await session('Map sketch'))) && await exact() === open, 'and unlocked: the week is exactly as before')
  await lock.click(); await until(async () => (await session('Map sketch')).locked === true)
  await lock.focus(); await m.keyboard.press('Escape')
  await until(async () => !(await details.count()) && await map.evaluate((e) => e === document.activeElement), 'Escape closes the details, and the keyboard is on the block')
  await undoBy('Undo')
  await until(async () => !(await session('Map sketch')).locked, 'Undo takes the last lock back')

  const mineBtn = m.getByRole('button', { name: 'My week', exact: true }), panel = m.getByRole('dialog', { name: 'My week' })
  await mineBtn.click(); await m.keyboard.press('Escape')
  await until(async () => !(await panel.count()) && await mineBtn.evaluate((e) => e === document.activeElement), 'Escape closes "My week", and the keyboard is on its button')
  const plain = await exact(), had0 = (await saved()).plan.length
  await mineBtn.click(); await panel.getByRole('checkbox', { name: /^Garden notes/ }).check(); await panel.getByRole('button', { name: 'Add to week' }).click()
  await until(async () => (await session('Garden notes'))?.day >= 0 && (await saved()).plan.length === had0 + 1, '"Add to week" plans the picked homework')
  await undoBy('Undo')
  await until(async () => await exact() === plain, 'Undo gives back the exact week')

  // Later study hours, so re-planning has something to move.
  await mineBtn.click(); await panel.getByLabel('School days from').selectOption('1140')
  await until(async () => (await saved()).opensAt?.[0] === 1140, 'study hours are saved')
  const late = await exact()
  await panel.getByRole('button', { name: 'Re-plan my week' }).click()
  await panel.getByRole('button', { name: 'Apply' }).waitFor()
  ok(await exact() === late, 'the preview changes nothing')
  await panel.getByRole('button', { name: 'Apply' }).click()
  await until(async () => (await saved()).plan.every((s) => s.day < 0 || s.start >= 1140), '"Apply" moves the sessions into the study hours')
  await undoBy('Undo re-plan')
  await until(async () => await exact() === late, '"Undo re-plan" gives back the exact week')

  const still = await exact(), had = ((await saved()).events ?? []).length
  await m.getByRole('button', { name: "I'm busy…" }).click(); await m.getByRole('button', { name: 'Pick dates' }).click()
  await m.getByRole('button', { name: 'From … to …' }).click()
  await m.getByLabel('From', { exact: true }).selectOption('900'); await m.getByLabel('To', { exact: true }).selectOption('1260')
  // Monday and Tuesday come marked: the pick is Tuesday and Wednesday.
  await m.getByRole('button', { name: 'Busy on Mon 1' }).click(); await m.getByRole('button', { name: 'Busy on Wed 3' }).click()
  await m.getByRole('button', { name: 'Squeeze my week' }).click()
  await until(async () => ((await saved()).events ?? []).length === had + 2, 'busy from 3 to 9 is kept on the two picked days')
  const after = await saved()
  ok(JSON.stringify(after.events.map((e) => [e.day, e.start, e.dur]).sort()) === '[[1,900,360],[2,900,360]]' && !after.blocked.length, 'those hours only, and no day is blocked')
  ok(after.plan.every((s) => !(s.day === 1 || s.day === 2) || s.start + s.dur <= 900 || s.start >= 1260), 'no session is left in them')
  await undoBy('Undo squeeze')
  await until(async () => await exact() === still, 'Undo gives back the exact week')
  ok(!a.errors.length, 'no errors in the account: ' + [...new Set(a.errors)].join(' | '))
  ok(!w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
