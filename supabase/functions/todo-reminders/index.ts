// Sends task reminders, morning summaries and weather notifications as Web Push notifications.
// Called every 5 minutes by pg_cron (x-cron-secret header), or by a signed-in user for a test message.
// Checks its callers itself, so deploy it with verify_jwt = false.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { fetchForecast, morningMessage, rainMessage } from './weather.ts'
import type { Forecast } from './weather.ts'

const SITE = 'https://personal-app.workdavid353.workers.dev'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

interface Sub { endpoint: string; p256dh: string; auth: string; lang: string }

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Endpoints come from browsers: only ever call the real push services. */
function isPushService(endpoint: string): boolean {
  try {
    const { protocol, hostname, port } = new URL(endpoint)
    return protocol === 'https:' && !port && (
      hostname === 'fcm.googleapis.com' || hostname.endsWith('.push.apple.com') ||
      hostname.endsWith('.push.services.mozilla.com') || hostname.endsWith('.notify.windows.com'))
  } catch { return false }
}

async function send(sub: Sub, message: { title: string; body: string; tag: string }): Promise<boolean> {
  if (!isPushService(sub.endpoint)) return false
  try {
    const req = webpush.generateRequestDetails(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ ...message, lang: sub.lang }),
      { TTL: 3600, urgency: 'high' },
    )
    const res = await fetch(req.endpoint, { method: 'POST', headers: req.headers, body: req.body, redirect: 'error', signal: AbortSignal.timeout(10_000) })
    await res.body?.cancel()
    // The browser unsubscribed: forget this device.
    if (res.status === 404 || res.status === 410) await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    if (!res.ok) console.error('push failed', res.status)
    return res.ok
  } catch (e) {
    console.error('push error', e instanceof Error ? e.message : e)
    return false
  }
}

async function loadConfig() {
  const read = async () => {
    const { data, error } = await db.rpc('get_push_config').single()
    if (error) throw error
    return data as { public_key: string | null; private_key: string | null; cron_secret: string }
  }
  let config = await read()
  if (!config.public_key) {
    const keys = webpush.generateVAPIDKeys()
    const { error } = await db.rpc('init_push_keys', { p_public: keys.publicKey, p_private: keys.privateKey })
    if (error) throw error
    config = await read()
  }
  webpush.setVapidDetails(SITE, config.public_key!, config.private_key!)
  return config
}

async function sendDue() {
  const { data, error } = await db.rpc('claim_due_pushes')
  if (error) throw error
  const results = await Promise.all((data ?? []).map((r: Sub & {
    kind: string; todo_id: number | null; title: string | null; today_count: number; overdue_count: number
  }) => {
    const he = r.lang !== 'en'
    if (r.kind === 'task') {
      return send(r, { title: (r.title ?? '').slice(0, 200), body: he ? 'הגיע הזמן למשימה' : 'This task is due now', tag: `todo-${r.todo_id}` })
    }
    const parts = he
      ? [r.today_count && `${r.today_count} להיום`, r.overdue_count && `${r.overdue_count} באיחור`]
      : [r.today_count && `${r.today_count} due today`, r.overdue_count && `${r.overdue_count} overdue`]
    return send(r, { title: he ? 'בוקר טוב! המשימות שלך' : 'Good morning! Your tasks', body: parts.filter(Boolean).join(' · '), tag: 'summary' })
  }))
  return { due: results.length, sent: results.filter(Boolean).length }
}

async function sendWeather() {
  const { data, error } = await db.rpc('claim_weather_pushes')
  if (error) throw error
  const forecasts = new Map<string, Promise<Forecast>>()   // one request per place
  const results = await Promise.all((data ?? []).map(async (r: Sub & { id: number; place: string | null; lat: number; lon: number; morning: boolean }) => {
    try {
      const key = `${r.lat},${r.lon}`
      if (!forecasts.has(key)) forecasts.set(key, fetchForecast(r.lat, r.lon))
      const forecast = await forecasts.get(key)!
      const he = r.lang !== 'en'
      const morning = r.morning ? morningMessage(forecast, r.place, he) : null
      const message = morning ?? rainMessage(forecast, r.place, he)
      if (!message) return false
      const ok = await send(r, { title: message.title, body: message.body, tag: message.tag })
      // Told about the rain: no second alert for it in the next hours.
      if (ok && (!morning || morning.rain)) await db.from('push_subscriptions').update({ last_rain_alert_at: new Date().toISOString() }).eq('id', r.id)
      return ok
    } catch (e) {
      console.error('weather error', e instanceof Error ? e.message : e)
      return false
    }
  }))
  return { checked: results.length, sent: results.filter(Boolean).length }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)
  try {
    const secret = req.headers.get('x-cron-secret')
    if (secret) {
      const config = await loadConfig()
      if (secret !== config.cron_secret) return reply({ error: 'unauthorized' }, 401)
      const tasks = await sendDue()
      // A weather problem must never stop the task reminders.
      const weather = await sendWeather().catch(e => { console.error('weather failed', e); return null })
      return reply({ ...tasks, weather })
    }

    // Test message, only to the caller's own device.
    const token = req.headers.get('authorization')?.replace(/^Bearer /i, '') ?? ''
    const { data: { user } } = await db.auth.getUser(token)
    if (!user) return reply({ error: 'unauthorized' }, 401)
    const { endpoint } = await req.json().catch(() => ({}))
    const { data: sub } = await db.from('push_subscriptions').select('endpoint, p256dh, auth, lang')
      .eq('user_id', user.id).eq('endpoint', String(endpoint ?? '')).maybeSingle()
    if (!sub) return reply({ error: 'not subscribed' }, 404)
    await loadConfig()
    const he = sub.lang !== 'en'
    const ok = await send(sub, { title: he ? 'ההתראות פועלות' : 'Notifications are on', body: he ? 'כך תיראה תזכורת למשימה' : 'This is what a reminder looks like', tag: 'test' })
    return reply({ ok }, ok ? 200 : 502)
  } catch (e) {
    console.error(e)
    return reply({ error: 'server' }, 500)
  }
})
