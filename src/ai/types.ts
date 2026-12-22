import type { Course } from '../data'

// The model only reads. Every result is checked by code, shown to the student and applied only after they confirm.
export type EmailChange = {
  kind: 'new' | 'moved' | 'cancelled'
  title: string
  course: Course | null // null: ask the student
  date: string | null // YYYY-MM-DD; null when the email gives no clear date
  quote: string // copied word for word from the email; code rejects it if it is not there
}
export type BusyChange = { type: 'block'; from: number; to: number } | { type: 'deadline'; date: number } // day numbers, 0 = Mon
export type ConceptQuestion = {
  prompt: string
  choices: { k: 'A' | 'B' | 'C' | 'D'; text: string; mistake: string }[] // mistake is '' for the correct one
  correct: 'A' | 'B' | 'C' | 'D'
  quote: string // the line in the notes that supports the answer; checked by code
  by?: 'code' // numbers and answer worked out by code, with the steps in `quote`
}
