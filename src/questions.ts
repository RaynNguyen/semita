import index from './bankIndex.json'
import { drillTopics } from './drills'
import type { Asked } from './topics'

/** Topics that have questions in a file, copied from open sources or written by AI. bank.test.ts keeps the list and src/questions the same. */
export const bankTopics: ReadonlySet<string> = new Set(index)
export const hasQuestions = (key: string) => drillTopics.includes(key) || bankTopics.has(key)

type Item = { topic: string; ask: string; choices?: string[]; right?: number; answer?: string; why?: string; src: string; ref: string }
// Not eager: each unit is its own file in the build, fetched only when it is opened.
const files = import.meta.glob<Item[]>('./questions/*.json', { import: 'default' })

/** The questions of one unit in the shape a save keeps, by topic. An open question has its answer as the only choice. */
export async function loadBank(ap: string, unit: number) {
  const bank: Record<string, Asked[]> = {}
  for (const q of await files[`./questions/${ap.toLowerCase()}-${unit}.json`]?.() ?? []) {
    const choices = (q.choices ?? [q.answer!]).map((text, i) => ({ k: ('ABCDE' as const)[i] as Asked['correct'], text, mistake: '' }))
    ;(bank[q.topic] ??= []).push({ prompt: q.ask, quote: q.why ?? '', choices, correct: choices[q.right ?? 0].k, bank: true, src: q.src, ref: q.ref, ...(!q.choices && { open: true }) })
  }
  return bank
}

const by = (version: string) => `https://creativecommons.org/licenses/${version}/`
const sources: Record<string, ReturnType<typeof creditOf>> = {
  uwg: { text: 'Logan Leslie, Farooq Khan, Martin McPhail, Spencer Slattery, University of West Georgia, University System of Georgia. Changes: text extracted by script; sub/superscripts written as Unicode characters', url: 'https://alg.manifoldapp.org/projects/chem1211-uwg', licence: 'CC BY 4.0', licenceUrl: by('by/4.0') },
  ontario: { text: 'McKeown, Seury, Ahasan and Bernhardt-Walther, Principles of macroeconomic test bank. Changes: typos corrected and "R.O.W." written out in some questions', url: 'https://openlibrary-repo.ecampusontario.ca/jspui/handle/123456789/2158?mode=full', licence: 'CC BY-NC-SA 4.0', licenceUrl: by('by-nc-sa/4.0') },
  uvic: { text: 'Dr. Emma Hutchinson, University of Victoria, Principles of Microeconomics', url: 'https://ecampusontario.pressbooks.pub/uvicmicroeconomics/', licence: 'CC BY 4.0', licenceUrl: by('by/4.0') },
  openintro: { text: 'Derivative of Advanced High School Statistics (OpenIntro), by Leah Dorazio, David Diez, Mine Çetinkaya-Rundel and Christopher D. Barr', url: 'https://github.com/OpenIntroOrg/advanced-high-school-statistics', licence: 'CC BY-SA 3.0', licenceUrl: by('by-sa/3.0') },
}

const places: Record<string, string> = { nysed: 'New York State', uwg: 'University System of Georgia', ontario: 'York University', uvic: 'University of Victoria', openintro: 'OpenIntro' }

/** A file question's label: a copied one's source and place there, or that AI wrote it. Empty for an unknown source. */
export function placeOf({ src = '', ref = '' }: Asked) {
  if (src === 'ai') return 'Written by AI'
  if (!Object.hasOwn(places, src)) return ''
  return `${places[src]}, ${ref.replace(/^(Chapter|Section|Exercise)/, (word) => word.toLowerCase()).replace(/^chapter 0/, 'chapter ')}`
}

/** Who a file question is from, worked out from the two things a save keeps. An AI-written one has nothing to link to. */
export function creditOf({ src = '', ref = '' }: Asked): { text: string; url: string; licence: string; licenceUrl: string } {
  if (src === 'ai') return { text: 'Written by AI (Claude) and checked by a second AI. It can still be wrong.', url: '', licence: '', licenceUrl: '' }
  if (src === 'nysed') { // ref is "June 2026, question 2" for chemistry, "Algebra II, June 2025, question 3" for algebra
    const [, algebra, date] = /^(?:(Algebra I+), )?([^,]*)/.exec(ref)!
    const url = `https://www.nysedregents.org/${algebra ? algebra === 'Algebra II' ? 'algebratwo' : 'algebraone' : 'chemistry'}/`
    return { text: `From the New York State Education Department. Regents Examination in ${algebra ?? 'Physical Setting/Chemistry'} – ${date}. Internet. Available from ${url}; accessed 25, December, 2026.`,
      url, licence: 'Free for education, not for profit', licenceUrl: 'https://www.nysed.gov/terms-of-use' }
  }
  return Object.hasOwn(sources, src) ? sources[src] : { text: '', url: '', licence: '', licenceUrl: '' }
}
