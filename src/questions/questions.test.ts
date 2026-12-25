import { expect, test } from 'vitest'
import { drillTopics } from '../drills'
import { keyOf, maps } from '../topics'

const files = import.meta.glob<string>('./*.json', { eager: true, query: '?raw', import: 'default' })
const KEYS = ['id', 'topic', 'ask', 'choices', 'right', 'answer', 'why', 'src', 'ref', 'url', 'edited']
const SOURCES = ['nysed', 'qcaa', 'uwg', 'ontario', 'uvic', 'openintro', 'ai']
const unitOf = new Map(Object.entries(maps).flatMap(([course, units]) =>
  units!.flatMap((u) => u.topics.map((t) => [keyOf(course, t.n), `${course}-${u.n}`.toLowerCase()] as const))))
const text = (v: unknown) => typeof v === 'string' && v.trim() !== ''
const norm = (v: unknown) => String(v).replace(/\s+/g, ' ').trim().toLowerCase()

function faults(files: Record<string, string>) {
  const bad: string[] = [], ids = new Set<string>(), seen = new Set<string>(), perTopic = new Map<string, number>(), written = new Map<string, boolean>()
  let bytes = 0
  for (const [path, raw] of Object.entries(files)) {
    const file = path.slice(2)
    bytes += new TextEncoder().encode(raw).length
    let items: unknown
    try { items = JSON.parse(raw) } catch (e) { bad.push(`${file}: ${e}`); continue }
    if (!Array.isArray(items) || !items.length) { bad.push(`${file}: not a non-empty array`); continue }
    items.forEach((q: Record<string, unknown>, i) => {
      const fail = (why: string) => bad.push(`${file} ${q?.id ?? `item ${i}`}: ${why}`)
      if (!q || typeof q !== 'object' || Array.isArray(q)) return fail('not an object')
      const unknown = Object.keys(q).filter((k) => !KEYS.includes(k))
      if (unknown.length) fail(`unknown keys ${unknown.join(', ')}`)

      if (!text(q.id)) fail('no id')
      else if (ids.has(q.id as string)) fail('id used twice')
      ids.add(q.id as string)

      const topic = q.topic as string, unit = unitOf.get(topic)
      if (!unit) fail(`no topic "${topic}"`)
      else if (file !== `${unit}.json`) fail(`topic "${topic}" belongs in ${unit}.json`)
      if (drillTopics.includes(topic)) fail(`topic "${topic}" already has a drill`)
      perTopic.set(topic, (perTopic.get(topic) ?? 0) + 1)
      if (perTopic.get(topic) === 7) fail(`more than 6 questions for "${topic}"`)

      const { choices, right } = q
      const ai = q.src === 'ai'
      if (written.has(topic) && written.get(topic) !== ai) fail(`topic "${topic}" mixes copied and AI-written questions`)
      written.set(topic, ai)
      if (ai) {
        if (!Array.isArray(choices) || choices.length !== 4) fail('an AI question has exactly 4 choices')
        if (!text(q.why)) fail('an AI question needs a why')
        if (q.ref !== '') fail('an AI question has an empty ref')
        if ('url' in q) fail('an AI question has no url')
        if ('edited' in q) fail('an AI question is never marked edited')
      }
      if ('choices' in q) {
        if (!Array.isArray(choices) || choices.length < 4 || choices.length > 5 || !choices.every(text) || new Set(choices.map((c: string) => c.trim())).size !== choices.length) fail('choices must be 4 or 5 different non-empty strings')
        else if (!Number.isInteger(right) || (right as number) < 0 || (right as number) >= choices.length) fail(`right is ${JSON.stringify(right)}, not an index of choices`)
        if ('answer' in q) fail('has both choices and answer')
      } else {
        if (!text(q.answer)) fail('needs choices or a non-empty answer')
        if ('right' in q) fail('right without choices')
      }

      for (const k of ai ? ['ask'] : ['ask', 'ref', 'url']) if (!text(q[k])) fail(`${k} is empty`)
      if (!ai && !String(q.url).startsWith('https://')) fail('url is not https')
      if (!SOURCES.includes(q.src as string)) fail(`unknown src "${q.src}"`)
      if ('why' in q && !text(q.why)) fail('why is empty')
      if ('edited' in q && q.edited !== true) fail('edited may only be true')
      if (q.src === 'nysed' && 'edited' in q) fail('nysed questions are never edited')

      // Choices in any order: a shuffled copy is still the same question.
      const same = JSON.stringify([norm(q.ask), Array.isArray(choices) ? choices.map(norm).sort() : []])
      if (seen.has(same)) fail('same ask and choices as an earlier item')
      seen.add(same)
    })
  }
  if (bytes >= 800_000) bad.push(`all files: ${bytes} bytes, limit 800000`)
  return bad
}

test('question files', () => {
  expect(Object.keys(files).length, 'no question files').toBeGreaterThan(0)
  expect(faults(files)).toEqual([])
})

test('an AI-written question has its own rules, and shares no topic with copied ones', () => {
  const topic = [...unitOf.keys()].find((k) => k.startsWith('Chemistry ') && !drillTopics.includes(k))!
  const ai = { id: 'ai-1', topic, ask: 'Made up?', choices: ['a', 'b', 'c', 'd'], right: 0, why: 'Because.', src: 'ai', ref: '' }
  const copy = { ...ai, id: 'uwg-1', ask: 'Copied?', src: 'uwg', ref: 'x', url: 'https://example.org' }
  const found = (...items: object[]) => faults({ [`./${unitOf.get(topic)}.json`]: JSON.stringify(items) }).join('; ')
  expect(found(ai)).toBe('')
  expect(found({ ...ai, choices: ['a', 'b', 'c', 'd', 'e'] })).toContain('exactly 4')
  expect(found({ ...ai, choices: undefined, right: undefined, answer: 'a' })).toContain('exactly 4')
  expect(found({ ...ai, why: undefined })).toContain('needs a why')
  expect(found({ ...ai, ref: 'x' })).toContain('empty ref')
  expect(found({ ...ai, url: 'https://example.org' })).toContain('no url')
  expect(found(ai, copy)).toContain('mixes copied and AI-written')
  expect(found(copy, ai)).toContain('mixes copied and AI-written')
})
