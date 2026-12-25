// A picture of each demo screen at phone and computer width, compared with the set kept from before. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [BASELINES=/folder] node e2e/pictures.mjs [--approve]
// --approve keeps today's pictures as the set to compare with. They are never in git, and only hold for this Mac and browser.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { browser, done, engine, go, ok, root, world } from './site.mjs'

const routes = ['today', 'plan', 'homework', 'classes', 'classes/Chemistry', 'classes/Chemistry/6', 'classes/Chemistry/6.4', 'plans', 'practice', 'practice/review', 'inbox', 'notes', 'connections', 'settings', 'setup', 'privacy']
const approve = process.argv.includes('--approve')
const kept = process.env.BASELINES ?? join(root, 'e2e/shots/approved'), now = join(root, 'e2e/shots/pictures')
for (const d of [join(kept, engine), now]) mkdirSync(d, { recursive: true })

const desk = await (await browser.newContext()).newPage()
/** Pixels where a colour is off by more than 16, or -1 if the size changed. */
const differ = (a, b) => desk.evaluate(async ([a, b]) => {
  const read = async (s) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode()
    const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0)
    return c.getImageData(0, 0, i.width, i.height)
  }
  const x = await read(a), y = await read(b)
  if (x.width !== y.width || x.height !== y.height) return -1
  let n = 0
  for (let i = 0; i < x.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(x.data[i + k] - y.data[i + k]) > 16)) n++
  return n
}, [a.toString('base64'), b.toString('base64')])

console.log(`-- ${approve ? 'keeping' : 'comparing'} ${routes.length * 2} pictures, ${engine}`)
const w = world('2027-03-01T16:00:00Z'), bad = []
for (const [width, height] of [[1440, 900], [390, 844]]) for (const route of routes) {
  const ctx = await w.device({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce' }), p = await w.page(ctx)
  const name = `${route.replaceAll('/', '-')}-${width}.png`
  await go(p, route); await p.evaluate(() => document.fonts.ready)
  // The page scrolls inside main, so a tall page gets a tall window. Plan sizes itself from the window.
  const tall = route === 'plan' ? height : await p.evaluate((h) => { const m = document.querySelector('main'); return Math.max(h, m ? m.scrollHeight + innerHeight - m.clientHeight : document.documentElement.scrollHeight) }, height)
  await p.setViewportSize({ width, height: tall })
  await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(250)
  const picture = await p.screenshot(), file = join(kept, engine, name)
  await ctx.close()
  if (approve) { writeFileSync(file, picture); continue }
  writeFileSync(join(now, name), picture)
  if (!existsSync(file)) { bad.push(`${name} has nothing to compare with`); continue }
  const old = readFileSync(file), n = old.equals(picture) ? 0 : await differ(old, picture)
  if (n < 0 || n > 100) bad.push(`${name} ${n < 0 ? 'changed size' : `differs in ${n} pixels`}`)
}
ok(!bad.length, approve ? 'kept' : bad.length ? bad.join('; ') + ` (new pictures in ${now})` : 'every screen looks as before')
ok(!w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
await done()
