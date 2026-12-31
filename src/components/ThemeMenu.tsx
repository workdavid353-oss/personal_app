import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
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

/** A button that opens a small System / Light / Dark menu above it. */
export function ThemeMenu({ className, children }: { className: string; children?: (icon: ReactNode, current: string) => ReactNode }) {
  const { t } = useTranslation()
  const { pref, setPref } = useTheme()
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

  const Icon = OPTIONS.find(o => o.pref === pref)!.icon
  const current = t(`theme.${pref}`)

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(o => !o)}
        title={t('settings.appearance')}
        aria-label={`${t('settings.appearance')}: ${current}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {children ? children(<Icon size={20} aria-hidden />, current) : <Icon size={20} />}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          {OPTIONS.map(({ pref: p, icon: OptIcon }) => (
            <button
              key={p}
              type="button"
              role="menuitemradio"
              aria-checked={pref === p}
              className={styles.item}
              onClick={() => { setPref(p); setOpen(false) }}
            >
              <OptIcon size={18} />
              <span>{t(`theme.${p}`)}</span>
              {pref === p && <Check size={18} className={styles.check} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
