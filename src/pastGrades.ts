import type { Past } from './school'

/** A hidden past course is saved in `picks` under this name, which no other reader looks up. */
export const pastKey = (course: string) => 'past/' + course
export type Year = { year: number | null; columns: string[]; rows: { course: string; cells: string[] }[] }

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** `date` is "MM/YYYY", or a term heading like "S1" that names no year. A school year runs August to July. */
function when(date = '') {
  const m = /^(\d\d?)\/(\d{4})$/.exec(date), month = Number(m?.[1])
  return month >= 1 && month <= 12
    ? { year: Number(m![2]) - (month < 8 ? 1 : 0), column: `${months[month - 1]} ${m![2]}`, order: Number(m![2]) * 12 + month }
    : { year: null, column: date || 'Grade', order: 0 } // terms keep the school's order
}

/** Past grades as one table per school year, newest first, then one for those with no year. */
export function pastTable(history: readonly Past[], picks: Record<string, string> = {}) {
  const hidden = new Set<string>(), found = new Map<number | null, (ReturnType<typeof when> & Past)[]>()
  for (const h of history) {
    if (Object.hasOwn(picks, pastKey(h.course))) { hidden.add(h.course); continue }
    const x = { ...h, ...when(h.date) }
    found.set(x.year, [...found.get(x.year) ?? [], x])
  }
  const years = [...found].sort(([a], [b]) => (b ?? 0) - (a ?? 0)).map(([year, list]): Year => {
    const columns = [...new Set([...list].sort((a, b) => a.order - b.order).map((x) => x.column))]
    const courses = [...new Set(list.map((x) => x.course))]
    return { year, columns, rows: courses.map((course) => ({ course, cells: columns.map((c) => list.filter((x) => x.course === course && x.column === c).map((x) => x.grade).filter(Boolean).join(', ')) })) }
  })
  return { years, hidden: [...hidden] }
}
