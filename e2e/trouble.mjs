// Bad moments, signed in: a server that never answers, no internet at first sign-in, a full disk, no extension. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/trouble.mjs
// An XRED line is a known fault of the app and does not fail the run; XPASS means it is fixed.
import { done, engine, enter, go, local, ok, S, shot, until, world } from './site.mjs'

console.log(`-- trouble in ${engine}`)
const all = (p) => p.locator('body').innerText()
const course = async (p, name) => { await go(p, 'connections'); await p.getByRole('textbox', { name: 'Course name' }).fill(name); await p.keyboard.press('Enter') }
const names = async (p) => (await local(p)).courses.filter((c) => !c.off).map((c) => c.name).join()
const errors = []

try {
  // 1. The first read hangs. It has its own 15-second limit, so the request is given up and asked again.
  let w = world('2027-03-01T16:00:00Z')
  await enter(await w.page(await w.device()), ['Ceramics'])
  await until(() => w.data()?.ready, 'a week is saved online from another device')
  let release, p
  const hang = async (slow) => {
    w.holdRead = new Promise((r) => { release = r }); w.held = 0
    p = await w.page(await w.device())
    // A slow answer that still arrives: the read's limit counts from later than the page's patience. Set after the page's pretend clock.
    if (slow) await p.addInitScript(() => { AbortSignal.timeout = () => new AbortController().signal })
    await p.goto(S + '/'); await p.getByRole('button', { name: /^Sign in/ }).first().click()
    await until(async () => (await all(p)).includes('Opening your week…') && w.held > 0, 'while it waits it says so')
  }
  const answer = () => { w.holdRead = null; release() }

  await hang(false)
  await p.evaluate(() => { location.hash = 'privacy' })
  await until(async () => /Privacy/.test(await p.locator('h1').first().innerText()), 'the privacy page opens anyway')
  await p.evaluate(() => { location.hash = 'today' })
  await until(async () => (await all(p)).includes('Opening your week…'), 'Today still waits')
  await p.clock.fastForward(16000)
  await until(async () => (await p.locator('main h1').count()) === 1 && !(await all(p)).includes('Opening your week…'), 'after 15 seconds Today shows')
  ok(!p.url().includes('#setup'), 'and it does not guess that the student is new')
  await course(p, 'Drama')
  answer()
  await until(async () => { await p.clock.fastForward(2000); return (await all(p)).includes('Which week do you want to keep?') }, 'the server answers with another week: the student is asked')
  ok(await names(p) === 'Drama' && w.data().courses[0].name === 'Ceramics', 'the typed course is still here, and the saved week is untouched')
  errors.push(...w.errors.splice(0))

  await hang(true)
  await p.clock.fastForward(16000)
  await until(async () => (await p.locator('main h1').count()) === 1 && !(await all(p)).includes('Opening your week…'), 'a request that is never given up: Today shows after 15 seconds all the same')
  await course(p, 'Drama')
  answer()
  await p.waitForTimeout(1500)
  ok(!p.url().includes('#setup'), 'an answer after those 15 seconds does not throw a student who is already working into setup')
  ok(await names(p) === 'Drama' && w.data().courses[0].name === 'Ceramics', 'and nothing is lost either way')
  errors.push(...w.errors)

  // 2. No internet at the first sign-in.
  w = world('2027-03-01T16:00:00Z'); w.down = true
  const ctx = await w.device()
  await ctx.addInitScript(() => { window.asked = []; window.chrome = { ...window.chrome, runtime: { sendMessage: (id, message, reply) => { window.asked.push(message.type); reply(null) } } } })
  p = await w.page(ctx)
  await p.goto(S + '/'); await p.getByRole('button', { name: /^Sign in/ }).first().click()
  await until(async () => (await all(p)).includes('Offline'), 'offline is said')
  await course(p, 'Ceramics')
  ok(await names(p) === 'Ceramics', 'and the site can be used')
  w.down = false
  await p.evaluate(() => dispatchEvent(new Event('online')))
  await until(async () => { await p.clock.fastForward(2000); return w.data()?.courses.some((c) => c.name === 'Ceramics') }, 'back online, the work is sent')
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await p.waitForTimeout(800)
  const asked = await p.evaluate(() => window.asked.filter((t) => t === 'get').length)
  console.log(asked ? 'XPASS' : 'XRED', 'BUG: after opening offline, coming back online does not ask the extension for school updates until a reload')
  await p.reload(); await p.waitForSelector('h1')
  await until(async () => (await p.evaluate(() => window.asked.includes('get'))), 'a reload with internet does ask it')
  errors.push(...w.errors)

  // 3. The browser's storage fills up.
  w = world('2027-03-01T16:00:00Z'); p = await w.page(await w.device())
  await enter(p, ['Ceramics'])
  await go(p, 'homework')
  for (const title of ['First bowl', 'Second bowl']) {
    if (!await p.getByRole('form', { name: 'Add homework' }).count()) await p.getByRole('button', { name: 'Add homework' }).click()
    await p.getByLabel('Title').fill(title); await p.keyboard.press('Enter')
  }
  await until(() => w.data()?.deadlines.length === 2, 'two pieces of homework, saved')
  await p.evaluate(() => { window.setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await p.getByRole('checkbox', { name: 'First bowl done' }).click()
  const banner = p.getByRole('alert').filter({ hasText: 'This browser is not saving.' })
  await until(async () => (await banner.innerText()).includes('Changes made now are lost when the tab closes.') && (await p.locator('details', { hasText: 'This browser’s storage is full or turned off.' }).count()) === 1, 'a full disk is said plainly')
  await shot(p, 'trouble-full')
  await p.evaluate(() => { Storage.prototype.setItem = window.setItem })
  await p.locator('summary', { hasNotText: 'Why this happens' }).click()
  await p.getByRole('checkbox', { name: 'Second bowl done' }).click()
  await until(async () => !(await banner.count()), 'room again: the banner goes')
  await p.reload(); await p.waitForSelector('h1')
  ok((await local(p)).deadlines.filter((d) => d.done).length === 2, 'and both changes are saved')
  errors.push(...w.errors)

  // 4. No extension, on a computer and on a phone.
  for (const [width, what] of [[1280, 'computer'], [390, 'phone']]) {
    w = world('2027-03-01T16:00:00Z'); p = await w.page(await w.device({ viewport: { width, height: 844 } }))
    await enter(p, ['Ceramics']); await go(p, 'connections')
    const setup = p.getByRole('button', { name: 'Set up' })
    await until(async () => await setup.count() === 1, `${what}: without the extension, "Set up" is offered`)
    ok((await p.locator('main').innerText()).includes('For Chrome on a computer.'), `${what}: and says it needs Chrome on a computer`)
    errors.push(...w.errors)
  }
  ok(!errors.length, 'no errors: ' + [...new Set(errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
