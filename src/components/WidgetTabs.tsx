import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckSquare, CloudSun, Newspaper, Sparkles, FileText, TrendingUp, Globe, BookOpen, GraduationCap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { WidgetKey } from '../context/WidgetSettingsContext'
import styles from './WidgetTabs.module.css'

const ICONS: Record<WidgetKey, LucideIcon> = {
  todos: CheckSquare, weather: CloudSun, news: Newspaper, newsDigest: Sparkles, notes: FileText,
  stocks: TrendingUp, bankRates: Globe, wiki: BookOpen, spanishReader: GraduationCap,
}

// Kept outside the component so returning from another page reopens the same widget.
let lastWidget: WidgetKey | null = null

interface Props {
  keys: WidgetKey[]
  /** The sideways-scrolling container; each slide inside it has data-widget={key}. */
  pagerRef: RefObject<HTMLDivElement | null>
}

/** Phones only: bottom icon bar that follows the swiped widget and jumps to one on tap. */
export function WidgetTabs({ keys, pagerRef }: Props) {
  const { t } = useTranslation()
  const [active, setActive] = useState<WidgetKey | undefined>(keys[0])
  const userMoved = useRef(false)
  const order = keys.join(',')

  function slide(key: string) {
    return pagerRef.current?.querySelector<HTMLElement>(`[data-widget="${key}"]`)
  }

  // On open, and again when the saved layout arrives: show the last used widget, else the first.
  useLayoutEffect(() => {
    const all = order.split(',')
    const target = lastWidget && all.includes(lastWidget) ? lastWidget : all[0]
    slide(target)?.scrollIntoView({ behavior: 'instant', inline: 'start', block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order])

  useEffect(() => {
    const pager = pagerRef.current
    if (!pager) return
    const markMoved = () => { userMoved.current = true }
    pager.addEventListener('touchstart', markMoved, { passive: true })
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const key = (entry.target as HTMLElement).dataset.widget as WidgetKey
        setActive(key)
        if (userMoved.current) lastWidget = key
      }
    }, { root: pager, threshold: 0.6 })
    pager.querySelectorAll('[data-widget]').forEach(el => observer.observe(el))
    return () => { observer.disconnect(); pager.removeEventListener('touchstart', markMoved) }
  }, [order, pagerRef])

  function goTo(key: WidgetKey) {
    userMoved.current = true
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    slide(key)?.scrollIntoView({ behavior: calm ? 'instant' : 'smooth', inline: 'start', block: 'nearest' })
  }

  return (
    <nav className={styles.tabs} aria-label={t('settings.widgets')}>
      {keys.map(key => {
        const Icon = ICONS[key]
        return (
          <button
            key={key}
            className={styles.tab}
            aria-label={t(`widgets.${key}`)}
            aria-current={active === key ? 'true' : undefined}
            onClick={() => goTo(key)}
          >
            <Icon size={20} />
          </button>
        )
      })}
    </nav>
  )
}
