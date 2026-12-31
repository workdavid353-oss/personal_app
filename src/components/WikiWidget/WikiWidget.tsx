import { useState, useEffect, useCallback } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { RefreshCw, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import { EmptyState } from '../ui/EmptyState'
import styles from '../SpanishReader/SpanishReader.module.css'

type WikiLang = 'en' | 'he'

interface WikiSummary {
  title: string
  description?: string
  extract: string
  thumbnail?: { source: string }
  content_urls: { desktop: { page: string } }
}

export default function WikiWidget({ tabs }: { tabs: ReactNode }): ReactElement {
  const { t } = useTranslation()
  const [lang, setLang] = useState<WikiLang>('en')
  const [article, setArticle] = useState<WikiSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchRandom = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/random/summary`)
      if (!res.ok) throw new Error('fetch failed')
      const data = await res.json() as WikiSummary
      setArticle(data)
    } catch {
      setError(i18n.t('errors.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [lang])

  useEffect(() => { fetchRandom() }, [fetchRandom])

  function switchLang(next: WikiLang) {
    if (next === lang) return
    setArticle(null)
    setLang(next)
  }

  const dir = lang === 'he' ? 'rtl' : 'ltr'

  return (
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('reading.title')}</h2>
        <span className="card-subtitle">{t('reading.wiki')}</span>
      </div>

      {tabs}

      <div className={styles.text}>
        {loading && !article && <EmptyState>{t('common.loading')}</EmptyState>}
        {error && <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: fetchRandom }}>{error}</EmptyState>}
        {article && !error && (
          <div dir={dir} lang={lang}>
            {article.thumbnail && <img className={styles.thumb} src={article.thumbnail.source} alt="" />}
            <h2 className={styles.title}>{article.title}</h2>
            {article.description && <div className={styles.desc}>{article.description}</div>}
            <p className={styles.paragraph}>{article.extract}</p>
          </div>
        )}
        {article && !error && (
          <a className={styles.wikiLink} href={article.content_urls.desktop.page} target="_blank" rel="noopener noreferrer">
            {t('reading.openWiki')} <ExternalLink size={16} aria-hidden />
          </a>
        )}
      </div>

      <div className={styles.options}>
        <h3 className={styles.optionTitle}>{t('reading.articleLang')}</h3>
        <div className={styles.choices}>
          <button type="button" className={styles.choice} aria-pressed={lang === 'he'} onClick={() => switchLang('he')}>עברית</button>
          <button type="button" className={styles.choice} aria-pressed={lang === 'en'} onClick={() => switchLang('en')}>English</button>
        </div>
      </div>

      <div className={styles.listen}>
        <button type="button" className={styles.listenBtn} onClick={fetchRandom} disabled={loading}>
          <RefreshCw size={20} aria-hidden className={loading ? 'spin' : ''} />{t('reading.another')}
        </button>
      </div>
    </div>
  )
}
