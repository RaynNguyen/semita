// Who the extension answers, tried with messages nobody wrote a guard for. Run `npm run build` first. Chromium only, like the extension.
//   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/full/chromium] [BREAK=origin|frame|tab] node e2e/door-knock.mjs
// The test copy of the extension also lets another site connect, or Chrome would turn it away before the extension's own check is reached.
import * as fc from 'fast-check'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PS, S, chromium, computer, done, executable, ext, here, ok, tmp } from './school-sites.mjs'

await computer.close()
const OTHER = 'https://other.test', copy = join(tmp, 'ext-door')
cpSync(ext, copy, { recursive: true })
const edit = (file, from, to) => { const s = readFileSync(join(copy, file), 'utf8'); if (!s.includes(from)) throw new Error(`${file} has no ${from}`); writeFileSync(join(copy, file), s.replace(from, to)) }
const m = JSON.parse(readFileSync(join(copy, 'manifest.json')))
m.externally_connectable.matches.push(OTHER + '/*'); m.host_permissions.push(OTHER + '/*', S + '/*')
writeFileSync(join(copy, 'manifest.json'), JSON.stringify(m))
const breaks = { origin: ["sender.origin !== 'https://semita.ryanguyen.com' || ", ''], frame: [' || sender.frameId !== 0', ''], tab: ['sender.tab || ', ''] }
if (process.env.BREAK) edit('background.js', ...breaks[process.env.BREAK])

const browser = await chromium.launchPersistentContext(join(tmp, 'door'), { headless: false, ...executable, ignoreHTTPSErrors: true, args: ['--headless=new', '--disable-extensions-except=' + copy, '--load-extension=' + copy, ...here] })
browser.setDefaultTimeout(8000)
try {
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker'), id = worker.url().split('/')[2]
  const blank = (body) => (r) => r.fulfill({ contentType: 'text/html', body })
  await browser.route(S + '/door', blank('<h1>door</h1>'))
  await browser.route(S + '/outer', blank('<iframe src="/door"></iframe>'))
  await browser.route(OTHER + '/door', blank('<h1>door</h1>'))
  const at = async (url) => { const p = await browser.newPage(); await p.goto(url); return p }
  const kept = () => worker.evaluate(() => chrome.storage.local.get(null).then((x) => JSON.stringify(x)))
  const keep = () => worker.evaluate(() => chrome.storage.local.set({ schoology: { who: 'aa' }, powerschool: { who: 'bb' } }))
  await keep()
  const before = await kept()
  /** The answer, or 'none'. A page that cannot send at all is a fault in this test, not a shut door. */
  const say = (frame, message) => frame.evaluate(([i, x]) => new Promise((r) => {
    if (!globalThis.chrome?.runtime?.sendMessage) return r('cannot send')
    setTimeout(() => r('none'), 1000)
    try { chrome.runtime.sendMessage(i, x, (v) => r(chrome.runtime.lastError || v === undefined ? 'none' : v)) } catch { r('none') }
  }), [id, message])
  /** One sender tries both, and what is stored is the same afterwards. */
  const knock = async (who, frame, messages) => {
    const got = []
    for (const x of messages) got.push(await say(frame, x))
    const answered = got.filter((a) => a !== 'none'), same = (await kept()) === before
    ok(!answered.length && same, `${who}: ${messages.length} messages, ${answered.length} answered${same ? '' : ', STORAGE CHANGED'} ${JSON.stringify(answered).slice(0, 200)}`)
    await keep()
  }
  const both = [{ type: 'get' }, { type: 'forget' }]

  await knock('another website', await at(OTHER + '/door'), both)
  const outer = await at(S + '/outer'), inner = outer.frames()[1]
  await inner.waitForSelector('h1')
  await knock('Semita inside a frame', inner, both)

  const top = await at(S + '/door')
  let deep = 'x'
  for (let i = 0; i < 90; i++) deep = [deep]
  const odd = (await fc.sample(fc.jsonValue(), { numRuns: 60, seed: 7 })).filter((v) => !['get', 'forget'].includes(v?.type))
  await knock('Semita with anything else', top, [null, 'get', 'forget', 0, [], {}, { type: 'GET' }, { type: ['get'] }, { type: null }, 'x'.repeat(1e6), deep, ...odd])

  // The pop-up's way in, used by a script in a tab. A school page's own reader is such a script.
  for (const origin of [OTHER, PS]) {
    const p = await at(origin + '/door')
    const sent = await worker.evaluate((o) => chrome.tabs.query({ url: o + '/door' }).then(([t]) => chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => chrome.runtime.sendMessage('forget').then((v) => v ?? 'none', () => 'none') })).then(([r]) => r.result), origin)
    await p.waitForTimeout(500)
    ok(sent === 'none' && (await kept()) === before, `a script in a tab on ${origin} cannot empty it: ${sent}`)
    await keep()
  }

  // Without this, an extension that answers nobody would pass everything above.
  const got = await say(top, { type: 'get' })
  ok(got.version === 1 && got.schoology?.who === 'aa' && got.powerschool?.who === 'bb', 'Semita itself still gets both sites')
} catch (e) { ok(false, 'stopped: ' + e.message.slice(0, 600)) }
await browser.close()
await done()
