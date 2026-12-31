// Two free sources: WeatherAPI (now, next hours, warnings, air) and Open-Meteo (7 days, sea; no key needed).

export interface Hour {
  time_epoch: number
  time: string            // "2026-12-29 18:00", local to the place
  temp_c: number
  feelslike_c: number
  is_day: number
  condition: { text: string; code: number }
  chance_of_rain: number
  precip_mm: number
  gust_kph: number
  uv: number
}

export interface WeatherAlert { identifier?: string; headline: string; event: string; severity: string; expires: string; desc: string }

interface WeatherApiResponse {
  location: { name: string; lat: number; lon: number }
  current: {
    temp_c: number; feelslike_c: number; is_day: number; humidity: number
    wind_kph: number; gust_kph: number; uv: number; precip_mm: number
    condition: { text: string; code: number }
    air_quality?: { 'us-epa-index'?: number }
  }
  forecast: {
    forecastday: {
      date: string
      day: { maxtemp_c: number; mintemp_c: number; daily_chance_of_rain: number; condition: { code: number } }
      astro: { sunrise: string; sunset: string }
      hour: Hour[]
    }[]
  }
  alerts?: { alert: WeatherAlert[] }
}

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm'
export interface Day { date: string; sky: Sky; max: number; min: number; rain: number | null }
export interface Sea { wave: number | null; waveMax: number | null; temp: number }

export interface Weather {
  /** What was asked for; favorites are saved with it. */
  query: string
  name: string
  lat: number
  lon: number
  current: WeatherApiResponse['current']
  sky: Sky
  hours: Hour[]
  days: Day[]
  sunrise: string
  sunset: string
  alerts: WeatherAlert[]
  sea: Sea | null
  loadedAt: number
}

export class LocationNotFound extends Error {}

const API_KEY = import.meta.env.VITE_WEATHER_API_KEY as string
const HEBREW_RE = /[\u0590-\u05FF]/
const HOUR = 3600_000

/** WeatherAPI condition codes. */
export function skyOf(code: number): Sky {
  if (code === 1000) return 'clear'
  if (code === 1003) return 'partly'
  if (code === 1006 || code === 1009) return 'cloudy'
  if (code === 1030 || code === 1135 || code === 1147) return 'fog'
  if (code === 1087 || code >= 1273) return 'storm'
  if ([1066, 1069, 1114, 1117, 1204, 1207].includes(code) || (code >= 1210 && code <= 1237) || (code >= 1249 && code <= 1264)) return 'snow'
  return 'rain'
}

/** WMO weather codes, used by Open-Meteo. */
export function skyOfWmo(code: number): Sky {
  if (code <= 1) return 'clear'
  if (code === 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code <= 48) return 'fog'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  return code >= 95 ? 'storm' : 'rain'
}

/** "06:40 AM" → "06:40", "04:45 PM" → "16:45". */
export function to24h(time: string): string {
  const m = /^(\d+):(\d+) (AM|PM)$/.exec(time)
  if (!m) return time
  return `${String(Number(m[1]) % 12 + (m[3] === 'PM' ? 12 : 0)).padStart(2, '0')}:${m[2]}`
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) })
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { body: await res.json().catch(() => null) })
  return res.json()
}

// WeatherAPI's search doesn't understand Hebrew place names, so those are turned into coordinates first.
async function resolveQuery(input: string): Promise<string> {
  if (!HEBREW_RE.test(input)) return input
  try {
    const [hit] = await getJson<{ lat: string; lon: string }[]>(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(input)}&format=json&limit=1&accept-language=he`)
    return hit ? `${hit.lat},${hit.lon}` : input
  } catch { return input }
}

async function loadWeek(at: string): Promise<Day[] | null> {
  try {
    const { daily: d } = await getJson<{ daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] } }>(
      `https://api.open-meteo.com/v1/forecast?${at}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`)
    return d.time.map((date, i) => ({ date, sky: skyOfWmo(d.weather_code[i]), max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_probability_max[i] }))
  } catch { return null }
}

async function loadSea(at: string): Promise<Sea | null> {
  try {
    const { current: c, daily: d } = await getJson<{ current: { wave_height: number | null; sea_surface_temperature: number | null }; daily: { wave_height_max: (number | null)[] } }>(
      `https://marine-api.open-meteo.com/v1/marine?${at}&current=wave_height,sea_surface_temperature&daily=wave_height_max&timezone=auto&forecast_days=1`)
    // Inland there is no sea temperature (lakes only have waves).
    return c.sea_surface_temperature === null ? null : { wave: c.wave_height, waveMax: d.wave_height_max[0], temp: c.sea_surface_temperature }
  } catch { return null }
}

export async function loadWeather(query: string, lang: string, name?: string): Promise<Weather> {
  const q = await resolveQuery(query.trim())
  let main: WeatherApiResponse
  try {
    main = await getJson(`https://api.weatherapi.com/v1/forecast.json?key=${API_KEY}&q=${encodeURIComponent(q)}&days=3&aqi=yes&alerts=yes${lang === 'he' ? '&lang=he' : ''}`)
  } catch (e) {
    // 1006 = no matching location
    if ((e as { body?: { error?: { code?: number } } }).body?.error?.code === 1006) throw new LocationNotFound()
    throw e
  }
  const { location, current, forecast, alerts } = main
  const at = `latitude=${location.lat}&longitude=${location.lon}`
  // Extras: when one fails, the rest of the card still works.
  const [week, sea] = await Promise.all([loadWeek(at), loadSea(at)])
  const now = Date.now()
  const today = forecast.forecastday[0]
  return {
    query: q,
    name: name ?? (HEBREW_RE.test(query) ? query.trim() : location.name),
    lat: location.lat,
    lon: location.lon,
    current,
    sky: skyOf(current.condition.code),
    hours: forecast.forecastday.flatMap(d => d.hour).filter(h => h.time_epoch * 1000 > now - HOUR).slice(0, 24),
    days: week ?? forecast.forecastday.map(d => ({ date: d.date, sky: skyOf(d.day.condition.code), max: d.day.maxtemp_c, min: d.day.mintemp_c, rain: d.day.daily_chance_of_rain })),
    sunrise: to24h(today.astro.sunrise),
    sunset: to24h(today.astro.sunset),
    alerts: (alerts?.alert ?? []).filter((a, i, all) =>
      !(Date.parse(a.expires) < now) && all.findIndex(b => b.headline === a.headline) === i),
    sea,
    loadedAt: now,
  }
}

export interface Tip { key: string; time?: string }

const isWet = (h: Hour) => ['rain', 'storm', 'snow'].includes(skyOf(h.condition.code)) && h.chance_of_rain >= 50 && h.precip_mm >= 0.1

/** The one thing worth knowing about the next 12 hours. */
export function tipFor(w: Weather): Tip {
  const next = w.hours.slice(0, 12)
  const storm = next.find(h => skyOf(h.condition.code) === 'storm' && h.chance_of_rain >= 50)
  if (storm) return { key: 'tipStorm', time: storm.time.slice(11) }
  if (['rain', 'storm', 'snow'].includes(w.sky)) {
    const dry = next.findIndex((h, i) => i > 0 && !isWet(h) && !(next[i + 1] && isWet(next[i + 1])))
    return dry > 0 ? { key: 'tipRainUntil', time: next[dry].time.slice(11) } : { key: 'tipRainNow' }
  }
  const wet = next.find(isWet)
  if (wet) return { key: 'tipRainFrom', time: wet.time.slice(11) }
  if (next.some(h => h.gust_kph >= 60)) return { key: 'tipWind' }
  if (next.some(h => h.feelslike_c >= 33)) return { key: 'tipHeat' }
  if (next.some(h => h.uv >= 6)) return { key: 'tipSun' }
  if (next.some(h => h.feelslike_c <= 8)) return { key: 'tipCold' }
  return { key: 'tipDry' }
}

/** "Rain from 19:00. Take an umbrella." → what will happen, and what to do about it. */
export function splitTip(text: string): [headline: string, advice: string] {
  const [first, ...rest] = text.split('. ')
  return [first.replace(/\.$/, ''), rest.join('. ').replace(/\.$/, '')]
}

export function seaLabelKey(wave: number): string {
  if (wave < 0.3) return 'calmSea'
  if (wave < 0.6) return 'lightSea'
  if (wave < 1) return 'lightModerateSea'
  if (wave < 1.5) return 'moderateSea'
  return wave < 2.5 ? 'roughSea' : 'veryRoughSea'
}

// ─── Saved places (this device) ───
export interface SavedLocation { name: string; label: string }   // name = query, label = shown

const FAVORITES_KEY = 'weather_favorites'
/** Used when there is no saved location and the device doesn't share one. */
export const FALLBACK_LOCATION = 'Tel Aviv'

export function loadFavorites(): SavedLocation[] {
  try { return JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]') } catch { return [] }
}
export function storeFavorites(list: SavedLocation[]) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(list))
}

/** The place for weather notifications: same order as the card. */
export async function homePlace(defaultLocation: string | undefined): Promise<{ lat: number; lon: number; name: string }> {
  const favorite = loadFavorites()[0]
  const q = await resolveQuery(defaultLocation?.trim() || favorite?.name || FALLBACK_LOCATION)
  const [hit] = await getJson<{ name: string; lat: number; lon: number }[]>(`https://api.weatherapi.com/v1/search.json?key=${API_KEY}&q=${encodeURIComponent(q)}`)
  if (!hit) throw new LocationNotFound()
  return { lat: hit.lat, lon: hit.lon, name: defaultLocation?.trim() || favorite?.label || hit.name }
}
