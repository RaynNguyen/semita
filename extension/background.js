// Holds what was read, on this computer, and hands it to Semita when Semita asks. It sends nothing anywhere by itself.
const SITES = ['schoology', 'powerschool'], files = ['parse.js', 'read.js']
const scriptId = (origin) => 'read ' + origin

async function watch(origins) {
  for (const origin of origins) {
    if (!/^https:\/\/[^*/]+\/\*$/.test(origin)) continue
    const id = scriptId(origin)
    if (!(await chrome.scripting.getRegisteredContentScripts({ ids: [id] })).length) await chrome.scripting.registerContentScripts([{ id, matches: [origin], js: files, runAt: 'document_idle' }])
    for (const tab of await chrome.tabs.query({ url: origin })) await chrome.scripting.executeScript({ target: { tabId: tab.id }, files }).catch(() => {})
  }
}
// Chrome closes the pop-up while it asks, so the work goes on here.
chrome.permissions.onAdded.addListener(({ origins = [] }) => watch(origins))
chrome.permissions.onRemoved.addListener(async ({ origins = [] }) => {
  for (const o of origins) await chrome.scripting.unregisterContentScripts({ ids: [scriptId(o)] }).catch(() => {})
})
// An update clears registered scripts.
chrome.runtime.onInstalled.addListener(async () => watch((await chrome.permissions.getAll()).origins ?? []))

// The data goes first, whatever happens to the rest. A read still under way sees `left` and does not write again.
async function forget() {
  await chrome.storage.local.set({ left: Date.now() })
  await chrome.storage.local.remove([...SITES, 'force'])
  const { origins = [] } = await chrome.permissions.getAll()
  if (origins.length) await chrome.permissions.remove({ origins }).catch(() => {})
}

// The pop-up asks here too, so there is one way to leave.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.tab || message !== 'forget') return
  forget().then(() => reply(true)); return true
})
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (sender.origin !== 'https://semita.ryanguyen.com' || sender.frameId !== 0) return
  if (message?.type === 'get') { chrome.storage.local.get(SITES).then((data) => reply({ version: 1, ...data })); return true }
  if (message?.type === 'forget') { forget().then(() => reply({ version: 1 })); return true }
})
