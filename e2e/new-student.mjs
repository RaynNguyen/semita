// A new student with school files, from sign-in through setup to signing out and back. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/new-student.mjs
// journeys.mjs fresh and sync.mjs hold the rest: every screen agreeing, a reload and a second device.
import { join } from 'node:path'
import { done, engine, go, local, ok, root, S, shot, text, until, world } from './site.mjs'

console.log(`-- new student in ${engine}`)
const w = world('2027-01-11T09:00:00Z') // the sample files are about January 2027
try {
  const p = await w.page(await w.device())
  const all = () => p.locator('body').innerText()
  const next = () => p.getByRole('button', { name: /^(Continue|Skip for now)$/ })
  const signIn = async () => { await p.getByRole('button', { name: /^Sign in/ }).first().click() }
  let release = () => {}; w.holdRead = new Promise((r) => { release = r })
  await p.goto(S + '/'); await signIn()
  await until(async () => (await all()).includes('Opening your week…') && w.held > 0, 'while the first read is out, the page says it is opening the week')
  w.holdRead = null; release()
  await until(() => p.url().endsWith('#setup'), 'a student with nothing saved lands in setup')

  ok(await next().isDisabled(), 'no course yet: no way on')
  await p.getByRole('button', { name: 'AP Chemistry' }).click()
  const box = p.getByRole('textbox', { name: 'Course name' })
  await box.fill('World Literature'); await p.keyboard.press('Enter')
  await next().click()
  ok(await next().innerText() === 'Skip for now', 'no file yet: the button says it skips')
  await p.locator('input[type=file]').setInputFiles(['schoology.ics', 'powerschool.csv'].map((f) => join(root, 'dist/samples', f)))
  const found = p.getByRole('list', { name: 'Schoolwork found' })
  const line = (title) => found.getByRole('listitem').filter({ hasText: title })
  await until(async () => await line('Lab 3 report').count() === 1 && /Schoology \+ PowerSchool/.test(await line('Lab 3 report').innerText()), 'work that is in both files is listed once, with both')
  ok((await line('Vocab quiz').innerText()).includes('Needs a course'), 'work for a course they did not name asks for one')
  ok(await next().innerText() === 'Continue', 'now it says Continue')
  await shot(p, 'new-student-files')
  await p.getByRole('button', { name: 'Back' }).click(); await next().click()
  ok(await found.getByRole('listitem').count() === 4 && !(w.data()?.deadlines.length), 'back and forward again: the files are still listed and nothing is saved yet')
  await next().click()
  await p.getByRole('group', { name: 'Help me get started' }).getByRole('button', { name: 'On' }).click()
  await next().click()
  await until(() => !p.url().includes('#setup') && p.locator('main h1').innerText().then((t) => t.includes('January 11')), 'setup ends on Today')

  await go(p, 'homework')
  const rows = (title) => p.getByRole('checkbox', { name: `${title} done`, exact: true }).count()
  for (const title of ['Lab 3 report', 'Essay outline', 'Reading quiz']) ok(await rows(title) === 1, `Homework lists "${title}" once`)
  ok(await rows('Vocab quiz') === 0, 'and leaves out the one with no course')
  await p.getByRole('button', { name: 'Add homework' }).click(); await p.getByLabel('Title').fill('Map sketch'); await p.keyboard.press('Enter')
  await go(p, 'classes/Chemistry')
  await p.getByRole('button', { name: 'Add a test' }).click(); await p.getByLabel('Date', { exact: true }).fill('2027-01-22'); await p.getByRole('button', { name: 'Add test' }).click()
  await p.locator('a[href="#classes/Chemistry/1"]').click()
  await p.getByRole('button', { name: 'Plan this unit' }).click()
  await go(p, 'today')
  ok(/Next up/.test(await text(p)) && /11\s*days/.test(await text(p)), 'Today shows the next session and the test in 11 days')

  const week = (s) => s && JSON.stringify({ courses: s.courses.map((c) => c.name), deadlines: s.deadlines.map((d) => [d.title, d.day, d.course]).sort(), plan: s.plan.map((x) => [x.title, x.day, x.start, x.dur]).sort(), startPlan: s.startPlan })
  const mine = week(await local(p))
  ok(JSON.parse(mine).plan.length > 0 && JSON.parse(mine).startPlan === true, 'there is a plan, and help to start is on')
  await until(async () => { await p.clock.fastForward(2000); return week(w.data()) === mine }, 'what is saved online is the week on screen')
  await p.reload(); await p.waitForSelector('h1')
  await until(async () => week(await local(p)) === mine && !p.url().includes('#setup'), 'after a reload it is the same, and no setup')

  await go(p, 'settings'); await p.getByRole('button', { name: 'Sign out', exact: true }).click()
  await until(async () => (await all()).includes('Made-up student: Linh') && !(await local(p)), 'signing out brings the demo back')
  await signIn()
  await until(async () => week(await local(p)) === mine, 'signing in again brings the same week, at the same times')
  await p.waitForTimeout(400)
  ok(!p.url().includes('#setup'), 'and setup does not open')

  // The next morning, with Monday's sessions left unfinished.
  const places = (s) => JSON.stringify(s.plan.map((x) => [x.id, x.day, x.start, x.dur]).sort())
  const old = await local(p), missed = old.plan.filter((x) => x.day === 0).length
  ok(missed > 0, 'Monday holds work to miss')
  const news = missed === 1 ? '1 missed session moved to a free time.' : `${missed} missed sessions moved to free times.`
  await w.travel('2027-01-12T09:00:00Z', p); await p.reload(); await p.waitForSelector('h1'); await go(p, 'today')
  await until(async () => (await text(p)).includes(news), `Today says "${news}"`)
  const moved = await local(p)
  ok(!moved.plan.some((x) => x.day === 0) && moved.plan.length === old.plan.length && moved.caughtUp === '2027-01-12', 'none is left on Monday and none is lost')
  await until(async () => { await p.clock.fastForward(2000); return w.data().caughtUp === '2027-01-12' && places(w.data()) === places(moved) }, 'the new times are saved online')
  await p.getByRole('button', { name: 'Undo' }).focus(); await p.keyboard.press('Enter')
  await until(async () => places(await local(p)) === places(old) && !(await text(p)).includes('moved to'), 'Undo, by keyboard, puts the old times back')
  await until(async () => { await p.clock.fastForward(2000); return places(w.data()) === places(old) }, 'online too')
  await p.reload(); await p.waitForSelector('h1'); await p.waitForTimeout(800)
  ok(places(await local(p)) === places(old) && !(await text(p)).includes('moved to'), 'and after a reload they do not move again')
  ok(!w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
