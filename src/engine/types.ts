import type { Card } from 'ts-fsrs'
import type { Course, Session } from '../data'

export type Task = { due: number; gradeWeight: number; dependentTopics: number }
export type Answer = { correct: boolean; sure: boolean }
export type Study = Session & { mastery?: number; task?: Task; skill?: string; beforeDay?: number }
export type Change = { type: 'block'; from: number; to: number } | { type: 'deadline'; date: number }
export type Slot = { day: number; start: number }
export type History = Slot & { done: boolean }
export type RankedSlot = Slot & { hits: number; misses: number; rate: number }
export type Options = {
  minSessionMin?: number
  dayLimitMin?: number
  today?: number
  history?: readonly History[]
  window?: readonly [number, number]
}
export type Move = { id: string; fromDay: number; toDay: number; reason: string }
export type Result = { plan: Study[]; moved: Move[]; warnings: string[] }
export type Skill = { skill: string; course: Course; mastery: number; card: Card }
