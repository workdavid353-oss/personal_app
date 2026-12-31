import { useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import styles from './News.module.css'
import { friendlyError } from '../../lib/errors'
import { timeAgo } from '../../lib/format'
import { EmptyState } from '../ui/EmptyState'

interface NewsItem {
  id: number
  channel: string
  channel_title: string | null
  text: string | null
  image_url: string | null
  telegram_link: string
  published_at: string
}

/** `chips` = the switch between the news screens, on phones. */
export default function News({ chips }: { chips?: ReactNode }) {
  const { t } = useTranslation()
  const [items, setItems] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterChannel, setFilterChannel] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  useEffect(() => {
    fetchNews()

    const channel = supabase
      .channel('news-changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'table_news' }, payload => {
        setItems(prev => [payload.new as NewsItem, ...prev])
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  async function fetchNews() {
    setLoading(true)
    const { data, error } = await supabase
      .from('table_news')
      .select('*')
      .order('published_at', { ascending: false })
      .limit(100)
    if (error) setError(friendlyError(error, 'errors.loadFailed'))
    else { setError(null); setItems(data ?? []) }
    setLoading(false)
  }

  const channels = Array.from(
    new Map(items.map(i => [i.channel, i.channel_title || i.channel])).entries()
  )

  const visible = filterChannel ? items.filter(i => i.channel === filterChannel) : items

  const refreshBtn = (className: string) => (
    <button type="button" className={className} onClick={fetchNews} disabled={loading} title={t('news.refresh')} aria-label={t('news.refresh')}>
      <RefreshCw size={16} className={loading ? 'spin' : ''} />
    </button>
  )

  return (
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('news.title')}</h2>
        <div className="card-tools">{refreshBtn('tool')}</div>
      </div>
      {chips && <div className="news-bar">{chips}{refreshBtn('chip')}</div>}

      {channels.length > 1 && (
        <div className={`chips ${styles.channels}`}>
          <button type="button" className="chip" aria-pressed={!filterChannel} onClick={() => setFilterChannel(null)}>{t('news.all')}</button>
          {channels.map(([ch, title]) => (
            <button key={ch} type="button" className="chip" aria-pressed={filterChannel === ch} onClick={() => setFilterChannel(filterChannel === ch ? null : ch)}>{title}</button>
          ))}
        </div>
      )}

      <div className={styles.list}>
        {error && <div className={styles.item}><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: fetchNews }}>{error}</EmptyState></div>}
        {!error && visible.length === 0 && (
          <div className={styles.item}><EmptyState>{loading ? t('common.loading') : <>{t('news.noNews')}<br />{t('news.runScript')}</>}</EmptyState></div>
        )}

        {visible.map(item => {
          const isExpanded = expandedId === item.id
          const isLong = (item.text?.length ?? 0) > 160
          return (
            <article key={item.id} className={styles.item}>
              {item.image_url && (
                <img src={item.image_url} alt="" className={styles.image} loading="lazy" onError={e => { e.currentTarget.style.display = 'none' }} />
              )}
              <div className={styles.meta}>
                <b>{item.channel_title || item.channel}</b>
                <span>{timeAgo(item.published_at, t)}</span>
              </div>
              {item.text && <p className={styles.text} data-short={(!isExpanded && isLong) || undefined} dir="auto">{item.text}</p>}
              <div className={styles.links}>
                {isLong && (
                  <button type="button" aria-expanded={isExpanded} onClick={() => setExpandedId(isExpanded ? null : item.id)}>
                    {t(isExpanded ? 'news.readLess' : 'news.readMore')}
                  </button>
                )}
                <a href={item.telegram_link} target="_blank" rel="noopener noreferrer">{t('news.openTelegram')}</a>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
