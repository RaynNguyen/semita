import type { Snapshot } from './store'
import { keyOf, topicsOf, type Saved } from './topics'

// Where the made-up student Linh is in her classes: Chemistry is in Unit 5 and Statistics in Unit 4.
const known = (ap: string, until: string, ...more: string[]) => {
  const all = topicsOf(ap).map((t) => t.n)
  return [...all.slice(0, all.indexOf(until) + 1), ...more].map((n): [string, Saved] => [keyOf(ap, n), { known: true }])
}
export const demoTopics: Pick<Snapshot, 'topics' | 'markers'> = {
  markers: { Chemistry: '5.8', Statistics: '4.7' },
  topics: Object.fromEntries([
    ...known('Chemistry', '5.6'), ...known('Statistics', '3.15', '4.2', '4.3'),
    [keyOf('Chemistry', '5.7'), { notes: 'Most reactions happen in more than one step.\nEach step is an elementary reaction.\nAn intermediate is made in one step and used up in a later one.' }],
    [keyOf('Statistics', '4.1'), { notes: 'The mean of many sample means is the population mean.\nStandard error = s/√n, so bigger samples vary less.' }],
  ]),
}

/** Made-up notes to try the questions with. The website has a recorded answer for exactly this text. */
export const sampleNotes: Record<string, string> = {
  'Chemistry 6.4': `Heat capacity and calorimetry
Specific heat capacity is the energy needed to raise 1 gram of a substance by 1 °C.
Water has a high specific heat, so its temperature changes slowly.
q = mcΔT, where m is the mass that changes temperature and ΔT is final minus initial.
A calorimeter is insulated, so the heat lost by a hot metal is gained by the water.
If the water warms up, the reaction released heat, so it is exothermic and its q is negative.`,
}
