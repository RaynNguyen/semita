// Two devices: keeping this device's week when the two differ, and Delete everything reaching the other one. Run `npm run build` first.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] [ENGINE=webkit] node e2e/two-devices.mjs
// sync.mjs holds "Keep the other one"; PROP-cloud-01 and the store's tests hold the delete rules.
import { readFile } from 'node:fs/promises'
import { comeBack, done, engine, enter, go, local, ok, shot, until, world } from './site.mjs'

console.log(`-- two devices in ${engine}`)
const w = world('2027-03-01T16:00:00Z')
try {
  const a = await w.page(await w.device(), 'first'), b = await w.page(await w.device(), 'second')
  const titles = (week) => (week?.deadlines ?? []).map((d) => d.title).sort().join()
  const add = async (p, title) => { await go(p, 'homework'); if (!await p.getByRole('form', { name: 'Add homework' }).count()) await p.getByRole('button', { name: 'Add homework' }).click(); await p.getByLabel('Title').fill(title); await p.keyboard.press('Enter') }
  const saved = async (p, what) => until(async () => { await p.clock.fastForward(2000); return titles(w.data()) === what }, `saved online: ${what}`)
  const sends = () => w.hits.filter((h) => /^(PATCH|POST) .*\/rest\//.test(h)).length
  await enter(a, ['AP Chemistry']); await until(() => w.data()?.ready)
  await enter(b); await until(async () => (await local(b))?.ready, 'two devices, one week')
  await add(b, 'From the second'); await saved(b, 'From the second')
  await add(a, 'From the first')

  const dialog = a.getByRole('dialog').filter({ hasText: 'Which week do you want to keep?' })
  await until(async () => { await a.clock.fastForward(2000); return dialog.isVisible() }, 'two different weeks: the first device asks')
  const before = JSON.stringify(w.row()), sent = sends()
  await a.keyboard.press('Escape')
  await until(async () => !(await dialog.isVisible()), 'Escape puts the question away')
  const again = a.getByRole('button', { name: 'Choose a week' })
  await until(async () => again.isVisible(), 'the menu keeps "Choose a week"')
  await a.clock.fastForward(10_000); await a.waitForTimeout(400)
  ok(sends() === sent && JSON.stringify(w.row()) === before, 'and nothing is sent')
  await again.click()
  await until(async () => dialog.isVisible(), 'which asks again')
  await shot(a, 'two-devices-ask')
  const [file] = await Promise.all([a.waitForEvent('download', { timeout: 5000 }), dialog.getByRole('button', { name: 'Keep this device’s' }).click()])
  ok(file.suggestedFilename() === 'semita-other-device.json' && titles(JSON.parse(await readFile(await file.path(), 'utf8'))) === 'From the second', 'the other week is downloaded first')
  await until(() => titles(w.data()) === 'From the first', 'the saved week is now this device’s')
  await comeBack(b)
  await until(async () => titles(await local(b)) === 'From the first', 'and the second device gets it')

  await go(a, 'settings')
  await a.getByRole('button', { name: 'Delete everything' }).click(); await a.getByRole('button', { name: 'Delete', exact: true }).click()
  await until(async () => (await a.locator('main').innerText()).includes('Everything deleted.'), '"Everything deleted."')
  await until(() => w.data()?.deadlines.length === 0 && !w.data().courses?.length, 'the saved week is empty by then')
  const empty = async (p) => { const x = await local(p); return !!x && !x.deadlines.length && !x.courses?.length && !x.plan.length }
  await comeBack(b)
  await until(() => empty(b), 'the second device comes back to nothing')
  await a.reload(); await a.waitForSelector('h1'); await a.waitForTimeout(600)
  ok(await empty(a) && !w.data().deadlines.length, 'and after a reload it is still empty')
  ok(!w.errors.length, 'no errors: ' + [...new Set(w.errors)].join(' | '))
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 700)) }
await done()
