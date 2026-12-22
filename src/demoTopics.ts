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
  ]),
}
