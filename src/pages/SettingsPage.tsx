// src/pages/SettingsPage.tsx
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Languages, ChevronRight, Check,
  CheckSquare, CloudSun, Newspaper, Sparkles, FileText, TrendingUp, Globe, BookOpen, MapPin,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLang } from '../context/LangContext'
import { useWidgetSettings } from '../context/WidgetSettingsContext'
import type { WidgetKey } from '../context/WidgetSettingsContext'
import { useLocation } from 'react-router-dom'
import { CloseButton, ScreenHeader } from '../components/ui/ScreenHeader'
import { ThemeMenu } from '../components/ThemeMenu'
import { ReminderSettings } from '../components/ReminderSettings'
import styles from './SettingsPage.module.css'

const WIDGET_META: Record<WidgetKey, { icon: LucideIcon }> = {
  todos:         { icon: CheckSquare },
  weather:       { icon: CloudSun },
  news:          { icon: Newspaper },
  newsDigest:    { icon: Sparkles },
  notes:         { icon: FileText },
  stocks:        { icon: TrendingUp },
  bankRates:     { icon: Globe },
  wiki:          { icon: BookOpen },
}
const WIDGET_KEYS = Object.keys(WIDGET_META) as WidgetKey[]

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`${styles.switch} ${checked ? styles.switchOn : ''}`}
      onClick={onChange}
    >
      <span className={styles.switchThumb} />
    </button>
  )
}

function RowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className={styles.rowIcon}>
      <Icon size={20} aria-hidden />
    </span>
  )
}

export default function SettingsPage() {
  const { t } = useTranslation()
  const { lang, toggleLang } = useLang()
  const { widgets, toggle, widgetPrefs, prefsLoaded, updateWidgetPref } = useWidgetSettings()

  const [location, setLocation] = useState(widgetPrefs.weather?.defaultLocation ?? '')
  const [saved, setSaved] = useState(false)

  // Opened directly: the saved location arrives after the first render.
  useEffect(() => {
    if (prefsLoaded) setLocation(widgetPrefs.weather?.defaultLocation ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsLoaded])

  // The phone menu opens a certain part: /settings#reminders
  const { hash } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView() }, [hash])

  async function saveLocation() {
    await updateWidgetPref('weather', { ...widgetPrefs.weather, defaultLocation: location.trim() })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <div className={styles.page}>
      <ScreenHeader title={t('settings.title')}><CloseButton /></ScreenHeader>

      {/* General */}
      <div className={styles.section}>
        <h2 className={styles.sectionLabel}>{t('settings.general')}</h2>
        <div className={styles.group}>
          <button className={styles.row} onClick={toggleLang}>
            <RowIcon icon={Languages} />
            <span className={styles.rowText}>
              <span className={styles.rowTitle}>{t('settings.language')}</span>
              <span className={styles.rowSub}>{t('settings.languageDesc')}</span>
            </span>
            <span className={styles.rowValue}>{lang === 'he' ? t('settings.hebrew') : t('settings.english')}</span>
            <ChevronRight size={18} className={styles.rowChevron} />
          </button>
          <ThemeMenu className={styles.row}>
            {(icon, current) => (
              <>
                <span className={styles.rowIcon}>{icon}</span>
                <span className={styles.rowText}><span className={styles.rowTitle}>{t('settings.appearance')}</span></span>
                <span className={styles.rowValue}>{current}</span>
                <ChevronRight size={18} className={styles.rowChevron} />
              </>
            )}
          </ThemeMenu>
        </div>
      </div>

      {/* Widgets */}
      <div className={styles.section} id="widgets">
        <h2 className={styles.sectionLabel}>{t('settings.widgets')}</h2>
        <div className={styles.group}>
          {WIDGET_KEYS.map(key => {
            const meta = WIDGET_META[key]
            return (
              <div className={styles.row} key={key}>
                <RowIcon icon={meta.icon} />
                <span className={styles.rowText}>
                  <span className={styles.rowTitle}>{t(`widgets.${key}`)}</span>
                </span>
                <Switch checked={widgets[key]} onChange={() => toggle(key)} label={t(`widgets.${key}`)} />
              </div>
            )
          })}
        </div>
      </div>

      <ReminderSettings />

      {/* Weather */}
      <div className={styles.section}>
        <h2 className={styles.sectionLabel}>{t('settings.weather')}</h2>
        <div className={styles.group}>
          <div className={styles.rowStacked}>
            <div className={styles.rowStackedHead}>
              <RowIcon icon={MapPin} />
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{t('settings.weatherLocation')}</span>
                <span className={styles.rowSub}>{t('settings.weatherLocationDesc')}</span>
              </span>
            </div>
            <div className={styles.locationRow}>
              <input
                className={styles.input}
                value={location}
                onChange={e => setLocation(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && saveLocation()}
                placeholder={t('settings.weatherLocationPlaceholder')}
                aria-label={t('settings.weatherLocation')}
              />
              <button className={styles.saveBtn} onClick={saveLocation} disabled={!prefsLoaded}>
                {saved ? <Check size={18} aria-label={t('settings.weatherLocationSaved')} /> : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
