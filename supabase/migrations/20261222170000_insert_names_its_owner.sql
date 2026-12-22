-- The app names whose week it is creating, so the "create own save" rule refuses it if the login changed in between.
grant insert (user_id) on public.saves to authenticated;
