import type { Slot, Study, Task } from './types'

export type Recovery = { type: 'missed'; ids: ReadonlySet<string>; now: Slot }
export type CatchUpTask = Task & Pick<Study, 'id' | 'title' | 'course' | 'dur'>
