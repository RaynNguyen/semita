// How long the first screen and page changes take, on this computer and on a slowed-down phone. It only records numbers. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] node e2e/slow.mjs desktop | phone
// Chromium only. The phone view is 390 px, a 4 times slower processor, and 150 ms plus 200,000 bytes a second for each download.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { done, engine, enter, ok, root, S, until, world } from './site.mjs'

const view = process.argv[2] ?? 'desktop', phone = view === 'phone'
if (engine !== 'chromium') { console.log('Chromium only'); process.exit(2) }
const w = world(Date.now()) // no pretend clock in these pages: it would replace the timer too
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let slow = false
w.extra = async (u) => {
  if (!slow) return null
  const f = join(root, 'dist', u.pathname === '/' ? 'index.html' : u.pathname)
  const bytes = u.hostname.endsWith('supabase.co') ? gzipSync(JSON.stringify(w.row() ?? '')).length : existsSync(f) ? gzipSync(readFileSync(f)).length : 0
  await wait(150 + bytes / 200)
  return null
}
async function open() {
  const ctx = await w.device(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {})
  ctx.setDefaultTimeout(60_000)
  await ctx.addInitScript(() => {
    globalThis.seen = { paint: 0, largest: 0, shift: 0, tasks: [] }
    const watch = (type, f) => new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true })
    watch('paint', (e) => { if (e.name === 'first-contentful-paint') seen.paint = e.startTime })
    watch('largest-contentful-paint', (e) => { seen.largest = e.startTime })
    watch('layout-shift', (e) => { if (!e.hadRecentInput) seen.shift += e.value })
    watch('longtask', (e) => seen.tasks.push(e.duration))
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => w.errors.push(e.message))
  if (phone) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
  return { ctx, p }
}
const frames = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
/** The longest task, in ms, from doing something until the screen is drawn. 0 means none over 50 ms. */
async function longest(p, act) {
  await p.evaluate(() => { seen.tasks.length = 0 })
  await act(); await p.waitForSelector('h1'); await frames(p); await wait(100)
  return Math.round(await p.evaluate(() => Math.max(0, ...seen.tasks)))
}
const median = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]
const info = (what, value) => console.log('INFO', `${view}: ${what}: ${value}`)

slow = phone
const firsts = []
for (let i = 0; i < 3; i++) {
  const { ctx, p } = await open()
  await p.goto(S + '/'); await p.waitForSelector('h1'); await wait(500)
  firsts.push(await p.evaluate(() => ({ paint: seen.paint, largest: seen.largest, shift: seen.shift, blocked: seen.tasks.reduce((n, d) => n + d - 50, 0) })))
  await ctx.close()
}
for (const [key, what, digits] of [['paint', 'demo, first paint, ms', 0], ['largest', 'demo, largest paint, ms', 0], ['blocked', 'demo, time over 50 ms in long tasks, ms', 0], ['shift', 'demo, layout shift', 3]]) info(what, median(firsts.map((f) => f[key])).toFixed(digits))

// An account whose saved week is 990,000 bytes, nearly all of it homework dated within a year.
slow = false
const first = await w.device(), setup = await w.page(first)
await enter(setup, ['AP Chemistry']); await until(() => w.data()?.ready)
await first.close()
w.write('ann', (d) => {
  for (let i = 0; JSON.stringify(d).length < 990_000; i++) d.deadlines.push({ day: 7 + (i % 358), title: `Worksheet number ${i} on reaction rates`, course: 'chem' })
  return d
})
const items = w.data().deadlines.length
info('saved week', `${JSON.stringify(w.data()).length} bytes, ${items} homework items`)
slow = phone
const { p } = await open()
await p.goto(S + '/')
let start = Date.now()
await p.getByRole('button', { name: /^Sign in/ }).first().click()
await p.waitForFunction((n) => JSON.parse(localStorage.getItem('semita.account') ?? 'null')?.deadlines.length === n, items)
await p.waitForSelector('h1'); await frames(p)
info('account, sign in until the week is on screen, ms', Date.now() - start)
ok(Date.now() - start < 60_000, 'the big week opens at all')
for (const route of ['today', 'plan', 'homework', 'classes', 'classes/Chemistry', 'settings']) {
  const times = [], tasks = []
  for (let round = 0; round < (phone ? 1 : 3); round++) {
    await p.evaluate((r) => { location.hash = r === 'today' ? 'privacy' : 'today' }, route); await wait(200)
    let took = 0
    tasks.push(await longest(p, async () => {
      took = await p.evaluate(async (r) => {
        const t = performance.now(), turned = new Promise((done) => addEventListener('hashchange', done, { once: true }))
        location.hash = r; await turned
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        return Math.round(performance.now() - t)
      }, route)
    }))
    times.push(took)
  }
  info(`${route}, longest task and time to draw, ms`, `${median(tasks)} and ${median(times)}`)
}
await p.evaluate(() => { location.hash = 'homework' }); await p.waitForSelector('h1'); await wait(500)
info('tick one homework item, longest task, ms', await longest(p, () => p.getByRole('checkbox').first().click()))
ok(!w.errors.length, 'no errors: ' + w.errors.join(' | '))
await done()
