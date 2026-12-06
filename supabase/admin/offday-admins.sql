-- Off Day admin = Supabase Auth users with app_metadata.platform_role = 'platform_admin'.
-- That is the only thing /admin, /admin/map, PUT /api/offday/map and POST /api/offday/photo check
-- (server side, from the JWT; user_metadata is never trusted). Run in the Supabase SQL Editor.
-- Nothing here runs automatically.

-- 1) Who is admin today?
select id, email, raw_app_meta_data ->> 'platform_role' as platform_role, last_sign_in_at
from auth.users
where raw_app_meta_data ->> 'platform_role' = 'platform_admin'
order by email;

-- 2) Keep only one admin: replace <ADMIN_EMAIL> with the admin's Google email, then run.
--    Everyone else loses platform_admin (their other app_metadata is kept).
-- begin;
-- update auth.users
--    set raw_app_meta_data = raw_app_meta_data - 'platform_role'
--  where raw_app_meta_data ->> 'platform_role' = 'platform_admin'
--    and lower(email) <> lower('<ADMIN_EMAIL>');
-- update auth.users
--    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"platform_role":"platform_admin"}'::jsonb
--  where lower(email) = lower('<ADMIN_EMAIL>');
-- commit;
-- The change reaches a signed-in user's JWT at the next token refresh (sign out and in to apply now).
