-- Off Day live positions: lock the Realtime channel "offday-live" to signed-in users.
--
-- The app now joins "offday-live" as a PRIVATE channel (config.private = true). Supabase Realtime
-- Authorization then checks these RLS policies on realtime.messages before a socket may listen
-- (select) or send (insert) presence / broadcast on that topic. Anonymous visitors (anon key, no
-- session) and Supabase anonymous sign-ins are refused.
--
-- After running this, turn OFF "Allow public access" in Supabase Dashboard > Realtime > Settings,
-- so nobody can still open "offday-live" as a public channel (that would bypass these policies).

alter table if exists realtime.messages enable row level security;

drop policy if exists offday_live_listen on realtime.messages;
create policy offday_live_listen
  on realtime.messages
  for select
  to authenticated
  using (
    (select realtime.topic()) = 'offday-live'
    and realtime.messages.extension in ('presence', 'broadcast')
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

drop policy if exists offday_live_send on realtime.messages;
create policy offday_live_send
  on realtime.messages
  for insert
  to authenticated
  with check (
    (select realtime.topic()) = 'offday-live'
    and realtime.messages.extension in ('presence', 'broadcast')
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );
