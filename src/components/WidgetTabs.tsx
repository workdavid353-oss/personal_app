import { useTranslation } from 'react-i18next'
import { useTab } from '../lib/useTab'
import styles from './WidgetTabs.module.css'

/** Phones only: the bar with the five named sections at the bottom of the screen. */
export function WidgetTabs() {
  const { t } = useTranslation()
  const { tabs, tab, go } = useTab()

  return (
    <nav className={styles.tabs} aria-label={t('nav.sections')}>
      {tabs.map(({ key, icon: Icon }) => (
        <button
          key={key}
          type="button"
          className={styles.tab}
          aria-current={tab === key ? 'page' : undefined}
          onClick={() => {
            if (tab === key) document.querySelector('[data-scroller]')?.scrollTo({ top: 0 })
            else go(key)
          }}
        >
          <Icon size={22} aria-hidden />
          {t(`nav.${key}`)}
        </button>
      ))}
    </nav>
  )
}
