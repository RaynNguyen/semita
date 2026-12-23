// Turns school pages into plain records. Reads only: no page is changed and no password field is ever looked at.
globalThis.SemitaParse = (() => {
  const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const without = (el, drop) => { if (!el) return ''; const c = el.cloneNode(true); c.querySelectorAll(drop).forEach((x) => x.remove()); return text(c) }
  const hidden = '.visually-hidden, .screen_readers_only'
  const grade = (s) => (/^(—|-|--|n\/a|\[ i \]|)$/i.test(s) ? '' : s)
  const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : '' }
  const clock = (h, m, half) => `${String((h % 12) + (/p/i.test(half) ? 12 : 0)).padStart(2, '0')}:${m}`

  /** Schoology prints 9/10/26 the way the school writes dates. A day above 12 anywhere on the page settles which part is the month; without one, `before` is what an earlier read found. */
  function dates(list, before) {
    const parts = list.map((s) => /(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})(?:\s+(\d{1,2}):(\d\d)\s*([ap]m))?/i.exec(s))
    const day = parts.some((p) => p && +p[1] > 12), month = parts.some((p) => p && +p[2] > 12)
    const dayFirst = day === month ? !!before : day
    return { dayFirst, list: parts.map((p) => {
      if (!p) return {}
      const y = +p[3] < 100 ? 2000 + +p[3] : +p[3]
      const due = dayFirst ? iso(y, +p[2], +p[1]) : iso(y, +p[1], +p[2])
      return due ? { due, ...(p[4] && { time: clock(+p[4], p[5], p[6]) }) } : {}
    }) }
  }
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
  function longDate(s) {
    const p = /\b(?:(\d{1,2})\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(?:(\d{1,2}),?\s+)?(\d{4})(?:\D{1,5}(\d{1,2}):(\d\d)\s*([ap]m))?/i.exec(s)
    const due = p && iso(+p[4], months.indexOf(p[2].toLowerCase()) + 1, +(p[3] ?? p[1]))
    return due ? { due, ...(p[5] && { time: clock(+p[5], p[6], p[7]) }) } : {}
  }

  /** A login box and no grades: some signed-in pages have a password box too. */
  const signedOut = (doc) => !!doc.querySelector('input[type="password"], input[name="account"], form[action*="login"]') && !doc.querySelector('tr[id^="ccid_"], li.s-grades-course-item')
  /** Which school site a page belongs to, or null. */
  function kind(doc, loc) {
    if (/^\/(guardian|public)\//.test(loc.pathname) && (doc.querySelector('#userName, tr[id^="ccid_"], #nav-main, input[name="account"]') || /PowerSchool/i.test(doc.title + text(doc.querySelector('footer, #footer'))))) return 'powerschool'
    if (/(^|\.)schoology\.com$/.test(loc.hostname) || /"default_domain":"app\.schoology\.com"/.test(doc.documentElement.innerHTML)) return 'schoology'
    return null
  }

  const schoologyUser = (doc) => /"user":\{"uid":"?(\d+)/.exec(doc.documentElement.innerHTML)?.[1] ?? ''
  /** The name beside that number, inside text that is itself in quotes: \"uid\":101,\"name\":\"Ann\". */
  function schoologyName(doc) {
    const id = schoologyUser(doc)
    const name = id && new RegExp(`uid\\\\*":\\\\*"?${id}\\\\*"?,\\\\*"name\\\\*":\\\\*"([^"]*)"`).exec(doc.documentElement.innerHTML)?.[1]
    return (name || '').replace(/\\+u([\da-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\/g, '')
  }
  function schoologyGrades(doc, dayFirst) {
    const list = [...doc.querySelectorAll('li.s-grades-course-item')]
    if (!list.length && !doc.querySelector('[class*="s-grades"], #main-content-wrapper')) return null
    const who = schoologyUser(doc)
    const work = []
    const courses = list.map((li) => {
      const id = li.querySelector('[id^="s-js-gradebook-course-"]')?.id.match(/\d+$/)?.[0] ?? ''
      const name = without(li.querySelector('.gradebook-course-title a'), hidden)
      const groups = Object.fromEntries([...li.querySelectorAll('tr.category-row')].map((r) => [r.dataset.id, without(r.querySelector('.title-column'), hidden + ', .percentage-contrib')]))
      for (const r of li.querySelectorAll('tr.item-row')) {
        const link = r.querySelector('.title-column a')
        work.push({ id: 's' + (r.dataset.id ?? '').replace(/\D+/g, ''), title: without(link ?? r.querySelector('.title-column .title'), hidden), course: name, link: link?.getAttribute('href') ?? '', when: without(r.querySelector('.due-date'), hidden), score: grade(without(r.querySelector('.grade-column'), hidden)), group: groups[r.dataset.parentId] ?? '' })
      }
      return { id, name, grade: grade(without(li.querySelector('tr.course-row td.grade-column'), hidden)) }
    }).filter((c) => c.name)
    const when = dates(work.map((w) => w.when), dayFirst)
    return { who, name: schoologyName(doc), courses, dayFirst: when.dayFirst, work: work.map(({ when: _, ...w }, i) => ({ ...w, ...when.list[i] })).filter((w) => w.title && w.id !== 's') }
  }

  function schoologyMaterials(doc, course) {
    const items = [], folders = []
    for (const tr of doc.querySelectorAll('tr.dr')) {
      const folder = tr.querySelector('.folder-title a')
      if (folder) { const f = /[?&]f=(\d+)/.exec(folder.getAttribute('href') ?? '')?.[1]; if (f) folders.push(f); continue }
      const a = tr.querySelector('.item-title a, .attachments-link a, a.gen-post-link, a[href]')
      const title = without(a, hidden), href = a?.getAttribute('href') ?? ''
      if (!title) continue
      // Only the line under the title says when it is due. A name or a teacher's description can hold any date, and "Due to...".
      const type = /\btype-(\w+)/.exec(tr.className)?.[1] ?? '', id = /\/(?:assignment|assessment)\/(\d+)/.exec(href)?.[1]
      items.push({ id: id ? 's' + id : 'm' + tr.id.replace(/\D+/g, ''), title, course, link: href, type, ...longDate(/\bdue\b(.*)/i.exec(text(tr.querySelector('.item-subtitle')))?.[1] ?? '') })
    }
    return { items, folders }
  }

  function powerSchoolHome(doc) {
    const rows = [...doc.querySelectorAll('tr[id^="ccid_"]')]
    if (!rows.length && !doc.querySelector('#quickLookup, table.grid, table.linkDescList')) return null
    // The heading above the rows says which column is which term, and every school has its own terms.
    const head = [...doc.querySelectorAll('tr')].map((r) => [...r.children].filter((c) => c.tagName === 'TH').map(text)).find((h) => h.includes('Course')) ?? []
    const terms = head.slice(head.indexOf('Course') + 1)
    return {
      who: doc.querySelector('#userName')?.title || text(doc.querySelector('#firstlast')),
      courses: rows.map((r) => {
        const cells = [...r.children], at = cells.findIndex((c) => c.getAttribute('align') === 'left'), cell = cells[at]
        if (!cell) return null
        const mail = cell.querySelector('a[href^="mailto:"]')
        const teacher = (cell.querySelector('a[title^="Details about"]')?.title ?? '').replace(/^Details about\s*/, '') || text(mail).replace(/^Email\s*/, '')
        const out = { id: r.id.slice(5), name: '', teacher, email: (mail?.getAttribute('href') ?? '').slice(7).split('?')[0], room: /Rm:\s*(.+)$/.exec(text(cell))?.[1]?.trim() ?? '', period: text(cells[0]), terms: [], absences: '', tardies: '', page: '' }
        for (const n of cell.childNodes) { if (n.nodeType !== 3) break; out.name += n.textContent }
        out.name = out.name.replace(/\s+/g, ' ').trim()
        cells.slice(at + 1).forEach((c, i) => {
          const name = terms[i]
          if (/^absences$/i.test(name)) out.absences = text(c)
          else if (/^tardies$/i.test(name)) out.tardies = text(c)
          else if (name) { const g = grade(text(c)); if (g) out.terms.push({ term: name, grade: g.replace(/^([A-F][+-]?)\s*(?=\d)/, '$1 ') }) }
          out.page ||= c.querySelector('a[href*="scores.html"]')?.getAttribute('href') ?? ''
        })
        return out.name ? out : null
      }).filter(Boolean),
    }
  }

  /** The numbers PowerSchool's own score page uses to ask for its assignments. */
  function powerSchoolIds(html, href) {
    const student = /studentFRN["']?\s*[:=]\s*["']?\d{3}(\d+)/i.exec(html)?.[1]
    const section = /data-sectionid=["'](\d+)/i.exec(html)?.[1] ?? /[?&]frn=\d{3}(\d+)/.exec(href)?.[1]
    return student && section ? { student: +student, section: +section } : null
  }

  function powerSchoolWork(json, course) {
    if (!Array.isArray(json)) return null
    const records = (x) => (Array.isArray(x) ? x.filter((r) => r && typeof r === 'object') : []) // one odd entry must not lose the rest
    return records(json).flatMap((a) => records(a._assignmentsections).map((s) => {
      const r = records(s._assignmentscores)[0] ?? {}
      const flags = ['late', 'missing', 'incomplete', 'absent', 'exempt', 'collected'].filter((f) => r['is' + f])
      const scored = r.actualscoreentered != null && r.actualscoreentered !== '' || r.scorepoints != null
      return {
        id: 'p' + (a.assignmentid ?? a._id), title: typeof s.name === 'string' ? s.name.trim() : '', course,
        ...(/^\d{4}-\d\d-\d\d$/.test(s.duedate) && { due: s.duedate }),
        score: scored ? `${r.scorepoints ?? r.actualscoreentered}/${s.totalpointvalue ?? s.scoreentrypoints ?? '?'}` : '',
        ...(r.scorepercent != null && { percent: r.scorepercent }), ...(r.scorelettergrade && { letter: r.scorelettergrade }),
        group: records(s._assignmentcategoryassociations).find((c) => c.isprimary)?._teachercategory?.name ?? '',
        ...(typeof s.weight === 'number' && { weight: s.weight }), ...(s.iscountedinfinalgrade === false && { counts: false }), ...(flags.length && { flags }),
      }
    })).filter((w) => w.title)
  }

  /** Stored grades. Some schools list one row per finished course with its date, others group them under a heading like Q1. Columns are found by their heading. */
  function powerSchoolHistory(doc) {
    const heads = (r) => [...r.children].filter((c) => c.tagName === 'TH').map((h) => text(h).toLowerCase()), isHead = (h) => h.includes('course') && h.includes('grade')
    const table = [...doc.querySelectorAll('table')].find((t) => [...t.querySelectorAll('tr')].some((r) => isHead(heads(r))))
    if (!table) return null
    let head = [], term = ''
    const out = []
    for (const r of table.querySelectorAll('tr')) {
      const h = heads(r), c = [...r.children].map(text), at = (re) => c[head.findIndex((x) => re.test(x))] ?? ''
      if (isHead(h)) head = h
      else if (h.length === 1 && r.children.length === 1) term = c[0]
      else if (!h.length && c.length >= head.length) out.push({ date: at(/^date/) || term, level: at(/^grade level/), course: at(/^course$/), credit: at(/^(credit earned|hrs$)/).replace(/^0(\.0+)?$/, ''), grade: at(/^grade$/).replace(/\s*\*$/, '') })
    }
    return out.filter((c) => c.course && c.grade)
  }

  return { kind, signedOut, schoologyUser, schoologyGrades, schoologyMaterials, powerSchoolHome, powerSchoolIds, powerSchoolWork, powerSchoolHistory }
})()
