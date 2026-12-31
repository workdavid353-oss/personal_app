import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, ImageOff, RefreshCw, Search } from 'lucide-react'
import { money, signed, trend } from '../lib/format'
import { EmptyState } from '../components/ui/EmptyState'
import { Num } from '../components/ui/Num'
import { CloseButton, ScreenHeader } from '../components/ui/ScreenHeader'
import { useGoldDeals, useGoldPrices } from '../components/Gold/useGold'
import type { GoldDeal } from '../components/Gold/useGold'
import styles from './GoldItemsPage.module.css'

type SortKey = 'delta' | 'price' | 'weight' | 'karats' | 'real_price' | 'description'
type SortDir = 'asc' | 'desc'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'delta',       label: 'gold.profit' },
  { key: 'price',       label: 'gold.price' },
  { key: 'weight',      label: 'gold.weight' },
  { key: 'karats',      label: 'gold.purity' },
  { key: 'real_price',  label: 'gold.goldValue' },
  { key: 'description', label: 'gold.name' },
]

export default function GoldItemsPage() {
  const { t } = useTranslation()
  const { deals, loading, error, refresh } = useGoldDeals()
  const [sortKey, setSortKey] = useState<SortKey>('delta')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [query, setQuery] = useState('')

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return deals
    return deals.filter(item =>
      item.description?.toLowerCase().includes(q) ||
      item.karats?.toLowerCase().includes(q)
    )
  }, [deals, query])

  const sorted = [...filtered].sort((a, b) => {
    const av = a[sortKey]
    const bv = b[sortKey]
    if (av == null) return 1
    if (bv == null) return -1
    const cmp = av < bv ? -1 : av > bv ? 1 : 0
    return sortDir === 'asc' ? cmp : -cmp
  })

  return (
    <div className={styles.page}>
      <ScreenHeader title={t('gold.seeDeals')} sub={loading || error ? undefined : t('gold.deals', { count: deals.length })}>
        <button type="button" className="icon-btn" onClick={refresh} disabled={loading} title={t('common.refresh')} aria-label={t('common.refresh')}>
          <RefreshCw size={18} className={loading ? 'spin' : ''} />
        </button>
        <CloseButton />
      </ScreenHeader>

      <Calculator />

      <div className="field-box">
        <Search size={18} aria-hidden />
        <input type="search" placeholder={t('gold.search')} aria-label={t('gold.search')} value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      <div className="chips">
        {SORTS.map(({ key, label }) => {
          const on = sortKey === key
          const Arrow = sortDir === 'asc' ? ArrowUp : ArrowDown
          return (
            <button key={key} type="button" className="chip" aria-pressed={on} onClick={() => handleSort(key)}>
              {t(label)}
              {on && <Arrow size={16} aria-label={t(sortDir === 'asc' ? 'gold.ascending' : 'gold.descending')} />}
            </button>
          )
        })}
      </div>

      {error && <div className="card"><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refresh }}>{error}</EmptyState></div>}
      {!error && sorted.length === 0 && <div className="card"><EmptyState>{t(loading ? 'common.loading' : 'gold.noDeals')}</EmptyState></div>}
      {!error && (
        <div className={styles.grid}>
          {sorted.map((item, i) => <Deal key={item.url ?? i} item={item} />)}
        </div>
      )}
    </div>
  )
}

/** The whole card opens the listing. */
function Deal({ item }: { item: GoldDeal }) {
  const { t } = useTranslation()
  const [broken, setBroken] = useState(false)
  const content = (
    <>
      <span className={styles.picture}>
        {item.image_url && !broken
          ? <img src={item.image_url} alt="" loading="lazy" onError={() => setBroken(true)} />
          : <ImageOff size={24} aria-hidden />}
      </span>
      <span className={styles.itemBody}>
        <span className={styles.name} dir="auto">{item.description}</span>
        <span className={styles.meta}><bdi>{item.karats}</bdi> · {t('gold.grams', { n: item.weight })}</span>
        <span className={styles.meta}>{t('gold.goldValue')} <Num>₪{money(item.real_price, 0)}</Num></span>
        <span className={styles.prices}>
          <Num className={styles.price}>₪{money(item.price, 0)}</Num>
          <Num className={styles.profit} trend={trend(item.delta)}>{signed(item.delta, 0).replace(/^([+−]?)/, '$1₪')}</Num>
        </span>
      </span>
    </>
  )
  return item.url
    ? <a className={styles.item} href={item.url} target="_blank" rel="noopener noreferrer">{content}</a>
    : <div className={styles.item}>{content}</div>
}

function Calculator() {
  const { t } = useTranslation()
  const { prices, loading, error, refresh } = useGoldPrices()
  const [weight, setWeight] = useState('10')
  const [karat, setKarat] = useState<number | null>(null)

  const row = prices.find(p => p.karat === karat) ?? prices.find(p => p.karat === 18) ?? prices[0]
  const value = parseFloat(weight) * (row?.price ?? NaN)

  return (
    <section className="card">
      <h2 className="card-title">{t('gold.worth')}</h2>
      {!row && (error
        ? <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refresh }}>{error}</EmptyState>
        : <EmptyState>{t(loading ? 'common.loading' : 'bankRates.empty')}</EmptyState>)}
      {row && (
        <>
          <div className={styles.calc}>
            <label>
              <span className={styles.label}>{t('gold.weight')} ({t('gold.gramUnit')})</span>
              <input type="number" inputMode="decimal" min="0" placeholder="0" value={weight} onChange={e => setWeight(e.target.value)} dir="ltr" />
            </label>
            <label>
              <span className={styles.label}>{t('gold.purity')}</span>
              <select value={row.karat} onChange={e => setKarat(Number(e.target.value))} dir="ltr">
                {prices.map(p => <option key={p.karat} value={p.karat}>{p.karat}K</option>)}
              </select>
            </label>
            <div className={styles.result} aria-live="polite">
              <span className={styles.label}>{t('gold.value')}</span>
              <Num className={styles.worth}>{isNaN(value) ? '–' : `₪${money(value, 0)}`}</Num>
            </div>
          </div>
          <div className={styles.hint}><Num>{row.karat}K</Num>: <Num>₪{money(row.price)}</Num> · {t('gold.perGram')}</div>
        </>
      )}
    </section>
  )
}
