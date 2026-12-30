-- Off Day Pilot 01 (Saigon Zoo, 03/01/2027): player identity + event log.
-- Additive only. Does not drop, rename, or alter existing tables or data.
-- Server writes use the service role (bypasses RLS). Platform admins may read.
-- No anon / authenticated visitor policies: browsers never talk to these tables directly.

create table if not exists public.offday_pilot_players (
  code text primary key check (code ~ '^P(0[1-9]|10)$'),
  group_code text check (group_code is null or group_code in ('A', 'B')),
  guest_token_hash text unique,
  device_summary text,
  user_agent text,
  entered_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

comment on table public.offday_pilot_players is
  'Pilot 01 roster P01–P10. guest_token_hash is sha256 of the httpOnly tt_guest cookie. No email, phone, or real name.';
comment on column public.offday_pilot_players.guest_token_hash is
  'sha256 hex of the httpOnly tt_guest cookie bound to this player. One phone maps to one code.';
comment on column public.offday_pilot_players.device_summary is
  'Short UA summary such as "iPhone · Safari". Never an email or phone number.';

create table if not exists public.offday_pilot_events (
  id uuid primary key default gen_random_uuid(),
  client_event_id text not null unique,
  player_code text not null references public.offday_pilot_players(code),
  group_code text check (group_code is null or group_code in ('A', 'B')),
  event_type text not null,
  station_id text,
  entry_src text check (entry_src is null or entry_src in ('nfc', 'qr', 'unknown', 'link')),
  step text,
  payload jsonb not null default '{}'::jsonb,
  client_ts timestamptz,
  device_summary text,
  created_at timestamptz not null default timezone('utc'::text, now())
);

comment on table public.offday_pilot_events is
  'Pilot 01 measurement events. client_event_id is generated on the phone so retries dedupe.';

create index if not exists offday_pilot_events_player_created_idx
  on public.offday_pilot_events (player_code, created_at);
create index if not exists offday_pilot_events_type_idx
  on public.offday_pilot_events (event_type);

drop trigger if exists offday_pilot_players_updated_at on public.offday_pilot_players;
create trigger offday_pilot_players_updated_at
  before update on public.offday_pilot_players
  for each row execute function public.handle_updated_at();

alter table public.offday_pilot_players enable row level security;
alter table public.offday_pilot_events enable row level security;

drop policy if exists offday_pilot_players_admin_read on public.offday_pilot_players;
create policy offday_pilot_players_admin_read
  on public.offday_pilot_players
  for select
  to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists offday_pilot_events_admin_read on public.offday_pilot_events;
create policy offday_pilot_events_admin_read
  on public.offday_pilot_events
  for select
  to authenticated
  using ((select public.is_platform_admin()));

insert into public.offday_pilot_players (code)
values ('P01'), ('P02'), ('P03'), ('P04'), ('P05'), ('P06'), ('P07'), ('P08'), ('P09'), ('P10')
on conflict (code) do nothing;
