// CONTRACT, owned by db-save. Bodies are stubs; names and types are fixed.
export type SaveState =
  | { at: 'loading' | 'saving' | 'saved' }
  | { at: 'offline' | 'signed-out'; unsent: boolean } // signed-out: the login ran out
  | { at: 'error'; message: string }
  | { at: 'conflict'; theirs: Date } // another device saved a different week
export const useSaveState = (): SaveState => ({ at: 'saved' })
/** Reads the newest save, then rolls the week, then sends every change. Runs once, when a signed-in page opens. */
export async function startCloud(): Promise<void> {}
/** Sends anything unsent now. Throws if it could not. */
export async function flush(): Promise<void> {}
/** Ends a conflict. The week not chosen is downloaded as a backup file first. */
export async function choose(_keep: 'this device' | 'other device'): Promise<void> {}
