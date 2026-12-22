/** One question from the student's own private file. stem, choices and explain are HTML. */
export type Item = { id: string; skill: string; stem: string; choices: string[]; answer: string; explain: string; source: string; note: string }
type Me = { exam: string; noSchool: [string, string][]; skills: string[]; items: Item[] }
declare const __ME__: Me | null
/** A student's own private file (see docs/PRIVATE-COPY.md), or null on the website. */
export const ME = __ME__
