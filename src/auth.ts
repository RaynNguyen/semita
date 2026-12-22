// CONTRACT, owned by db-login. Bodies are stubs; names and types are fixed.
export type User = { email: string }
/** The project's address and its public key. Both are meant to be public: the table's rules protect the data. */
export const URL = 'https://neggevksaqqfakwhtrcd.supabase.co'
export const KEY = 'sb_publishable_oTwkBlGfIb7e_Y1jXahKVA_ZMHdcnzr'
/** The one Supabase client. Loaded only when needed, so Linh's demo never downloads or contacts it. */
export async function client(): Promise<import('@supabase/supabase-js').SupabaseClient> { throw new Error('Not built yet.') }
/** null: signed out. undefined: not known yet. */
export const useUser = (): User | null | undefined => null
export async function signIn(): Promise<void> {}
/** Saves first; if that fails it throws and stays signed in, unless `anyway`. Then removes this student's week from the device and reloads. */
export async function signOut(_anyway = false): Promise<void> {}
export async function deleteAccount(): Promise<void> {}
