import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { money, signed, trend } from '../../lib/format'
import { EmptyState } from '../ui/EmptyState'
import { Num } from '../ui/Num'
import { useGoldDeals, useGoldPrices } from './useGold'
import styles from './GoldCard.module.css'

/** Price per gram for each purity, and the way to the items for sale. */
export function GoldCard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { prices, loading, error, refresh } = useGoldPrices()
  const deals = useGoldDeals()

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">{t('gold.title')}</h2>
        <span className="card-subtitle">{t('gold.perGram')}</span>
        <div className="card-tools">
          <button type="button" className="tool" onClick={refresh} disabled={loading} title={t('common.refresh')} aria-label={t('common.refresh')}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {error && <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refresh }}>{error}</EmptyState>}
      {!error && prices.length === 0 && <EmptyState>{t(loading ? 'common.loading' : 'bankRates.empty')}</EmptyState>}
      <div className={styles.prices}>
        {prices.map(p => (
          <div key={`${p.karat}-${p.currency}`}>
            <Num className={styles.karat}>{p.karat}K</Num>
            <Num className={styles.price}>{money(p.price)}</Num>
            {p.change_pct !== null && <Num className={styles.change} trend={trend(p.change_pct)}>{signed(p.change_pct)}%</Num>}
          </div>
        ))}
      </div>

      <button type="button" className={`btn-soft ${styles.deals}`} onClick={() => navigate('/gold-items')}>
        {deals.loading || deals.error ? t('gold.seeDeals') : t('gold.deals', { count: deals.deals.length })}
      </button>
    </div>
  )
}
