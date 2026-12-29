// Texts for the weather notifications. Forecast: Open-Meteo (free, no key).
export interface Forecast {
  current: { time: string; precipitation: number }
  hourly: { time: string[]; precipitation: number[]; precipitation_probability: (number | null)[] }
  daily: { weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] }
}

export async function fetchForecast(lat: number, lon: number): Promise<Forecast> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=precipitation&hourly=precipitation,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2`
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5_000) })
      if (!res.ok) throw new Error(`forecast HTTP ${res.status}`)
      return await res.json()
    } catch (e) { if (attempt === 2) throw e }
  }
}

function sky(code: number, he: boolean): string {
  if (code <= 1) return he ? 'בהיר' : 'Clear'
  if (code === 2) return he ? 'מעונן חלקית' : 'Partly cloudy'
  if (code === 3) return he ? 'מעונן' : 'Cloudy'
  if (code <= 48) return he ? 'ערפל' : 'Fog'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return he ? 'שלג' : 'Snow'
  if (code >= 95) return he ? 'סופות רעמים' : 'Thunderstorms'
  return he ? 'גשם' : 'Rain'
}

/** Hours with likely rain among the next `count`, starting with the current hour. */
function wetHours(f: Forecast, count: number, sameDay = false) {
  const hour = f.current.time.slice(0, 13)
  const start = f.hourly.time.findIndex(t => t.slice(0, 13) === hour)
  if (start < 0) return []
  return f.hourly.time.slice(start, start + count)
    .map((time, i) => ({ time, mm: f.hourly.precipitation[start + i], chance: f.hourly.precipitation_probability[start + i] ?? 0 }))
    .filter(h => h.mm >= 0.2 && h.chance >= 60 && (!sameDay || h.time.slice(0, 10) === hour.slice(0, 10)))
}

export function morningMessage(f: Forecast, place: string | null, he: boolean) {
  const max = Math.round(f.daily.temperature_2m_max[0]), min = Math.round(f.daily.temperature_2m_min[0])
  const wet = wetHours(f, 24, true)[0]
  const parts = [sky(f.daily.weather_code[0], he), he ? `${min} עד ${max} מעלות` : `${min} to ${max} degrees`]
  if (wet) parts.push(he ? `גשם צפוי משעה ${wet.time.slice(11, 16)}, קח מטרייה` : `rain expected from ${wet.time.slice(11, 16)}, take an umbrella`)
  const title = he ? 'מזג האוויר היום' : "Today's weather"
  return { title: place ? `${title} · ${place}` : title, body: parts.join(' · '), tag: 'weather', rain: !!wet }
}

/** Rain that starts within about 2 hours; null when it is dry, or already raining. */
export function rainMessage(f: Forecast, place: string | null, he: boolean) {
  if (f.current.precipitation > 0) return null
  const wet = wetHours(f, 3)[0]
  if (!wet) return null
  const soon = wet.time.slice(0, 13) === f.current.time.slice(0, 13)
  const at = wet.time.slice(11, 16)
  return {
    title: he ? 'גשם בדרך' : 'Rain is coming',
    body: (he ? (soon ? 'גשם צפוי בשעה הקרובה' : `גשם צפוי בסביבות ${at}`) : (soon ? 'Rain expected within the hour' : `Rain expected around ${at}`)) + (place ? ` · ${place}` : ''),
    tag: 'rain',
  }
}
