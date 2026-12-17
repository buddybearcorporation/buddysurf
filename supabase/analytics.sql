-- BuddySurf analytics: first-party, cookie-free page views and events, stored in Supabase.
-- No cookies, no IP addresses, no personal data. A random id kept in sessionStorage groups
-- one browser tab session's events into a "visit", and is gone when the tab closes.
-- Safe to run once, after schema.sql.

create table public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (name in ('pageview', 'board_view', 'search', 'filter', 'save_board',
                                     'review_submitted', 'board_submitted', 'comment_submitted', 'signup')),
  path text not null check (char_length(path) <= 200),
  ref text check (char_length(ref) <= 100),        -- referring site (host only), external referrers only
  board text check (char_length(board) <= 80),      -- board id for board events
  q text check (char_length(q) <= 60),              -- search text or filter value
  sid text check (char_length(sid) <= 16),          -- per-tab visit id, random
  device text check (device in ('mobile', 'tablet', 'desktop'))
);
create index events_time on public.events (created_at);
alter table public.events enable row level security;

-- Anyone can record an event; nobody can read them directly (moderators use site_stats()).
create policy "anyone records events" on public.events for insert to anon, authenticated with check (created_at > now() - interval '1 minute');
revoke all on public.events from anon, authenticated;
grant insert (name, path, ref, board, q, sid, device) on public.events to anon, authenticated;

-- Summary for the /stats/ page. Moderators only.
create function public.site_stats(days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(days, 400)));
begin
  if not public.is_moderator() then raise exception 'moderators only'; end if;
  return jsonb_build_object(
    'pageviews', (select count(*) from events where name = 'pageview' and created_at > since),
    'visits', (select count(distinct sid) from events where name = 'pageview' and created_at > since),
    'events', (select coalesce(jsonb_object_agg(name, n), '{}') from (select name, count(*) n from events where created_at > since group by name) t),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'views', v, 'visits', u) order by d), '[]') from (
        select (created_at at time zone 'America/Los_Angeles')::date d, count(*) v, count(distinct sid) u
        from events where name = 'pageview' and created_at > since group by 1) t),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('k', path, 'n', n) order by n desc), '[]') from (
        select path, count(*) n from events where name = 'pageview' and created_at > since group by path order by n desc limit 15) t),
    'refs', (select coalesce(jsonb_agg(jsonb_build_object('k', ref, 'n', n) order by n desc), '[]') from (
        select ref, count(*) n from events where name = 'pageview' and ref is not null and created_at > since group by ref order by n desc limit 10) t),
    'boards', (select coalesce(jsonb_agg(jsonb_build_object('k', board, 'n', n) order by n desc), '[]') from (
        select board, count(*) n from events where name = 'board_view' and created_at > since group by board order by n desc limit 15) t),
    'searches', (select coalesce(jsonb_agg(jsonb_build_object('k', q, 'n', n) order by n desc), '[]') from (
        select lower(q) q, count(*) n from events where name = 'search' and q is not null and created_at > since group by 1 order by n desc limit 15) t),
    'devices', (select coalesce(jsonb_object_agg(coalesce(device, 'unknown'), n), '{}') from (
        select device, count(*) n from events where name = 'pageview' and created_at > since group by device) t)
  );
end $$;
revoke execute on function public.site_stats(int) from public, anon;
grant execute on function public.site_stats(int) to authenticated;
