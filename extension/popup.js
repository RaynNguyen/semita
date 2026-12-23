const $ = (id) => document.getElementById(id)
const names = { schoology: 'Schoology', powerschool: 'PowerSchool' }
let origin = '', tab

async function draw() {
  const data = await chrome.storage.local.get(Object.keys(names)), connected = (await chrome.permissions.getAll()).origins ?? []
  $('sites').replaceChildren(...Object.entries(names).filter(([k]) => data[k]).map(([k, name]) => {
    const li = document.createElement('li'), small = document.createElement('small'), d = data[k]
    const when = d.at ? 'Last read ' + new Date(d.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.' : ''
    small.textContent = [d.state === 'signedOut' && 'You are signed out. Sign in there to update.', d.state === 'error' && 'Could not read it. ' + d.error, when, d.missed?.length && 'Not read: ' + d.missed.join(', ') + '.'].filter(Boolean).join(' ')
    li.append(name, small)
    return li
  }))
  $('leave').hidden = !connected.length && !Object.keys(data).length
  const here = connected.includes(origin + '/*')
  $('here').hidden = !origin || here
  $('read').hidden = !here
  $('hint').textContent = origin ? '' : 'Open your Schoology or PowerSchool page and sign in, then press this button again.'
}

async function start() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  // Pressing the button lets Semita look at this one tab, to see whether it is a school page.
  const found = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['parse.js'] })
    .then(() => chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ kind: globalThis.SemitaParse.kind(document, location), origin: location.origin }) })).then(([r]) => r.result, () => null)
  if (found?.kind && found.origin.startsWith('https://')) origin = found.origin
  await draw()
}
$('connect').onclick = () => chrome.permissions.request({ origins: [origin + '/*'] }).then(draw)
$('read').onclick = async () => { await chrome.storage.local.set({ force: true }); await chrome.tabs.reload(tab.id); window.close() }
$('forget').onclick = () => chrome.runtime.sendMessage('forget').then(draw)
chrome.storage.onChanged.addListener(draw)
void start()
