// Old screen bugs, for a keyboard and for a phone, in the demo. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/screens.mjs
import { done, engine, go, ok, root, S, until, world } from './site.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const video = JSON.parse(readFileSync(join(root, 'src/topics.json'), 'utf8')).Chemistry.flatMap((u) => u.topics).find((t) => t.n === '6.4').videos.find((v) => !v.away).id
const w = world('2027-03-01T16:00:00Z')
const size = async (width, height = 900) => w.page(await w.device({ viewport: { width, height }, reducedMotion: 'reduce' }))
const part = async (name, run) => { try { await run() } catch (e) { ok(false, `${name}, stopped: ${e.message.slice(0, 500)}`) } }
const focused = (p) => p.evaluate(() => `${document.activeElement.tagName} ${document.activeElement.innerText ?? ''}`.trim())
const top = (l) => l.evaluate((e) => Math.round(e.getBoundingClientRect().top))
const answer = async (p) => {
  await p.locator('main button[aria-pressed]', { hasText: /^A\s*-?[\d.]/ }).first().click()
  await p.getByRole('button', { name: 'Sure', exact: true }).click(); await p.getByRole('button', { name: 'Check', exact: true }).click()
}
console.log(`-- ${engine}`)

await part('keyboard', async () => {
  const p = await size(1440)
  await go(p, 'classes/Chemistry'); await p.getByRole('link', { name: /Thermochemistry/ }).first().focus(); await p.keyboard.press('Enter')
  await until(async () => (await focused(p)).startsWith('MAIN'), 'after a page change the keyboard goes on from the page')

  await go(p, 'practice/review'); await answer(p)
  await until(async () => (await focused(p)) === 'BUTTON Next question', 'a checked answer puts the keyboard on Next question')
  await p.keyboard.press('Enter')
  await until(async () => (await focused(p)).startsWith('H1'), 'the next question takes it to the heading')

  await go(p, 'inbox'); await p.getByRole('button', { name: 'Add it myself' }).click()
  await until(() => p.getByLabel('What is due?').evaluate((e) => e === document.activeElement), '“Add it myself” leaves the cursor in “What is due?”')

  await go(p, 'today'); await go(p, 'inbox'); await p.getByRole('button', { name: 'Read this email' }).first().click()
  await p.getByRole('button', { name: /^Move the test/ }).click()
  await until(async () => (await focused(p)) === 'BUTTON See your week', 'after “Move the test” the keyboard is on “See your week”')
})

await part('the week in minutes', async () => {
  for (const width of [1000, 390, 320]) {
    const p = await size(width); await go(p, 'today')
    const day = p.getByRole('button', { name: 'Tue 12, 90 minutes' }), box = p.locator('section', { has: day })
    await day.click()
    await until(async () => (await box.innerText()).includes('Essay outline'), `${width}: tapping a day lists its sessions`)
    ok(await box.evaluate((e) => [...e.querySelectorAll('button')].every((b) => b.getBoundingClientRect().right <= e.getBoundingClientRect().right)), `${width}: all seven days fit in the card`)
  }
})

await part('phone scroll', async () => {
  const p = await size(390, 844)
  await go(p, 'practice/review'); await answer(p)
  const panel = p.locator('aside:has(button:text-is("Next question"))')
  await until(async () => { const t = await top(panel); return t >= 0 && t < 400 }, 'on a phone a checked answer is scrolled into view')
  await go(p, 'inbox'); await p.getByRole('button', { name: 'Read this email' }).first().click()
  const result = p.locator('section[aria-label="What this email changes"]:visible')
  await until(async () => { const t = await top(result); return t >= 0 && t < 500 }, 'and so is what an email changes')
})

await part('calendar', async () => {
  for (const width of [390, 360]) {
    const p = await size(width, 844), day = () => top(p.getByRole('group', { name: 'Day' })) // the grid below also has that day’s due dates
    await go(p, 'plan'); const start = await day()
    await p.getByRole('button', { name: 'I\'m busy…' }).click()
    await p.getByRole('textbox', { name: 'When are you busy?' }).fill('busy tomorrow'); await p.getByRole('button', { name: 'Squeeze my week' }).click()
    await p.getByRole('button', { name: 'Undo squeeze' }).waitFor(); const squeezed = await day()
    await p.getByRole('button', { name: 'Undo squeeze' }).click(); await p.waitForTimeout(300); const undone = await day()
    ok(Math.abs(squeezed - start) <= 1 && Math.abs(undone - start) <= 1, `${width} px: the days of the week stay where they were (${start}, squeezed ${squeezed}, undone ${undone})`)
  }
})

await part('pasted video link', async () => {
  const p = await size(1280)
  w.hits.length = 0
  await p.goto(`${S}/#classes/Chemistry/6.4/${video}`); await p.waitForSelector('h1'); await p.waitForTimeout(1000)
  const tube = () => w.hits.filter((h) => /youtube|ytimg/.test(h))
  ok(await p.locator('iframe').count() === 0 && !tube().length, 'a pasted video link loads nothing from YouTube: ' + tube().slice(0, 2))
  await p.getByRole('button', { name: /: play / }).click()
  await until(() => tube().length === 1, 'until play is pressed')
})

if (engine === 'chromium') await part('loading', async () => {
  const ctx = await w.device({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript(() => { globalThis.moved = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) moved += e.value }).observe({ type: 'layout-shift', buffered: true }) })
  w.extra = async (u) => { if (u.pathname.endsWith('.js')) await new Promise((r) => setTimeout(r, 1500)); return null }
  const p = await ctx.newPage()
  await p.goto(S + '/'); await p.waitForSelector('h1'); await p.waitForTimeout(500)
  w.extra = null
  const moved = await p.evaluate(() => globalThis.moved)
  ok(moved < 0.05, `a slow first load does not jump (${moved.toFixed(3)})`)
})

await part('the page grid', async () => {
  const pages = ['today', 'plan', 'homework', 'classes', 'classes/Chemistry', 'classes/Biology', 'classes/course/lit', 'classes/Chemistry/6', 'classes/Chemistry/6.4', 'plans', 'practice', 'inbox', 'notes', 'connections', 'settings', 'privacy']
  for (const width of [1000, 1280, 1440, 1920]) {
    const p = await size(width)
    for (const page of pages) {
      await go(p, page)
      const m = await p.locator('main').evaluate((main) => {
        const at = main.getBoundingClientRect().left, col = (main.clientWidth - 64 - 11 * 20) / 12
        const drawn = (e, s = getComputedStyle(e)) => s.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(s.borderTopWidth) > 0 || e.matches('input,select,textarea,button,svg,img,iframe') || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
        const boxes = [...main.querySelectorAll('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && drawn(e)).map((e) => e.getBoundingClientRect())
        const title = main.querySelector('h1').getBoundingClientRect().left - at, left = Math.min(...boxes.map((b) => b.left)) - at, right = Math.max(...boxes.map((b) => b.right)) - at
        const onColumn = Array.from({ length: 12 }, (_, i) => 32 + (i + 1) * col + i * 20).some((end) => Math.abs(end - right) <= 1)
        const still = main.scrollWidth <= main.clientWidth && document.documentElement.scrollWidth <= innerWidth
        return { good: Math.abs(title - 32) <= 1 && Math.abs(left - 32) <= 1 && onColumn && still, said: `title ${Math.round(title)}, blocks ${Math.round(left)} to ${Math.round(right)} of ${main.clientWidth}${still ? '' : ', scrolls sideways'}` }
      })
      ok(m.good, `${width}: ${page} is on the page grid (${m.said})`)
    }
  }
})

ok(!w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
await done()
