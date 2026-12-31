import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import WikiWidget from '../WikiWidget/WikiWidget'
import SpanishReader from '../SpanishReader/SpanishReader'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { ScreenHeader } from '../ui/ScreenHeader'

type Tab = 'wiki' | 'spanish'
const TAB_KEY = 'reading-tab'

interface Props {
  /** False while another screen is open on a phone: stops reading aloud. */
  visible: boolean
  /** Phones: back to the news. Missing when reading is the only news widget. */
  onClose?: () => void
}

/** One widget with two tabs: a random Wikipedia article and the Spanish reader. */
export default function Reading({ visible, onClose }: Props) {
  const { t } = useTranslation()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const [tab, setTab] = useState<Tab>(() => localStorage.getItem(TAB_KEY) === 'spanish' ? 'spanish' : 'wiki')
  // A tab loads when first opened, then stays, so switching back keeps the same article.
  const [opened, setOpened] = useState<Tab[]>([tab])

  function select(next: Tab) {
    setTab(next)
    setOpened(prev => prev.includes(next) ? prev : [...prev, next])
    localStorage.setItem(TAB_KEY, next)
  }

  const tabs = (
    <div className="chips" style={isMobile ? undefined : { marginBottom: 14 }}>
      {(['spanish', 'wiki'] as const).map(key => (
        <button key={key} type="button" className="chip" aria-pressed={tab === key} onClick={() => select(key)}>
          {t('reading.' + key)}
        </button>
      ))}
    </div>
  )

  return (
    <>
      {isMobile && (
        <ScreenHeader title={t('reading.title')} sub={t('reading.' + tab)}>
          {onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button>}
        </ScreenHeader>
      )}
      {opened.includes('wiki') && <div hidden={tab !== 'wiki'}><WikiWidget tabs={tabs} /></div>}
      {opened.includes('spanish') && <div hidden={tab !== 'spanish'}><SpanishReader tabs={tabs} active={visible && tab === 'spanish'} /></div>}
    </>
  )
}
