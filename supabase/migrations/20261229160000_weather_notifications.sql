-- Weather notifications, per device: a morning message and an alert before rain.
alter table public.push_subscriptions
  add column weather_time       time,                          -- null = no morning weather
  add column rain_alerts        boolean not null default false,
  add column weather_lat        numeric(5,2),                  -- about 1 km: enough for a forecast
  add column weather_lon        numeric(5,2),
  add column weather_place      text,
  add column last_weather_on    date,
  add column last_rain_check_at timestamptz,
  add column last_rain_alert_at timestamptz;

create function public.save_weather_alerts(
  p_endpoint text, p_time time, p_rain boolean, p_lat numeric, p_lon numeric, p_place text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_lat is null or p_lon is null or abs(p_lat) > 90 or abs(p_lon) > 180 then raise exception 'bad place'; end if;
  update public.push_subscriptions s set
    weather_time = p_time, rain_alerts = coalesce(p_rain, false),
    weather_lat = p_lat, weather_lon = p_lon, weather_place = left(p_place, 80),
    -- Turned on after today's time has passed: start tomorrow.
    last_weather_on = case when (now() at time zone s.tz)::time >= p_time then (now() at time zone s.tz)::date else s.last_weather_on end
  where s.endpoint = p_endpoint and s.user_id = auth.uid();
  if not found then raise exception 'not subscribed'; end if;
end $$;
revoke all on function public.save_weather_alerts(text, time, boolean, numeric, numeric, text) from public, anon;
grant execute on function public.save_weather_alerts(text, time, boolean, numeric, numeric, text) to authenticated;

-- Devices whose forecast must be looked at now. Marks them, so nothing is sent twice.
create function public.claim_weather_pushes() returns table (
  id bigint, endpoint text, p256dh text, auth text, lang text, place text, lat numeric, lon numeric, morning boolean
) language sql security definer set search_path = '' as $$
  with subs as (
    select s.*, now() at time zone s.tz as local_now
    from public.push_subscriptions s
    where s.weather_lat is not null and (s.weather_time is not null or s.rain_alerts)
    for update skip locked
  ), marked as (
    select subs.*,
      coalesce(last_weather_on is distinct from local_now::date
        and local_now >= local_now::date + weather_time
        and local_now <  local_now::date + weather_time + interval '2 hours', false) as morning_due,
      rain_alerts and local_now::time >= '07:00' and local_now::time < '22:00'
        and coalesce(last_rain_check_at < now() - interval '14 minutes', true)
        and coalesce(last_rain_alert_at < now() - interval '6 hours', true) as rain_due
    from subs
  ), upd as (
    update public.push_subscriptions p set
      last_weather_on    = case when m.morning_due then m.local_now::date else p.last_weather_on end,
      last_rain_check_at = case when m.rain_due then now() else p.last_rain_check_at end
    from marked m where p.id = m.id and (m.morning_due or m.rain_due)
  )
  select m.id, m.endpoint, m.p256dh, m.auth, m.lang, m.weather_place, m.weather_lat, m.weather_lon, m.morning_due
  from marked m where m.morning_due or m.rain_due $$;
revoke all on function public.claim_weather_pushes() from public, anon, authenticated;
grant execute on function public.claim_weather_pushes() to service_role;
