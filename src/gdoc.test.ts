import { expect, test, vi } from 'vitest'

vi.stubEnv('VITE_GOOGLE_KEY', 'test-key')
vi.stubEnv('VITE_GOOGLE_CLIENT', '123456789012-abc.apps.googleusercontent.com')
const { docText, fileOf, readSaved, tsv } = await import('./gdoc')
import { readPlan } from './plans'

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'

test('only a Google Doc or Sheet link is a file', () => {
  expect(fileOf(`https://docs.google.com/document/d/${ID}/edit?tab=t.0`)).toEqual({ kind: 'doc', id: ID })
  expect(fileOf(`https://docs.google.com/document/d/${ID}/edit?tab=t.abc12#heading=h.1`)).toEqual({ kind: 'doc', id: ID, tab: 't.abc12' })
  expect(fileOf(` https://docs.google.com/spreadsheets/u/1/d/${ID}/edit?gid=42#gid=1119 `)).toEqual({ kind: 'sheet', id: ID, gid: 1119 })
  expect(fileOf(`https://docs.google.com/spreadsheets/d/${ID}`)).toEqual({ kind: 'sheet', id: ID })
  for (const no of ['', 'docs.google.com', `http://docs.google.com/document/d/${ID}`, `https://docs.google.com.evil.example/document/d/${ID}`, `https://drive.google.com/file/d/${ID}/view`, `https://docs.google.com/presentation/d/${ID}`, 'https://docs.google.com/document/d/short'])
    expect(fileOf(no), no).toBeNull()
})

test('sheet rows read like a pasted sheet', () => {
  const rows = [['Lesson', 'Date', 'Class', 'Homework'], [1, 'Mar 1', 'Poems', 'Read "poem 3"\nAnnotate it'], [2, 'Mar 3', 'Poem quiz', null], [3, 'Mar 8', 'Drama', 'n/a']]
  const text = tsv(rows)
  expect(text.split('\n')[1]).toBe('1\tMar 1\tPoems\t"Read ""poem 3""')
  const plan = readPlan(text)!
  expect(plan.days.map((d) => d.lines)).toEqual([['Class: Poems', 'HW: Read "poem 3"', 'HW: Annotate it'], ['Class: Poem quiz'], ['Class: Drama']])
})

test('a document gives every tab, with date chips and tables', () => {
  const p = (...parts: (string | { date: string })[]) => ({ paragraph: { elements: parts.map((x) => typeof x === 'string' ? { textRun: { content: x } } : { dateElement: { dateElementProperties: { displayText: x.date } } }) } })
  const doc = {
    tabs: [
      { documentTab: { body: { content: [{ sectionBreak: {} }, p('Literature\n'), p({ date: 'Mar 1' }, ': Poems\n'), p('Read poem 3\n')] } }, childTabs: [{ documentTab: { body: { content: [p('Mar 3: Poem quiz\n')] } } }] },
      { documentTab: { body: { content: [{ table: { tableRows: [{ tableCells: [{ content: [p('Mar 8\n')] }, { content: [p('Drama\n'), p('Bring the play\n')] }] }] } }] } } },
    ],
  }
  const text = docText(doc as never)
  expect(text).toBe('Literature\nMar 1: Poems\nRead poem 3\n\nMar 3: Poem quiz\n\nMar 8\t"Drama\nBring the play"\n')
  expect(readPlan('Mar 1: Poems\nRead poem 3\nMar 3: Poem quiz\n')!.days.length).toBe(2)
  expect(docText({ body: { content: [p('Old kind of answer\n')] } })).toBe('Old kind of answer\n')
  expect(docText({})).toBe('')
  // Shift+Enter in a document is a line of its own, and a quote inside a cell stays as typed.
  expect(docText({ body: { content: [p('Mar 1: Poems\u000bHW: read "Ode"\n'), { table: { tableRows: [{ tableCells: [{ content: [p('Read "Ode"\n')] }, { content: [p('a\u000bb\n')] }] }] } }] } } as never)).toBe('Mar 1: Poems\nHW: read "Ode"\nRead "Ode"\t"a\nb"\n')
})

const item = (text: string, bullet = false) => ({ paragraph: { ...(bullet && { bullet: { listId: 'kix.1' } }), elements: [{ textRun: { content: text } }] } })
test('a Docs table reads as a sheet does: a second line in a date cell and a typed lesson number cost no row', () => {
  const row = (...cells: [string, boolean?][][]) => ({ tableCells: cells.map((c) => ({ content: c.map(([t, b]) => item(t + '\n', b)) })) })
  const doc = { body: { content: [{ table: { tableRows: [
    row([['Lesson']], [['Date']], [['Homework']], [['Due']]),
    row([['1', true]], [['Mar 3']], [['Read poem 3']], [['Lesson 3']]),
    row([['2', true]], [['Mar 8'], ['Assembly A', true]], [['Essay draft']], [['n/a']]),
    row([['3', true]], [['Mar 10']], [['Poem quiz']], [['n/a']]),
    row([['4', true]], [['Mar 12']], [['Drama']], [['n/a']]),
  ] } }] } }
  expect(readPlan(docText(doc as never))!.days.map((d) => d.lines)).toEqual([['HW: Read poem 3 (due 3/10)'], ['HW: Essay draft'], ['HW: Poem quiz'], ['HW: Drama']])
})
test('a list item in a Doc reads as a plain line, with no mark', () => {
  expect(docText({ body: { content: [item('Mar 1: Poems\n'), item('Read poem 3\n', true), item('Pair work\n', true)] } } as never)).toBe('Mar 1: Poems\nRead poem 3\nPair work\n')
})
test('a copy built without Google’s key or its client name treats no link as a file', async () => {
  for (const [key, client] of [['', '123456789012-abc.apps.googleusercontent.com'], ['test-key', '']]) {
    vi.resetModules()
    vi.stubEnv('VITE_GOOGLE_KEY', key)
    vi.stubEnv('VITE_GOOGLE_CLIENT', client)
    expect((await import('./gdoc')).fileOf(`https://docs.google.com/document/d/${ID}/edit`), `key “${key}”, client “${client}”`).toBeNull()
  }
})

test('a saved file is read without Google’s file window, and says null when it needs it', async () => {
  const answers = [403, 200], asked: string[] = []
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); const status = answers.shift()!; return { status, ok: status === 200, json: async () => ({ body: { content: [item('Mar 1: Poems\n')] } }) } })
  expect(await readSaved({ kind: 'doc', id: ID }, 't')).toBeNull()
  expect(await readSaved({ kind: 'doc', id: ID }, 't')).toEqual([{ text: 'Mar 1: Poems\n' }])
  expect(asked).toHaveLength(2) // no script or window of Google's is loaded here: there is no page to load it in
  vi.unstubAllGlobals()
})
