// Reads the teacher's plan from Google Docs or Sheets in the student's browser. Google gives Semita one file at a time: the one the student picks.
// Nothing here is kept: the token lives in this tab until it runs out, and the text goes to the same reader as a pasted plan.

// Google's name for this site (VITE_GOOGLE_CLIENT) and the browser key for its file picker (VITE_GOOGLE_KEY). Every visitor's browser holds both
// once the site is built, and the key only works on this site, but they are kept out of the repository: .env.local, which git ignores.
const CLIENT: string = import.meta.env.VITE_GOOGLE_CLIENT ?? '', KEY: string = import.meta.env.VITE_GOOGLE_KEY ?? ''
const APP = CLIENT.split('-')[0] // the Google project's number, which the client's name starts with
const SCOPE = 'https://www.googleapis.com/auth/drive.file'

export type GFile = { kind: 'doc' | 'sheet'; id: string; gid?: number; tab?: string }

/** The file a link opens, or null when it is not a Google Doc or Sheet. */
export function fileOf(link: string): GFile | null {
  let u: URL
  try { u = new URL(link.trim()) } catch { return null }
  const m = KEY && CLIENT && u.protocol === 'https:' && u.hostname === 'docs.google.com' && /^\/(document|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(u.pathname)
  if (!m) return null
  const gid = /[#&?]gid=(\d+)/.exec(u.hash + u.search)?.[1]
  // Every document link says tab t.0, the first one, whether or not the document has tabs.
  const tab = u.searchParams.get('tab')
  return m[1] === 'document' ? { kind: 'doc', id: m[2], ...(tab && tab !== 't.0' ? { tab } : {}) } : { kind: 'sheet', id: m[2], ...(gid ? { gid: Number(gid) } : {}) }
}

/** A cell as a sheet copies it: quoted when it holds a tab, a new line or a quote. */
const cell = (s: string) => (/[\t\n\r]|^"/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
export const tsv = (rows: unknown[][]) => rows.map((r) => r.map((c) => cell(String(c ?? ''))).join('\t')).join('\n')

type Part = { paragraph?: { elements?: { textRun?: { content?: string }; dateElement?: { dateElementProperties?: { displayText?: string } }; richLink?: { richLinkProperties?: { title?: string } } }[] }; table?: { tableRows?: { tableCells?: { content?: Part[] }[] }[] } }
type Tab = { tabProperties?: { tabId?: string }; documentTab?: { body?: { content?: Part[] } }; childTabs?: Tab[] }

// shortcut: list marks are dropped, so a list item that starts with a date ("Mar 8: bring the slip") opens a class day, where a pasted plan keeps it under its class.
// Keeping the marks would do the opposite harm to a plan whose days are list items under a week heading. Choose when a real plan shows which one its teacher writes.
const words = (parts: Part[] = []): string => parts.map((p) => p.table
  ? (p.table.tableRows ?? []).map((r) => (r.tableCells ?? []).map((c) => cell(words(c.content).trim())).join('\t')).join('\n') + '\n'
  // A date typed with @ is a chip, not text.
  : (p.paragraph?.elements ?? []).map((e) => e.textRun?.content?.replaceAll('\u000b', '\n') ?? e.dateElement?.dateElementProperties?.displayText ?? e.richLink?.richLinkProperties?.title ?? '').join('')).join('')

/** The text of a document as the Docs API gives it, every tab, with table rows as sheet rows. */
export const docText = (doc: { tabs?: Tab[]; body?: { content?: Part[] } }): string =>
  doc.tabs?.length ? doc.tabs.map(function all(t: Tab): string { return [words(t.documentTab?.body?.content), ...(t.childTabs ?? []).map(all)].join('\n') }).join('\n') : words(doc.body?.content)

type G = {
  accounts: { oauth2: { initTokenClient(o: { client_id: string; scope: string; prompt: string; callback(r: { access_token?: string; expires_in?: number; error?: string }): void; error_callback(e: { type?: string }): void }): { requestAccessToken(): void } } }
  picker: { Action?: { ERROR?: string }; DocsView: new () => { setFileIds(id: string): unknown; setMode(m: unknown): unknown }; DocsViewMode: { LIST: unknown }; PickerBuilder: new () => Builder }
}
type Builder = { setAppId(a: string): Builder; setDeveloperKey(k: string): Builder; setOAuthToken(t: string): Builder; addView(v: unknown): Builder; setCallback(f: (d: { action: string }) => void): Builder; build(): { setVisible(on: boolean): void } }
const win = globalThis as unknown as { google?: G; gapi?: { load(name: string, how: { callback(): void; onerror(): void; timeout: number; ontimeout(): void }): void } }

const away = () => new Error('Google could not be reached. Paste the plan instead.')
const script = (src: string) => new Promise<void>((done, fail) => {
  const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => done(); s.onerror = () => fail(away())
  document.head.append(s)
})
let ready: Promise<void> | null = null
/** Loads Google's two scripts. Called when a Google link is typed, so the button's click can open the sign-in window at once. */
export const warm = () => (ready ??= Promise.all([script('https://accounts.google.com/gsi/client'), script('https://apis.google.com/js/api.js').then(() => new Promise<void>((done, fail) => win.gapi!.load('picker', { callback: done, onerror: () => fail(away()), timeout: 15_000, ontimeout: () => fail(away()) })))]).then(() => undefined, (e) => { ready = null; throw e }))

let held: { token: string; until: number } | null = null, prompt = ''
// After the wrong account, the next press lets the student choose again.
const forget = () => { held = null; prompt = 'select_account' }
const refused = 'Google did not give access. Your school may block it. Paste the plan instead.'
/** Asks Google for leave to open files the student picks. Opens Google's own window the first time. */
const token = () => held && held.until > Date.now() ? Promise.resolve(held.token) : new Promise<string>((done, fail) => {
  win.google!.accounts.oauth2.initTokenClient({
    client_id: CLIENT, scope: SCOPE, prompt,
    callback: (r) => { if (!r.access_token) return fail(new Error(refused)); prompt = ''; held = { token: r.access_token, until: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 }; done(r.access_token) },
    error_callback: (e) => fail(new Error(e.type === 'popup_failed_to_open' ? 'Your browser stopped Google’s window. Allow pop-ups for Semita and try again.' : e.type === 'popup_closed' ? 'Google’s window was closed. Press Read from Google again, or paste the plan if your school blocks it.' : refused)),
  }).requestAccessToken()
})

/** Google's own window with this one file in it. The student presses Select, and from then on Semita may read it. */
const pick = (file: GFile, t: string) => new Promise<void>((done, fail) => {
  const { picker } = win.google!, view = new picker.DocsView(); view.setFileIds(file.id); view.setMode(picker.DocsViewMode.LIST)
  new picker.PickerBuilder().setAppId(APP).setDeveloperKey(KEY).setOAuthToken(t).addView(view)
    // The name Google gives a window that failed is read from its library. Without this the read would never end.
    .setCallback((d) => { if (d.action === 'picked') done(); else if (d.action === 'cancel') fail(new Error('No file was chosen. Choose the plan in Google’s window, or paste it instead.')); else if (d.action && d.action === picker.Action?.ERROR) fail(away()) })
    .build().setVisible(true)
})

/** null: Google says this file is not one the student has picked for Semita yet. */
async function get<T>(url: string, t: string): Promise<T | null> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(30_000) }).catch(() => { throw new Error('Google did not answer. Check your connection and try again.') })
  if (res.status === 403 || res.status === 404) return null
  if (res.status === 401) { held = null; throw new Error('Google’s permission ran out. Press Read from Google again.') }
  if (!res.ok) throw new Error('Google could not open the file. Paste the plan instead.')
  return res.json().catch(() => { throw new Error('Google did not answer. Check your connection and try again.') })
}

/** `tab`: the sheet's tab this text is from, when there are several. */
export type Piece = { text: string; tab?: string }
type Sheets = { sheets?: { properties?: { sheetId?: number; title?: string; hidden?: boolean; sheetType?: string } }[] }
async function texts(file: GFile, t: string): Promise<Piece[] | null> {
  if (file.kind === 'doc') { const doc = await get<Parameters<typeof docText>[0]>(`https://docs.googleapis.com/v1/documents/${file.id}?includeTabsContent=true`, t); const one = doc && file.tab ? (function find(tabs: Tab[] = []): Tab | undefined { for (const x of tabs) { const hit = x.tabProperties?.tabId === file.tab ? x : find(x.childTabs); if (hit) return hit } })(doc.tabs) : undefined; return doc && [{ text: docText(one ? { tabs: [one] } : doc) }] }
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${file.id}`, book = await get<Sheets>(`${base}?fields=sheets.properties(sheetId,title,hidden,sheetType)`, t)
  if (!book) return null
  // Every tab on show, the one the link opens first: the address bar names whichever tab was open, and the classes may be in another. A tab that is only a chart has no cells to ask for. The tab numbered 0 can come without its number.
  // shortcut: at most 12 tabs are read; read them in pages if a plan ever has more.
  const shown = (book.sheets ?? []).map((s) => s.properties ?? {}).filter((p) => !p.hidden && p.title && (p.sheetType ?? 'GRID') === 'GRID'), linked = (p: { sheetId?: number }) => (p.sheetId ?? 0) === file.gid
  const tabs = [...shown.filter(linked), ...shown.filter((p) => !linked(p))].slice(0, 12)
  if (!tabs.length) return []
  const got = await get<{ valueRanges?: { values?: unknown[][] }[] }>(`${base}/values:batchGet?${tabs.map((p) => `ranges=${encodeURIComponent(`'${p.title!.replace(/'/g, "''")}'`)}`).join('&')}`, t)
  return got && (got.valueRanges ?? []).map((r, i) => ({ text: tsv(r.values ?? []), tab: tabs.length > 1 ? tabs[i].title : undefined })).filter((p) => p.text)
}

/** Google's leave for this hour. Its window opens at most once, so call it from a click, and once for all the files that click reads. */
export const permit = async () => (await warm(), token())
/** A linked plan read again, with the leave `permit` gave. Google's file window never opens. null: the student has to press Read from Google on this one first. */
export const readSaved = (file: GFile, t: string): Promise<Piece[] | null> => texts(file, t)

/** The plan's text: one piece for a document, one for each tab of a sheet. Call it from a click, because Google's window opens. `stale` says the form no longer wants this read. */
export async function readFile(file: GFile, stale = () => false): Promise<Piece[]> {
  await warm()
  const t = await token()
  let found = await texts(file, t)
  if (!found && stale()) return [] // the form has moved on: Google's file window must not open for a link that is gone
  if (!found) { await pick(file, t).catch((e) => { forget(); throw e }); found = await texts(file, t) }
  if (!found) forget()
  if (!found) throw new Error('Google would not open this file for Semita. Check you chose the account that can see it, or paste the plan.')
  if (!found.some((x) => x.text.trim())) throw new Error('The file is empty. Check the link, or paste the plan.')
  return found
}
