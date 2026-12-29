import { supabase } from './supabase'

export type PushSupport = 'ok' | 'install-first' | 'unsupported'

/** iPhone and iPad only allow notifications for a site that was added to the home screen. */
export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok'
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios ? 'install-first' : 'unsupported'
}

export interface PushState { endpoint: string; summaryTime: string | null }

async function browserSubscription() {
  if (pushSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function save(sub: PushSubscription, lang: string, summaryTime: string | null): Promise<PushState> {
  const { keys } = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_lang: lang, p_summary_time: summaryTime,
  })
  if (error) throw error
  return { endpoint: sub.endpoint, summaryTime }
}

/** This device's saved state, or null when notifications are off for the signed-in user. */
export async function loadPush(): Promise<PushState | null> {
  const sub = await browserSubscription()
  if (!sub || Notification.permission !== 'granted') return null
  const { data, error } = await supabase.from('push_subscriptions').select('summary_time').eq('endpoint', sub.endpoint).maybeSingle()
  if (error) throw error
  return data ? { endpoint: sub.endpoint, summaryTime: data.summary_time?.slice(0, 5) ?? null } : null
}

/** Must be called from a click: browsers only ask for permission then. Returns null if refused. */
export async function enablePush(lang: string): Promise<PushState | null> {
  if (await Notification.requestPermission() !== 'granted') return null
  const { data: key, error } = await supabase.rpc('get_push_public_key')
  if (error) throw error
  if (!key) throw new Error('push key missing')
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
    ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  return save(sub, lang, null)
}

export async function setSummaryTime(lang: string, summaryTime: string | null): Promise<PushState> {
  const sub = await browserSubscription()
  if (!sub) throw new Error('not subscribed')
  return save(sub, lang, summaryTime)
}

export async function disablePush() {
  const sub = await browserSubscription()
  if (!sub) return
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  if (error) throw error
}

export async function sendTestPush(endpoint: string) {
  const { error } = await supabase.functions.invoke('todo-reminders', { body: { endpoint } })
  if (error) throw error
}
