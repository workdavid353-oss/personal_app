import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sun, Moon, Monitor, Check } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import type { ThemePref } from '../context/ThemeContext'
import styles from './ThemeMenu.module.css'

const OPTIONS: { pref: ThemePref; icon: typeof Sun }[] = [
  { pref: 'system', icon: Monitor },
  { pref: 'light',  icon: Sun },
  { pref: 'dark',   icon: Moon },
]

/** Topbar button: opens a small System / Light / Dark menu. */
export function ThemeMenu({ buttonClassName }: { buttonClassName: string }) {
  const { t } = useTranslation()
  const { pref, setPref, theme } = useTheme()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const Icon = pref === 'system' ? Monitor : theme === 'dark' ? Moon : Sun

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        className={buttonClassName}
        onClick={() => setOpen(o => !o)}
        title={t('theme.toggle')}
        aria-label={t('theme.toggle')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon size={14} />
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          {OPTIONS.map(({ pref: p, icon: OptIcon }) => (
            <button
              key={p}
              role="menuitemradio"
              aria-checked={pref === p}
              className={styles.item}
              onClick={() => { setPref(p); setOpen(false) }}
            >
              <OptIcon size={14} />
              <span>{t(`theme.${p}`)}</span>
              {pref === p && <Check size={13} className={styles.check} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
