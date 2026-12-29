import { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, Leaf, Lightbulb, MapPin, Moon,
  Plus, Search, Sun, Sunrise, Sunset, TriangleAlert, Umbrella, Waves, Wind, X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useWidgetSettings } from '../../context/WidgetSettingsContext'
import { useLang } from '../../context/LangContext'
import { friendlyError } from '../../lib/errors'
import { toast } from '../ui/toast'
import { FALLBACK_LOCATION, LocationNotFound, loadFavorites, loadWeather, seaLabelKey, skyOf, storeFavorites, tipFor } from './api'
import type { Sky, Weather as WeatherData, SavedLocation } from './api'
import styles from './Weather.module.css'

const REFRESH_AFTER = 30 * 60_000

const ICONS: Record<Sky, [day: LucideIcon, night: LucideIcon]> = {
  clear: [Sun, Moon], partly: [CloudSun, CloudMoon], cloudy: [Cloud, Cloud], fog: [CloudFog, CloudFog],
  rain: [CloudRain, CloudRain], snow: [CloudSnow, CloudSnow], storm: [CloudLightning, CloudLightning],
}
function SkyIcon({ sky, day = true, size }: { sky: Sky; day?: boolean; size: number }) {
  const Icon = ICONS[sky][day ? 0 : 1]
  return <Icon size={size} className={styles[`icon_${sky === 'clear' && !day ? 'night' : sky}`]} aria-hidden />
}

/** Rounded; the invisible mark keeps a minus sign on the left in Hebrew. */
const num = (n: number) => { const r = Math.round(n); return r < 0 ? `\u200e${r}` : String(Math.abs(r)) }
const deg = (n: number) => `${num(n)}°`

export default function Weather() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const { widgetPrefs, prefsLoaded } = useWidgetSettings()

  const [data, setData] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [favorites, setFavorites] = useState<SavedLocation[]>(loadFavorites)
  const [geoLoading, setGeoLoading] = useState(false)

  // Only the newest request may change the screen (a slow old one must not overwrite it).
  const lastRequest = useRef(0)

  const show = useCallback(async (place: string, name?: string): Promise<boolean> => {
    if (!place.trim()) return false
    const request = ++lastRequest.current
    setLoading(true)
    setError(null)
    try {
      const next = await loadWeather(place, lang, name)
      if (request === lastRequest.current) setData(next)
      return true
    } catch (e) {
      if (request !== lastRequest.current) return true
      setError(e instanceof LocationNotFound ? t('weather.locationNotFound') : friendlyError(e, 'weather.errorLoading'))
      return false
    } finally {
      if (request === lastRequest.current) setLoading(false)
    }
  }, [lang, t])

  /** auto = on load: never complain, and never replace a place the user picked meanwhile. */
  function showHere(auto = false) {
    if (!navigator.geolocation) {
      if (!auto) toast(t('weather.noGeolocation'), 'error')
      return
    }
    const requestBefore = lastRequest.current
    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setGeoLoading(false)
        if (auto && lastRequest.current !== requestBefore) return
        void show(`${pos.coords.latitude},${pos.coords.longitude}`)
      },
      () => {
        // Keep showing the current forecast.
        if (!auto) toast(t('weather.cannotGetLocation'), 'error')
        setGeoLoading(false)
      },
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    )
  }

  // ── first load: default location → first favorite → Tel Aviv, then this device's location ──
  useEffect(() => {
    if (!prefsLoaded) return
    const saved = widgetPrefs.weather?.defaultLocation?.trim() || favorites[0]?.name
    if (saved) {
      void show(saved).then(ok => { if (!ok) void show(FALLBACK_LOCATION) })
    } else {
      void show(FALLBACK_LOCATION)
      showHere(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsLoaded])

  // ── refresh: when the language changes, and when the app is opened again after a while ──
  const current = useRef<WeatherData | null>(null)
  useEffect(() => { current.current = data }, [data])
  const firstLang = useRef(lang)
  useEffect(() => {
    if (firstLang.current === lang) return
    firstLang.current = lang
    if (current.current) void show(current.current.query, current.current.name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])
  useEffect(() => {
    function onVisible() {
      const w = current.current
      if (document.visibilityState === 'visible' && w && Date.now() - w.loadedAt > REFRESH_AFTER) void show(w.query, w.name)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [show])

  async function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    if (await show(query)) { setQuery(''); setSearchOpen(false) }
  }

  function updateFavorites(list: SavedLocation[]) {
    setFavorites(list)
    storeFavorites(list)
  }

  const favorite = data && favorites.find(f => f.name === data.query)
  const name = favorite?.label ?? data?.name

  return (
    <div
      className="card card-accent"
      style={{ '--accent': 'var(--sky)', '--accent-soft': 'var(--sky-soft)' } as React.CSSProperties}
    >
      <div className="card-head">
        <span className="card-tag"><CloudSun size={16} /></span>
        <span className="card-title">{t('widgets.weather')}</span>
        <div className="card-tools">
          <button className="tool" onClick={() => showHere()} disabled={geoLoading} title={t('weather.currentLocation')} aria-label={t('weather.currentLocation')}>
            <MapPin size={14} />
          </button>
          <button className="tool" onClick={() => setSearchOpen(x => !x)} title={t('weather.places')} aria-label={t('weather.places')} aria-expanded={searchOpen}>
            {searchOpen ? <X size={14} /> : <Search size={14} />}
          </button>
        </div>
      </div>

      <div className={styles.body} aria-busy={loading}>
        {searchOpen && (
          <div className={styles.panel}>
            <form className={styles.searchRow} onSubmit={submitSearch}>
              <input className={styles.input} placeholder={t('weather.searchPlaceholder')} aria-label={t('weather.searchPlaceholder')}
                value={query} onChange={e => setQuery(e.target.value)} enterKeyHint="search" autoFocus />
              <button type="submit" className={styles.searchBtn} disabled={!query.trim() || loading}>{t('common.search')}</button>
            </form>
            {data && !favorite && (
              <button className={styles.saveBtn} onClick={() => updateFavorites([...favorites, { name: data.query, label: data.name }])}>
                <Plus size={14} /> {t('weather.savePlace', { name: data.name })}
              </button>
            )}
          </div>
        )}

        {(favorites.length > 1 || (searchOpen && favorites.length > 0) || (favorites.length === 1 && data && !favorite)) && (
          <div className={styles.places}>
            {favorites.map(f => (
              <span key={f.name} className={styles.place} data-active={favorite === f}>
                <button className={styles.placeBtn} onClick={() => void show(f.name)}>{f.label}</button>
                {searchOpen && (
                  <button className={styles.placeRemove} onClick={() => updateFavorites(favorites.filter(x => x !== f))} aria-label={t('weather.removePlace', { name: f.label })}>
                    <X size={13} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {error && <div className={styles.errorMsg} role="alert">{error}</div>}
        {!data && loading && <div className={styles.empty}>{t('common.loading')}</div>}
        {data && <Forecast key={data.query} data={data} name={name!} />}
      </div>
    </div>
  )
}

function Forecast({ data, name }: { data: WeatherData; name: string }) {
  const { t } = useTranslation()
  const { current, days, hours, sea } = data
  const today = days[0]
  const tip = tipFor(data)
  const dayNames = t('weather.days', { returnObjects: true }) as string[]
  const dayName = (date: string, i: number) => i === 0 ? t('weather.today') : dayNames[new Date(`${date}T12:00`).getDay()]

  // Temperature bars share one scale for the whole week.
  const low = Math.min(...days.map(d => d.min))
  const span = Math.max(...days.map(d => d.max)) - low || 1
  const air = current.air_quality?.['us-epa-index']

  const details: [LucideIcon, string, string][] = [
    [Umbrella, t('weather.rain'), today.rain === null ? '–' : `${today.rain}%`],
    [Wind, t('weather.wind'), `${Math.round(current.wind_kph)} ${t('weather.kmh')}`],
    [Wind, t('weather.gusts'), `${Math.round(current.gust_kph)} ${t('weather.kmh')}`],
    [Droplets, t('weather.humidity'), `${current.humidity}%`],
    [Sun, t('weather.uv'), String(Math.round(Math.max(current.uv, ...hours.filter(h => h.time.startsWith(today.date)).map(h => h.uv))))],
    ...(air ? [[Leaf, t('weather.air'), t(`weather.air${Math.min(air, 5)}`)] as [LucideIcon, string, string]] : []),
    [Sunrise, t('weather.sunrise'), data.sunrise],
    [Sunset, t('weather.sunset'), data.sunset],
  ]

  return (
    <>
      <div className={styles.hero} data-sky={current.is_day || data.sky === 'rain' || data.sky === 'storm' ? data.sky : 'night'}>
        <div className={styles.heroTop}>
          <div className={styles.heroText}>
            <div className={styles.placeName}>{name}</div>
            <div className={styles.temp}>{deg(current.temp_c)}</div>
          </div>
          <SkyIcon sky={data.sky} day={!!current.is_day} size={72} />
        </div>
        <div className={styles.condition}>{current.condition.text}</div>
        <div className={styles.heroMeta}>
          {t('weather.feelsLike', { temp: num(current.feelslike_c) })}
          {' · '}{t('weather.highLow', { max: num(Math.max(today.max, current.temp_c)), min: num(Math.min(today.min, current.temp_c)) })}
        </div>
        <div className={styles.tip}><Lightbulb size={15} aria-hidden /> {t(`weather.${tip.key}`, { time: tip.time })}</div>
      </div>

      {data.alerts.map(a => (
        <details key={a.identifier ?? a.headline} className={styles.alert}>
          <summary><TriangleAlert size={16} aria-hidden /> <span dir="auto">{a.headline || a.event}</span></summary>
          <p dir="auto">{a.desc}</p>
        </details>
      ))}

      <h3 className={styles.heading}>{t('weather.next24')}</h3>
      <div className={styles.hours} tabIndex={0} role="group" aria-label={t('weather.next24')}>
        {hours.map((h, i) => (
          <div key={h.time_epoch} className={styles.hour}>
            <span className={styles.muted}>{i === 0 ? t('weather.now') : h.time.slice(11)}</span>
            <SkyIcon sky={i === 0 ? data.sky : skyOf(h.condition.code)} day={!!(i === 0 ? current : h).is_day} size={20} />
            <b>{deg(i === 0 ? current.temp_c : h.temp_c)}</b>
            <span className={styles.rainPct}>{h.chance_of_rain >= 10 ? `${h.chance_of_rain}%` : ''}</span>
          </div>
        ))}
      </div>

      {sea && (
        <div className={styles.sea}>
          <Waves size={22} aria-hidden />
          <div>
            <b>{sea.wave === null ? t('weather.sea') : t(`weather.${seaLabelKey(sea.wave)}`)}</b>
            <div className={styles.muted}>
              {sea.wave !== null && <>{t('weather.waves', { height: sea.wave.toFixed(1) })}{' · '}</>}
              {t('weather.water', { temp: num(sea.temp) })}
            </div>
          </div>
        </div>
      )}

      <h3 className={styles.heading}>{t('weather.nextDays', { count: days.length })}</h3>
      <div className={styles.week}>
        {days.map((d, i) => (
          <div key={d.date} className={styles.day}>
            <span className={styles.dayName}>{dayName(d.date, i)}</span>
            <SkyIcon sky={d.sky} size={20} />
            <span className={styles.rainPct}>{d.rain !== null && d.rain >= 10 ? `${d.rain}%` : ''}</span>
            <span className={styles.muted}>{deg(d.min)}</span>
            <span className={styles.bar}>
              <span style={{ insetInlineStart: `${(d.min - low) / span * 100}%`, width: `${Math.max((d.max - d.min) / span * 100, 6)}%` }} />
            </span>
            <b>{deg(d.max)}</b>
          </div>
        ))}
      </div>

      <div className={styles.details}>
        {details.map(([Icon, label, value]) => (
          <div key={label} className={styles.detail}>
            <span className={styles.muted}><Icon size={14} aria-hidden /> {label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
    </>
  )
}
