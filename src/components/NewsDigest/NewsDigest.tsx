import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { timeAgo } from '../../lib/format'
import { EmptyState } from '../ui/EmptyState'
import { useDigest } from './useDigest'
import styles from './NewsDigest.module.css'

interface Source { channel: string; link: string }

function parseSources(raw: string): Source[] {
  try { return JSON.parse(raw) } catch { return [] }
}

/** `chips` = the switch between the news screens, on phones. */
export default function NewsDigest({ chips }: { chips?: ReactNode }) {
  const { t } = useTranslation()
  const { items, hasMore, loading, error, refresh, showMore } = useDigest()

  const refreshBtn = (className: string) => (
    <button type="button" className={className} onClick={refresh} disabled={loading} title={t('common.refresh')} aria-label={t('common.refresh')}>
      <RefreshCw size={16} className={loading ? 'spin' : ''} />
    </button>
  )

  return (
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('newsDigest.title')}</h2>
        <span className="card-subtitle">{t('newsDigest.byAi')}</span>
        <div className="card-tools">{refreshBtn('tool')}</div>
      </div>
      {chips && <div className="news-bar">{chips}{refreshBtn('chip')}</div>}

      <div className={styles.list}>
        {error && <div className={styles.story}><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refresh }}>{error}</EmptyState></div>}
        {!error && items.length === 0 && <div className={styles.story}><EmptyState>{t(loading ? 'common.loading' : 'newsDigest.empty')}</EmptyState></div>}

        {items.map(item => {
          const sources = parseSources(item.sources)
          return (
            <article key={item.id} className={styles.story}>
              {item.image_url && (
                <img src={item.image_url} alt="" className={styles.image} loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} />
              )}
              <div className={styles.meta}><bdi>{item.category}</bdi> · {timeAgo(item.created_at, t)}</div>
              <h3 className={styles.title} dir="auto">{item.title}</h3>
              <p className={styles.summary} dir="auto">{item.summary}</p>
              {sources.length > 0 && (
                <div className={styles.sources}>
                  {sources.map((s, i) => <a key={i} href={s.link} target="_blank" rel="noopener noreferrer">{s.channel}</a>)}
                </div>
              )}
            </article>
          )
        })}

        {hasMore && (
          <button type="button" className={`btn-soft ${styles.more}`} onClick={showMore} disabled={loading}>
            {t(loading ? 'common.loading' : 'newsDigest.showMore')}
          </button>
        )}
      </div>
    </div>
  )
}
