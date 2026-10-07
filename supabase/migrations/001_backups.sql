-- Run in your own Supabase project. No public/anonymous access to financial data.
create table if not exists public.ledger_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (coalesce(
    jsonb_typeof(payload) = 'object' and payload ->> 'version' = '1'
    and jsonb_typeof(payload -> 'settings') = 'object'
    and jsonb_typeof(payload -> 'entries') = 'array'
    and jsonb_typeof(payload -> 'shifts') = 'array', false))
    check (octet_length(payload::text) <= 20000000),
  updated_at timestamptz not null default now()
);
alter table public.ledger_backups enable row level security;
revoke all on public.ledger_backups from anon;
grant select, insert, update, delete on public.ledger_backups to authenticated;
create policy "Read own backup" on public.ledger_backups for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own backup" on public.ledger_backups for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own backup" on public.ledger_backups for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own backup" on public.ledger_backups for delete to authenticated using ((select auth.uid()) = user_id);
