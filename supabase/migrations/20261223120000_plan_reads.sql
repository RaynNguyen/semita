-- How many class plans a student has read today, so one student cannot use up the free AI for everyone.
create table public.plan_reads (
  user_id uuid primary key references auth.users (id) on delete cascade,
  day date not null,
  n integer not null
);
alter table public.plan_reads enable row level security;
revoke all on public.plan_reads from anon, authenticated;

-- Counts one read for whoever calls it. False when today's 20 are used.
create function public.count_plan_read() returns boolean language sql security definer set search_path = '' as $$
  insert into public.plan_reads as r (user_id, day, n) values ((select auth.uid()), (now() at time zone 'utc')::date, 1)
  on conflict (user_id) do update set day = excluded.day, n = case when r.day = excluded.day then least(r.n, 20) + 1 else 1 end
  returning n <= 20;
$$;
revoke execute on function public.count_plan_read() from public, anon;
grant execute on function public.count_plan_read() to authenticated;
