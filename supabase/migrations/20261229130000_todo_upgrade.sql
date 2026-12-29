-- Todo upgrade: lists, subtasks, due time, push reminders. Additive only.

-- ─── Lists + new task fields ───
create table public.todo_lists (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  color      text not null default 'sky',
  sort_order integer not null default 0
);
create index todo_lists_user_idx on public.todo_lists (user_id);
alter table public.todo_lists enable row level security;
create policy "todo_lists: user owns rows" on public.todo_lists for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.table_todos
  add column list_id  bigint references public.todo_lists(id) on delete set null,
  add column subtasks jsonb not null default '[]'::jsonb check (jsonb_typeof(subtasks) = 'array'),
  add column due_time time;
create index table_todos_list_idx on public.table_todos (list_id);

-- ─── Push subscriptions: one row per device ───
create table public.push_subscriptions (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  endpoint        text not null unique,
  p256dh          text not null,
  auth            text not null,
  tz              text not null,
  lang            text not null default 'he',
  summary_time    time,                       -- null = no morning summary
  last_summary_on date,
  last_run_at     timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
-- Writes go through save_push_subscription(), which validates the time zone.
create policy "push: read own" on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "push: delete own" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);

create function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_tz text, p_lang text, p_summary_time time
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  local_now timestamp;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 2000 then raise exception 'bad endpoint'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then raise exception 'bad time zone'; end if;
  local_now := now() at time zone p_tz;
  -- The browser was used by another account before: it now belongs to this one.
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> uid;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, tz, lang, summary_time, last_summary_on)
  values (uid, p_endpoint, p_p256dh, p_auth, p_tz, case when p_lang = 'en' then 'en' else 'he' end, p_summary_time,
          case when local_now::time >= p_summary_time then local_now::date end)
  on conflict (endpoint) do update set
    p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz, lang = excluded.lang,
    summary_time = excluded.summary_time,
    last_summary_on = coalesce(excluded.last_summary_on, s.last_summary_on);
end $$;

-- ─── Server-only settings (not exposed by the API) ───
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.push_config (
  only_row    boolean primary key default true check (only_row),
  public_key  text,
  private_key text,
  cron_secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into private.push_config default values;

create function public.get_push_public_key() returns text
language sql stable security definer set search_path = '' as $$ select public_key from private.push_config $$;

create function public.get_push_config() returns table (public_key text, private_key text, cron_secret text)
language sql stable security definer set search_path = '' as $$
  select c.public_key, c.private_key, c.cron_secret from private.push_config c $$;

-- First run only: keeps existing keys, because replacing them would break every subscribed device.
create function public.init_push_keys(p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  update private.push_config set public_key = p_public, private_key = p_private where public_key is null $$;

-- ─── Which tasks are due? ───
-- Mirrors src/components/todos/recurrence.ts: the app only moves due_date forward when opened,
-- so the server works out by itself whether a repeating task falls on a given day.
create function public.todo_occurs_on(p_due date, p_type text, p_weekdays integer[], p_day date) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_due is null or p_day < p_due then false
    when p_type = 'none'  then p_day = p_due
    when p_type = 'daily' then true
    when p_type = 'weekly' and coalesce(cardinality(p_weekdays), 0) > 0
      then p_day = p_due or extract(dow from p_day)::int = any (p_weekdays)
    when p_type = 'weekly' then (p_day - p_due) % 7 = 0
    when p_type in ('monthly', 'yearly') then
      (p_type = 'monthly' or extract(month from p_day) = extract(month from p_due))
      and extract(day from p_day) = least(
        extract(day from p_due),
        extract(day from (date_trunc('month', p_day::timestamp) + interval '1 month - 1 day')))
    else false
  end $$;

-- Returns everything to send now, and marks it as handled in the same statement.
create function public.claim_due_pushes()
returns table (sub_id bigint, endpoint text, p256dh text, auth text, lang text,
               kind text, todo_id bigint, title text, today_count bigint, overdue_count bigint)
language sql security definer set search_path = '' as $$
  with subs as (
    select s.*, now() at time zone s.tz as local_now,
           greatest(s.last_run_at, now() - interval '1 hour') as since
    from public.push_subscriptions s
    for update skip locked
  ), marked as (
    select subs.*, (summary_time is not null
        and last_summary_on is distinct from local_now::date
        and local_now >= local_now::date + summary_time
        and local_now <  local_now::date + summary_time + interval '2 hours') as summary_due
    from subs
  ), upd as (
    update public.push_subscriptions p
    set last_run_at = now(),
        last_summary_on = case when m.summary_due then m.local_now::date else p.last_summary_on end
    from marked m where p.id = m.id
  )
  select m.id, m.endpoint, m.p256dh, m.auth, m.lang, 'task', t.id, t.title, null::bigint, null::bigint
  from marked m
  cross join lateral (values (m.local_now::date), (m.local_now::date - 1)) d(day)   -- yesterday: just after midnight
  join public.table_todos t on t.user_id = m.user_id and t.due_time is not null
  where public.todo_occurs_on(t.due_date, t.recurrence_type, t.recurrence_weekdays::int[], d.day)
    and not (coalesce(t.completed, false) and (t.recurrence_type = 'none' or t.due_date >= d.day))
    and (d.day + t.due_time) at time zone m.tz > m.since
    and (d.day + t.due_time) at time zone m.tz <= now()
  union all
  select m.id, m.endpoint, m.p256dh, m.auth, m.lang, 'summary', null, null, c.today, c.overdue
  from marked m
  cross join lateral (
    select count(*) filter (where public.todo_occurs_on(t.due_date, t.recurrence_type, t.recurrence_weekdays::int[], m.local_now::date)
                              and not (coalesce(t.completed, false) and (t.recurrence_type = 'none' or t.due_date >= m.local_now::date))) as today,
           count(*) filter (where t.recurrence_type = 'none' and t.due_date < m.local_now::date and not coalesce(t.completed, false)) as overdue
    from public.table_todos t where t.user_id = m.user_id
  ) c
  where m.summary_due and c.today + c.overdue > 0 $$;

-- ─── Permissions ───
revoke all on function public.save_push_subscription(text, text, text, text, text, time) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text, time) to authenticated;
revoke all on function public.get_push_public_key() from public, anon;
grant execute on function public.get_push_public_key() to authenticated;
revoke all on function public.get_push_config(), public.init_push_keys(text, text), public.claim_due_pushes() from public, anon, authenticated;
grant execute on function public.get_push_config(), public.init_push_keys(text, text), public.claim_due_pushes() to service_role;
