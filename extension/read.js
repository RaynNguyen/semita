// Runs on a school page the student connected. Everything is asked for from the page's own site, with the login the student already has.
(async () => {
  if (globalThis.semitaReading || window.top !== window) return
  globalThis.semitaReading = true
  const P = globalThis.SemitaParse, kind = P.kind(document, location)
  if (!kind) return
  const MINUTES = 30, GAP = 500, MATERIAL_PAGES = 25
  const get = async (key) => (await chrome.storage.local.get(key))[key]
  const started = Date.now()
  // A student can disconnect while this is still reading. Nothing may come back after that.
  const put = async (patch) => { if (!((await get('left')) >= started)) await chrome.storage.local.set({ [kind]: { ...(await get(kind)), ...patch, site: location.origin } }) }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  class SignedOut extends Error {}
  class Refused extends Error {}
  async function page(path) {
    const res = await fetch(path, { credentials: 'same-origin', headers: { accept: 'text/html' } })
    if (res.status === 401) throw new SignedOut()
    if (!res.ok) throw new Refused(`The school site answered ${res.status}.`)
    const html = await res.text(), doc = new DOMParser().parseFromString(html, 'text/html')
    if (P.signedOut(doc)) throw new SignedOut()
    return { html, doc }
  }
  // Tells two students on one computer apart, without giving Semita a number to save.
  const mark = async (id) => id ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kind + id)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('') : ''
  const changed = (what) => { throw new Error(`${what} looks different from what Semita knows.`) }

  // A page that lost everything it had was changed by the school, not emptied. Taking it would remove homework.
  const emptied = (old, who, courses, work) => old?.who === who && (old.courses?.length && !courses.length || old.work?.length && !work.length && old.courses.map((c) => c.name).join() === courses.map((c) => c.name).join())

  async function powerschool() {
    const home = P.powerSchoolHome((await page('/guardian/home.html')).doc) ?? changed('The grades page')
    const missed = [], work = []
    let history = []
    const who = await mark(home.who) || changed('The grades page')
    for (const c of home.courses) {
      if (!c.page) continue
      try {
        const href = new URL(c.page, location.origin + '/guardian/').href
        await wait(GAP)
        const ids = P.powerSchoolIds((await page(href)).html, href) ?? changed(c.name)
        const year = (n) => { const d = new Date(); return `${d.getFullYear() + n}-${d.getMonth() + 1}-1` } // schools start their year in different months
        // The server refuses this without the page's own address, which only a script on the page sends.
        const res = await fetch('/ws/xte/assignment/lookup?_=' + Date.now(), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json;charset=UTF-8' }, body: JSON.stringify({ section_ids: [ids.section], student_ids: [ids.student], start_date: year(-1), end_date: year(1) }) })
        if (!res.ok) throw new Error(String(res.status))
        work.push(...P.powerSchoolWork(await res.json(), c.name) ?? changed(c.name))
      } catch (e) { if (e instanceof SignedOut) throw e; missed.push(c.name) }
    }
    try { await wait(GAP); history = P.powerSchoolHistory((await page('/guardian/termgrades.html')).doc) ?? changed('Grade history') } catch (e) { if (e instanceof SignedOut) throw e; missed.push('Grade history') }
    const old = await get(kind)
    // What could not be read keeps its last good copy, unless another student is signed in now.
    const same = old?.who === who
    if (same) {
      work.push(...(old.work ?? []).filter((w) => missed.includes(w.course)))
      if (missed.includes('Grade history')) history = old.history ?? []
    }
    if (emptied(old, who, home.courses, work)) changed('The grades page')
    await put({ who, name: home.who, courses: home.courses.map(({ page: _, ...c }) => c), work, history, missed, state: 'ok', at: Date.now(), error: '' })
  }

  async function schoology(fresh) {
    const old = await get(kind)
    if (fresh) {
      const me = await mark(P.schoologyUser(document))
      if (me === old.who) await materialsOf(old, old.materials ?? {})
      if (!me || me === old.who) return // a page that does not say who is signed in waits for the next one
    }
    const main = P.schoologyGrades((await page('/grades/grades')).doc, old?.dayFirst) ?? changed('The grades page')
    main.who = await mark(main.who) || changed('The grades page')
    if (emptied(old, main.who, main.courses, main.work)) changed('The grades page')
    const materials = old?.who === main.who ? Object.fromEntries(Object.entries(old.materials ?? {}).filter(([id]) => main.courses.some((c) => c.id === id))) : {}
    await put({ ...main, materials, missed: [], state: 'ok', at: Date.now(), error: '' })
    await materialsOf(main, materials)
  }
  // Materials take many pages and the student moves on, so each course is kept as it is read, once a day, and the next page they open goes on with the rest.
  async function materialsOf(main, materials) {
    let left = MATERIAL_PAGES
    for (const c of main.courses.filter((c) => c.id && !(Date.now() - materials[c.id]?.at < 864e5)).sort((a, b) => (materials[a.id]?.at ?? 0) - (materials[b.id]?.at ?? 0))) {
      if (left <= 0) break
      const items = [], queue = [''], seen = new Set(), began = left
      while (queue.length && left > 0) {
        const f = queue.shift()
        if (seen.has(f)) continue
        seen.add(f); left--; await wait(GAP)
        try {
          const found = P.schoologyMaterials((await page(`/course/${c.id}/materials${f && '?f=' + f}`)).doc, c.name)
          items.push(...found.items); queue.push(...found.folders)
        } catch (e) { if (!(e instanceof Refused)) throw e; items.push(...materials[c.id]?.items ?? []); break } // one closed course does not stop the rest
      }
      // Cut short: wait for a full turn, unless this was one. A course that never fits keeps its first 25 pages.
      if (queue.length && left <= 0 && began < MATERIAL_PAGES) break
      materials[c.id] = { at: Date.now(), items }
      await put({ materials })
    }
  }

  // Several tabs of one school site share this lock, so only the first of them reads.
  await navigator.locks.request('semita-read', { ifAvailable: true }, async (lock) => {
  if (!lock) return
  const last = await get(kind)
  if (P.signedOut(document)) return last && put({ state: 'signedOut' })
  const fresh = last?.state === 'ok' && last.site === location.origin && Date.now() - last.at < MINUTES * 60_000 && !(await get('force'))
  if (fresh && kind === 'powerschool') return
  if (last?.state === 'error' && last.site === location.origin && Date.now() - last.tried < 10 * 60_000 && !(await get('force'))) return
  await chrome.storage.local.remove('force')
  try { await (kind === 'powerschool' ? powerschool() : schoology(fresh)) } catch (e) {
    await put(e instanceof SignedOut ? { state: 'signedOut' } : { state: 'error', tried: Date.now(), error: e instanceof Error ? e.message : String(e) })
  }
  })
})().finally(() => { globalThis.semitaReading = false })
