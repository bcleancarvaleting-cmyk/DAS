-- =====================================================================
-- DAS – database update for the beta
-- Run once in Supabase: SQL editor → New query → paste → Run.
-- Safe to run more than once. It only ADDS things; nothing is deleted.
-- =====================================================================

-- 1. Profile details collected at sign-up --------------------------------
alter table public.profiles add column if not exists first_name  text;
alter table public.profiles add column if not exists last_name   text;
alter table public.profiles add column if not exists location    text;
alter table public.profiles add column if not exists referred_by citext;

do $$ begin
  alter table public.profiles add constraint profiles_first_name_len check (first_name is null or char_length(first_name) <= 30);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_last_name_len  check (last_name  is null or char_length(last_name)  <= 30);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_location_len   check (location   is null or char_length(location)   <= 60);
exception when duplicate_object then null; end $$;

create index if not exists profiles_referred_by_idx on public.profiles (referred_by);

-- 2. End-of-game beta reviews ---------------------------------------------
create table if not exists public.beta_reviews (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  user_id     uuid references auth.users(id) on delete set null default auth.uid(),
  device_id   text check (device_id is null or char_length(device_id) <= 64),
  rating      smallint not null check (rating between 1 and 10),
  accuracy    smallint check (accuracy is null or accuracy between 1 and 10),
  comment     text check (comment is null or char_length(comment) <= 2000),
  mode        text check (mode is null or mode in ('friendly','bot','practice','league','online')),
  scoring     text check (scoring is null or char_length(scoring) <= 20),
  start       int,
  data        jsonb not null default '{}'::jsonb
);
alter table public.beta_reviews enable row level security;

drop policy if exists "beta_reviews insert own" on public.beta_reviews;
create policy "beta_reviews insert own" on public.beta_reviews
  for insert to authenticated with check (user_id = auth.uid());
-- no select policy: only the admin functions below can read reviews

-- 3. Admin helper ------------------------------------------------------------
create or replace function public.das_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 4. Admin dashboard numbers --------------------------------------------------
create or replace function public.das_admin_kpis()
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.das_is_admin() then raise exception 'not allowed'; end if;
  with m as (
    select played_at,
           case when jsonb_typeof(data->'darts') = 'number' then (data->>'darts')::numeric else 0 end as darts,
           case when jsonb_typeof(data->'camD')  = 'number' then (data->>'camD')::numeric  else 0 end as cam_d,
           case when jsonb_typeof(data->'camF')  = 'number' then (data->>'camF')::numeric  else 0 end as cam_f
    from public.match_entries
  )
  select json_build_object(
    'downloads',  (select count(distinct device_id) from public.app_events where kind = 'install'),
    'devices',    (select count(distinct device_id) from public.app_events),
    'darts',      (select coalesce(sum(darts),0) from m),
    'darts_7d',   (select coalesce(sum(darts),0) from m where played_at > now() - interval '7 days'),
    'games',      (select count(*) from m),
    'games_7d',   (select count(*) from m where played_at > now() - interval '7 days'),
    'cam_darts',  (select coalesce(sum(cam_d),0) from m),
    'cam_fixed',  (select coalesce(sum(cam_f),0) from m),
    'accuracy',   (select case when sum(cam_d) > 0 then round((1 - sum(cam_f) / sum(cam_d)) * 1000) / 10 end from m),
    'paying',     (select count(*) from public.subscriptions where status = 'active'),
    'mrr',        (select count(*) * 12.99 from public.subscriptions where status = 'active'),
    'users',      (select count(*) from public.profiles),
    'new_7d',     (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'new_1d',     (select count(*) from public.profiles where created_at > now() - interval '1 day'),
    'reports',    (select count(*) from public.cal_log where kind = 'correction'),
    'referrals',  (select count(*) from public.profiles where referred_by is not null)
  ) into r;
  return r;
end $$;

-- 5. Admin user list: name, username, location, email, average, highest checkout, referrals
create or replace function public.das_admin_users()
returns json language plpgsql stable security definer set search_path = public, auth as $$
declare r json;
begin
  if not public.das_is_admin() then raise exception 'not allowed'; end if;
  select coalesce(json_agg(x order by x.joined desc), '[]'::json) into r from (
    select p.id as user_id, p.first_name, p.last_name, p.username::text as username, p.display_name, p.location,
           u.email, p.created_at as joined, a.last_seen,
           coalesce(s.status, 'trialing') as status, s.trial_ends_at,
           coalesce(mm.games, 0) as games, coalesce(mm.darts, 0) as darts,
           case when mm.darts > 0 then round(mm.pts / mm.darts * 3, 2) end as avg,
           mm.hi,
           (select count(*) from public.profiles q where q.referred_by = p.username) as referrals,
           p.referred_by::text as referred_by
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.subscriptions s on s.user_id = p.id
    left join public.activity a on a.user_id = p.id
    left join lateral (
      select count(*) as games,
             sum(case when jsonb_typeof(e.data->'darts') = 'number' then (e.data->>'darts')::numeric else 0 end) as darts,
             sum(case when jsonb_typeof(e.data->'pts')   = 'number' then (e.data->>'pts')::numeric   else 0 end) as pts,
             max(case when jsonb_typeof(e.data->'hi')    = 'number' then (e.data->>'hi')::int        end) as hi
      from public.match_entries e
      where e.user_id = p.id and coalesce(e.data->>'mode', '') <> 'training'
    ) mm on true
  ) x;
  return r;
end $$;

-- 6. Admin: beta reviews ------------------------------------------------------
create or replace function public.das_admin_reviews(lim int default 200)
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.das_is_admin() then raise exception 'not allowed'; end if;
  select coalesce(json_agg(x), '[]'::json) into r from (
    select b.id, b.created_at, b.rating, b.accuracy, b.comment, b.mode, b.scoring, b.start, b.data,
           p.username::text as username
    from public.beta_reviews b left join public.profiles p on p.id = b.user_id
    order by b.created_at desc
    limit greatest(1, least(coalesce(lim, 200), 1000))
  ) x;
  return r;
end $$;

revoke all on function public.das_admin_kpis()        from public, anon;
revoke all on function public.das_admin_users()       from public, anon;
revoke all on function public.das_admin_reviews(int)  from public, anon;
grant execute on function public.das_is_admin()        to authenticated;
grant execute on function public.das_admin_kpis()      to authenticated;
grant execute on function public.das_admin_users()     to authenticated;
grant execute on function public.das_admin_reviews(int) to authenticated;

-- 7. Let players save their own new profile fields
grant update (first_name, last_name, location, referred_by) on public.profiles to authenticated;
