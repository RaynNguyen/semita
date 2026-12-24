import type { Card } from 'ts-fsrs'
import type { Course, Session } from '../data'

export type Task = { due: number; gradeWeight: number; dependentTopics: number }
export type Answer = { correct: boolean; sure: boolean }
export type Study = Session & { mastery?: number; task?: Task; skill?: string; topic?: string; beforeDay?: number; from?: Slot; locked?: true } // topic: like "Chemistry 6.4"; from: where it was before it moved; locked: never moved for the student
export type Change = { type: 'block'; from: number; to: number } | { type: 'deadline'; date: number }
export type Slot = { day: number; start: number }
export type Span = Slot & { dur: number }
export type Event = Span & { title: string; own?: true } // from the student's calendar, or typed by them (own); day may be past this week
export type History = Slot & { done: boolean; id?: string } // id: the session; saves from before Dec 22, 2026 have none
export type RankedSlot = Slot & { hits: number; misses: number; rate: number }
export type Options = {
  minSessionMin?: number
  dayLimitMin?: number
  today?: number
  now?: number // minute of today; nothing is placed before it
  blocked?: readonly number[]
  history?: readonly History[]
  events?: readonly Span[] // times that are taken but are not study minutes
  window?: readonly [number, number]
}
export type Move = { id: string; fromDay: number; toDay: number; reason: string }
export type Result = { plan: Study[]; moved: Move[]; warnings: string[] }
export type Skill = { skill: string; course: Course; mastery: number; card: Card }

export type Template = 'se' | 'z' | 'binomial'
export type Choice = { value: number; mean?: number } & (
  | { correct: true; misconceptionId: null; rule: null }
  | { correct: false; misconceptionId: string; rule: string }
)
export type Question = { template: Template; prompt: string; choices: Choice[] }
export type Diagnosis = Pick<Choice, 'misconceptionId' | 'rule'> & { distance: number }
export type Pretest = Study & { beforeDay: number; questions: Question[] }
