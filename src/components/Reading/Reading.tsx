import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import WikiWidget from '../WikiWidget/WikiWidget'
import SpanishReader from '../SpanishReader/SpanishReader'
import styles from './Reading.module.css'

type Tab = 'wiki' | 'spanish'
const TAB_KEY = 'reading-tab'

/** One widget with two tabs: a random Wikipedia article and the Spanish reader. */
export default function Reading() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>(() => localStorage.getItem(TAB_KEY) === 'spanish' ? 'spanish' : 'wiki')
  // A tab loads when first opened, then stays, so switching back keeps the same article.
  const [opened, setOpened] = useState<Tab[]>([tab])

  function select(next: Tab) {
    setTab(next)
    setOpened(prev => prev.includes(next) ? prev : [...prev, next])
    localStorage.setItem(TAB_KEY, next)
  }

  const tabs = (
    <div className={styles.tabs}>
      {(['wiki', 'spanish'] as const).map(key => (
        <button key={key} type="button" className={styles.tab} aria-pressed={tab === key} onClick={() => select(key)}>
          {t('reading.' + key)}
        </button>
      ))}
    </div>
  )

  return (
    <>
      {opened.includes('wiki') && <div hidden={tab !== 'wiki'}><WikiWidget tabs={tabs} /></div>}
      {opened.includes('spanish') && <div hidden={tab !== 'spanish'}><SpanishReader tabs={tabs} active={tab === 'spanish'} /></div>}
    </>
  )
}
