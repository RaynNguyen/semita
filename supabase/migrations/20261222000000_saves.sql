-- One row per student: the same checked save the app keeps in the browser.
create table public.saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1000000),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

create policy "read own save" on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own save" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own save" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own save" on public.saves for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.saves from anon, authenticated;
grant select, delete on public.saves to authenticated;
grant insert (data), update (data, rev) on public.saves to authenticated;

-- A save must follow the one it was based on, so an old device can never write over a newer week unnoticed.
create function public.saves_step() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.rev is distinct from old.rev + 1 then raise exception 'stale save' using errcode = '40001'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger saves_step before update on public.saves for each row execute function public.saves_step();
revoke execute on function public.saves_step() from public, anon, authenticated;

-- Removes the login of whoever calls it. The save goes with it.
create function public.delete_my_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
