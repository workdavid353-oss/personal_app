import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronDown, Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, Leaf, MapPin, Moon,
  Plus, Search, Sun, Sunrise, Sunset, TriangleAlert, Umbrella, Waves, Wind, X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { EmptyState } from '../ui/EmptyState'
import { Num } from '../ui/Num'
import { ScreenHeader } from '../ui/ScreenHeader'
import { seaLabelKey, skyOf, splitTip, tipFor } from './api'
import type { Sky, Weather as WeatherData } from './api'
import { useWeather } from './useWeather'
import styles from './Weather.module.css'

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
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const { data, name, loading, error, favorites, favorite, geoLoading, show, showHere, updateFavorites, retry } = useWeather()
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  async function submitSearch(e: React.FormEvent) {
    e.preventDefault()
    if (await show(query)) { setQuery(''); setSearchOpen(false) }
  }

  const searchBtn = (className: string, size: number) => (
    <button type="button" className={className} onClick={() => setSearchOpen(x => !x)} title={t('weather.places')} aria-label={t('weather.places')} aria-expanded={searchOpen}>
      {searchOpen ? <X size={size} /> : <Search size={size} />}
    </button>
  )

  return (
    <>
      {isMobile && <ScreenHeader title={t('nav.weather')} sub={name}>{searchBtn('icon-btn', 20)}</ScreenHeader>}
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('widgets.weather')}</h2>
        <div className="card-tools">{searchBtn('tool', 16)}</div>
      </div>

      <div className={styles.body} aria-busy={loading}>
        {searchOpen && (
          <div className={styles.panel}>
            <form className={styles.searchRow} onSubmit={submitSearch}>
              <input className={styles.input} placeholder={t('weather.searchPlaceholder')} aria-label={t('weather.searchPlaceholder')}
                value={query} onChange={e => setQuery(e.target.value)} enterKeyHint="search" autoFocus />
              <button type="submit" className="btn-soft" disabled={!query.trim() || loading}>{t('common.search')}</button>
            </form>
            <div className={styles.panelActions}>
              <button type="button" className="btn-soft btn-quiet" onClick={() => showHere()} disabled={geoLoading}>
                <MapPin size={16} aria-hidden /> {t('weather.currentLocation')}
              </button>
              {data && !favorite && (
                <button type="button" className="btn-soft btn-quiet" onClick={() => updateFavorites([...favorites, { name: data.query, label: data.name }])}>
                  <Plus size={16} aria-hidden /> {t('weather.savePlace', { name: data.name })}
                </button>
              )}
            </div>
          </div>
        )}

        {(favorites.length > 1 || (searchOpen && favorites.length > 0) || (favorites.length === 1 && data && !favorite)) && (
          <div className="chips">
            {favorites.map(f => (
              <span key={f.name} className={styles.place}>
                <button type="button" className="chip" aria-pressed={favorite === f} onClick={() => void show(f.name)}>{f.label}</button>
                {searchOpen && (
                  <button type="button" className="chip" onClick={() => updateFavorites(favorites.filter(x => x !== f))} aria-label={t('weather.removePlace', { name: f.label })}>
                    <X size={16} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {error && <div className={styles.status}><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: retry }}>{error}</EmptyState></div>}
        {!data && loading && <div className={styles.status}><EmptyState>{t('common.loading')}</EmptyState></div>}
        {data && <Forecast key={data.query} data={data} name={name} />}
      </div>
    </div>
    </>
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
    [Wind, t('weather.gusts'), `${Math.round(current.gust_kph)} ${t('weather.kmh')}`],
    [Droplets, t('weather.humidity'), `${current.humidity}%`],
    [Sun, t('weather.uv'), String(Math.round(Math.max(current.uv, ...hours.filter(h => h.time.startsWith(today.date)).map(h => h.uv))))],
    ...(air ? [[Leaf, t('weather.air'), t(`weather.air${Math.min(air, 5)}`)] as [LucideIcon, string, string]] : []),
    [Sunrise, t('weather.sunrise'), data.sunrise],
  ]
  const [headline, advice] = splitTip(t(`weather.${tip.key}`, { time: tip.time }))

  return (
    <>
      <div className={styles.hero}>
        <div className={styles.heroText}>
          <div className={`${styles.placeName} phone-hide`}>{name}</div>
          <Num className={styles.temp}>{deg(current.temp_c)}</Num>
          <div className={styles.headline}>{headline}</div>
          <div>{[advice, current.condition.text, t('weather.feelsLike', { temp: num(current.feelslike_c) })].filter(Boolean).join(' · ')}</div>
          <div>{t('weather.highLow', { max: num(Math.max(today.max, current.temp_c)), min: num(Math.min(today.min, current.temp_c)) })}</div>
        </div>
        <SkyIcon sky={data.sky} day={!!current.is_day} size={76} />
      </div>

      {data.alerts.map(a => (
        <details key={a.identifier ?? a.headline} className={styles.alert}>
          <summary><TriangleAlert size={20} aria-hidden /> <span dir="auto">{a.headline || a.event}</span><ChevronDown size={18} aria-hidden /></summary>
          <p dir="auto">{a.desc}</p>
        </details>
      ))}

      <div className={styles.hours} tabIndex={0} role="group" aria-label={t('weather.next24')}>
        {hours.map((h, i) => (
          <div key={h.time_epoch} className={styles.hour}>
            <span>{i === 0 ? t('weather.now') : h.time.slice(11)}</span>
            <SkyIcon sky={i === 0 ? data.sky : skyOf(h.condition.code)} day={!!(i === 0 ? current : h).is_day} size={22} />
            <Num className={styles.hourTemp}>{deg(i === 0 ? current.temp_c : h.temp_c)}</Num>
            <Num className={styles.rain} data-low={h.chance_of_rain < 30 || undefined}>{h.chance_of_rain}%</Num>
          </div>
        ))}
      </div>

      <div className={styles.week} role="group" aria-label={t('weather.nextDays', { count: days.length })}>
        {days.map((d, i) => (
          <div key={d.date} className={styles.day}>
            <span className={styles.dayName}>{dayName(d.date, i)}</span>
            <SkyIcon sky={d.sky} size={20} />
            <Num className={styles.rain} data-low={(d.rain ?? 0) < 30 || undefined}>{d.rain !== null && d.rain >= 5 ? `${d.rain}%` : ''}</Num>
            <Num className={styles.min}>{deg(d.min)}</Num>
            <span className={styles.bar}>
              <span style={{ insetInlineStart: `${Math.min((d.min - low) / span * 100, 94)}%`, width: `${Math.max((d.max - d.min) / span * 100, 6)}%` }} />
            </span>
            <Num className={styles.max}>{deg(d.max)}</Num>
          </div>
        ))}
      </div>

      <div className={styles.details} data-main>
        {sea && (
          <Detail icon={Waves} label={sea.wave === null ? t('weather.sea') : t('weather.wavesLabel')}
            value={sea.wave === null ? t('weather.water', { temp: num(sea.temp) }) : t('weather.meters', { height: sea.wave.toFixed(1) })}
            note={sea.wave === null ? undefined : `${t(`weather.${seaLabelKey(sea.wave)}`)} · ${t('weather.water', { temp: num(sea.temp) })}`} />
        )}
        <Detail icon={Wind} label={t('weather.wind')} value={`${Math.round(current.wind_kph)} ${t('weather.kmh')}`} />
        <Detail icon={Sunset} label={t('weather.sunset')} value={data.sunset} />
      </div>
      <div className={styles.details}>
        {details.map(([icon, label, value]) => <Detail key={label} icon={icon} label={label} value={value} />)}
      </div>
    </>
  )
}

function Detail({ icon: Icon, label, value, note }: { icon: LucideIcon; label: string; value: string; note?: string }) {
  return (
    <div className={styles.detail}>
      <span className={styles.detailLabel}><Icon size={16} aria-hidden /> {label}</span>
      <b>{value}</b>
      {note && <span className={styles.detailNote}>{note}</span>}
    </div>
  )
}
