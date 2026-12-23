import { expect, test, vi } from 'vitest'
import { supabaseNet } from './cloud'
import auth from './auth.ts?raw'

// The names the app sends must be names the migrations allow. Supabase refuses a column that is not granted.
const sql = Object.values(import.meta.glob('../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).join('\n')

const sent = vi.hoisted(() => ({ select: [] as string[], insert: [] as string[], update: [] as string[], eq: [] as string[], table: '' }))
vi.mock('./auth', () => {
  const q: Record<string, unknown> = {
    select: (columns: string) => { sent.select.push(...columns.split(', ')); return q },
    insert: (v: object) => { sent.insert.push(...Object.keys(v)); return q },
    update: (v: object) => { sent.update.push(...Object.keys(v)); return q },
    eq: (k: string) => { sent.eq.push(k); return q },
    retry: () => q,
    abortSignal: async () => ({ status: 200, data: [{ rev: 1, data: {}, updated_at: '2027-01-01T00:00:00Z' }], error: null }),
  }
  return { client: async () => ({ from: (t: string) => { sent.table = t; return q } }) }
})

const columns = [...sql.match(/create table public\.saves \(([\s\S]*?)\n\);/)![1].matchAll(/^ {2}(\w+) /gm)].map((m) => m[1])
const granted = (op: string) => [...sql.matchAll(/^grant (.+) on public\.saves to authenticated;/gm)]
  .flatMap((m) => [...m[1].matchAll(new RegExp(`\\b${op} \\(([^)]*)\\)`, 'g'))].flatMap((g) => g[1].split(', ')))

test('every column the app sends or asks for exists and is granted', async () => {
  await supabaseNet.read('a')
  await supabaseNet.insert('a', {})
  await supabaseNet.update('a', {}, 1)
  expect(sent.table).toBe('saves')
  expect(sql).toMatch(/^grant select[^(]* on public\.saves to authenticated;/m)
  for (const c of [...sent.select, ...sent.eq]) expect(columns, c).toContain(c)
  expect(granted('insert')).toEqual(expect.arrayContaining(sent.insert))
  expect(granted('update')).toEqual(expect.arrayContaining(sent.update))
  expect([sent.insert, sent.update]).toEqual([['user_id', 'data'], ['data', 'rev']])
})

test('the daily count of plan reads exists, is only for signed-in students, and nobody can write it directly', async () => {
  const { default: worker } = await import('../worker/index.ts?raw')
  const name = worker.match(/\/rpc\/(\w+)`/)![1]
  expect(sql).toContain(`create function public.${name}() returns boolean`)
  expect(sql).toContain(`revoke execute on function public.${name}() from public, anon;`)
  expect(sql).toContain(`grant execute on function public.${name}() to authenticated;`)
  expect(sql).toContain('alter table public.plan_reads enable row level security;')
  expect(sql).not.toMatch(/grant [^;]* on public\.plan_reads/)
})

test('the function that deletes an account exists and may be called', () => {
  const name = auth.match(/\.rpc\('(\w+)'/)![1]
  expect(sql).toContain(`create function public.${name}()`)
  expect(sql).toContain(`grant execute on function public.${name}() to authenticated;`)
})
