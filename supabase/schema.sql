-- BuddySurf database setup. Paste into Supabase: SQL Editor > New query > Run.
-- Safe to run once on a new project.

-- Rider profiles, one per account. Readable by everyone (shown next to reviews).
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default 'BuddySurf member' check (char_length(display_name) between 1 and 40),
  height text check (char_length(height) <= 12),
  weight text check (char_length(weight) <= 12),
  home_break text check (char_length(home_break) <= 40),
  is_moderator boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
-- Members may only change these columns (never is_moderator).
revoke update on public.profiles from authenticated, anon;
grant update (display_name, height, weight, home_break) on public.profiles to authenticated;

-- Create a profile automatically when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data->>'display_name'), 40), ''),
                           nullif(left(trim(new.raw_user_meta_data->>'full_name'), 40), ''), 'BuddySurf member'));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_moderator from public.profiles where id = auth.uid()), false)
$$;

-- Every community post: new boards, reviews and comments. Nothing is public until approved.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('board', 'review', 'comment')),
  board_id text check (char_length(board_id) <= 80),
  data jsonb not null default '{}' check (pg_column_size(data) < 20000),
  photos text[] not null default '{}' check (cardinality(photos) <= 4),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  check ((kind = 'board') = (board_id is null))
);
create index posts_board on public.posts (board_id, status);
create index posts_status on public.posts (status, created_at);
create index posts_user on public.posts (user_id);
alter table public.posts enable row level security;
create policy "read approved, own, or as moderator" on public.posts for select
  using (status = 'approved' or user_id = auth.uid() or public.is_moderator());
-- Rate limit: at most 20 posts an hour per member (a function, so the policy doesn't query its own table).
create function public.my_recent_post_count() returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from public.posts where user_id = auth.uid() and created_at > now() - interval '1 hour'
$$;
revoke execute on function public.my_recent_post_count() from public, anon;
grant execute on function public.my_recent_post_count() to authenticated;
create policy "members post as themselves, pending only" on public.posts for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and note is null and moderated_at is null
              and public.my_recent_post_count() < 20);
create policy "moderators update" on public.posts for update using (public.is_moderator()) with check (public.is_moderator());
create policy "moderators or authors delete" on public.posts for delete using (public.is_moderator() or (user_id = auth.uid() and status = 'pending'));

-- Photo storage: public bucket, members upload only into their own folder (photos/<user id>/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);
create policy "members upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "members delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator()));

-- After you create your own account on the site, make yourself a moderator (replace the email):
-- update public.profiles set is_moderator = true where id = (select id from auth.users where email = 'you@example.com');
