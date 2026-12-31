import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWidgetSettings } from '../../context/WidgetSettingsContext'
import { useLang } from '../../context/LangContext'
import { friendlyError } from '../../lib/errors'
import { shareHook } from '../../lib/shareHook'
import { toast } from '../ui/toast'
import { FALLBACK_LOCATION, LocationNotFound, loadFavorites, loadWeather, storeFavorites } from './api'
import type { SavedLocation, Weather } from './api'

const REFRESH_AFTER = 30 * 60_000

/** The forecast on screen, and which place it is for. */
function useWeatherData(active: boolean) {
  const { t } = useTranslation()
  const { lang } = useLang()
  const { widgetPrefs, prefsLoaded } = useWidgetSettings()

  const [data, setData] = useState<Weather | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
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
    if (!active || !prefsLoaded) return
    const saved = widgetPrefs.weather?.defaultLocation?.trim() || favorites[0]?.name
    if (saved) {
      void show(saved).then(ok => { if (!ok) void show(FALLBACK_LOCATION) })
    } else {
      void show(FALLBACK_LOCATION)
      showHere(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, prefsLoaded])

  // ── refresh: when the language changes, and when the app is opened again after a while ──
  const current = useRef<Weather | null>(null)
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

  function updateFavorites(list: SavedLocation[]) {
    setFavorites(list)
    storeFavorites(list)
  }

  const favorite = data && favorites.find(f => f.name === data.query)
  const name = favorite?.label ?? data?.name ?? ''
  const retry = () => { void show(data?.query ?? (widgetPrefs.weather?.defaultLocation?.trim() || FALLBACK_LOCATION), data?.name) }

  return { data, name, loading, error, favorites, favorite, geoLoading, show, showHere, updateFavorites, retry }
}

export const [WeatherProvider, useWeather] = shareHook(useWeatherData)
