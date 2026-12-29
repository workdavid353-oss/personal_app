-- Calls the todo-reminders function. It also creates the push keys on its first run.
create function private.call_todo_reminders() returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url     := 'https://npytovoqjqvsiwugtgyi.supabase.co/functions/v1/todo-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', c.cron_secret),
    body    := '{}'::jsonb,
    timeout_milliseconds := 20000)
  from private.push_config c $$;
revoke all on function private.call_todo_reminders() from public, anon, authenticated;

-- Every 5 minutes, and only when at least one device is subscribed.
select cron.schedule('todo-reminders', '*/5 * * * *',
  $$ select private.call_todo_reminders() where exists (select 1 from public.push_subscriptions) $$);
