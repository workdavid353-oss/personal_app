import { supabase } from './supabase'
import { homePlace } from '../components/Weather/api'

export type PushSupport = 'ok' | 'install-first' | 'unsupported'

/** iPhone and iPad only allow notifications for a site that was added to the home screen. */
export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok'
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios ? 'install-first' : 'unsupported'
}

export interface WeatherAlerts { time: string | null; rain: boolean; place: string | null }
export interface PushState { endpoint: string; summaryTime: string | null; weather: WeatherAlerts }

const NO_WEATHER: WeatherAlerts = { time: null, rain: false, place: null }

async function browserSubscription() {
  if (pushSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function save(sub: PushSubscription, lang: string, summaryTime: string | null): Promise<void> {
  const { keys } = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_lang: lang, p_summary_time: summaryTime,
  })
  if (error) throw error
}

/** This device's saved state, or null when notifications are off for the signed-in user. */
export async function loadPush(): Promise<PushState | null> {
  const sub = await browserSubscription()
  if (!sub || Notification.permission !== 'granted') return null
  const { data, error } = await supabase.from('push_subscriptions').select('summary_time, weather_time, rain_alerts, weather_place').eq('endpoint', sub.endpoint).maybeSingle()
  if (error) throw error
  return data ? {
    endpoint: sub.endpoint,
    summaryTime: data.summary_time?.slice(0, 5) ?? null,
    weather: { time: data.weather_time?.slice(0, 5) ?? null, rain: data.rain_alerts, place: data.weather_place },
  } : null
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
  await save(sub, lang, null)
  return (await loadPush()) ?? { endpoint: sub.endpoint, summaryTime: null, weather: NO_WEATHER }
}

export async function setSummaryTime(lang: string, summaryTime: string | null) {
  const sub = await browserSubscription()
  if (!sub) throw new Error('not subscribed')
  await save(sub, lang, summaryTime)
}

/** Morning weather and rain alerts for this device. defaultLocation = the place saved in Settings. */
export async function setWeatherAlerts(time: string | null, rain: boolean, defaultLocation: string | undefined): Promise<WeatherAlerts> {
  const sub = await browserSubscription()
  if (!sub) throw new Error('not subscribed')
  const place = await homePlace(defaultLocation)
  const { error } = await supabase.rpc('save_weather_alerts', {
    p_endpoint: sub.endpoint, p_time: time, p_rain: rain, p_lat: place.lat, p_lon: place.lon, p_place: place.name,
  })
  if (error) throw error
  return { time, rain, place: place.name }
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
