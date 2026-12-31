import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeftRight, ChevronDown, RefreshCw, Search, X } from 'lucide-react'
import type { BankRate } from '../../lib/supabase'
import { money, signed, trend } from '../../lib/format'
import { EmptyState } from '../ui/EmptyState'
import { Num } from '../ui/Num'
import { useBankRates } from './useBankRates'
import styles from './BankRates.module.css'

/** Always shown; the rest open with "all currencies". */
const MAIN = ['USD', 'EUR', 'GBP', 'CHF']

export default function BankRates() {
  const { t } = useTranslation()
  const { rates, loading, error, refresh } = useBankRates()
  const [showAll, setShowAll] = useState(false)
  const [query, setQuery] = useState('')
  const [converting, setConverting] = useState(false)
  const [currency, setCurrency] = useState('USD')

  const names = t('bankRates.currencies', { returnObjects: true }) as Record<string, string>
  const nameOf = (code: string) => names[code] ?? code

  const main = MAIN.map(code => rates.find(r => r.currency === code)).filter(r => !!r)
  const others = rates.filter(r => !MAIN.includes(r.currency))
  const q = query.trim().toLowerCase()
  const shown = !showAll ? main
    : [...main, ...others].filter(r => !q || r.currency.toLowerCase().includes(q) || nameOf(r.currency).toLowerCase().includes(q))

  function toggleAll() {
    setShowAll(x => !x)
    setQuery('')
  }

  const refreshBtn = (className: string) => (
    <button type="button" className={className} onClick={refresh} disabled={loading} title={t('bankRates.refresh')} aria-label={t('bankRates.refresh')}>
      <RefreshCw size={16} className={loading ? 'spin' : ''} />
    </button>
  )

  return (
    <div className="card">
      <div className={`card-head ${styles.head}`}>
        <h2 className="card-title">{t('bankRates.title')}</h2>
        <span className="card-subtitle">{t('bankRates.vsIls')}</span>
        <div className="card-tools">{refreshBtn('tool')}</div>
      </div>

      {error && <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refresh }}>{error}</EmptyState>}
      {!error && rates.length === 0 && <EmptyState>{t(loading ? 'common.loading' : 'bankRates.empty')}</EmptyState>}

      {rates.length > 0 && (
        <>
          {showAll && (
            <div className={`field-box ${styles.search}`}>
              <Search size={18} aria-hidden />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('bankRates.search')} aria-label={t('bankRates.search')} />
              {query && <button type="button" className={styles.clear} onClick={() => setQuery('')} aria-label={t('common.clear')}><X size={16} /></button>}
            </div>
          )}

          <div className={styles.list}>
            {shown.map(rate => (
              <button key={rate.currency} type="button" className={styles.row} title={t('bankRates.convert')}
                onClick={() => { setCurrency(rate.currency); setConverting(true) }}>
                <span className={styles.name}>
                  {nameOf(rate.currency)}
                  {rate.unit > 1 && <Num className={styles.unit}>×{rate.unit}</Num>}
                </span>
                <Num className={styles.change} trend={trend(rate.change)}>{signed(rate.change, 3)}</Num>
                <Num className={styles.rate}>{money(rate.rate, 3)}</Num>
              </button>
            ))}
            {shown.length === 0 && <EmptyState>{t('bankRates.empty')}</EmptyState>}
          </div>

          <div className={styles.actions}>
            <button type="button" className="btn-soft btn-quiet" onClick={toggleAll} aria-expanded={showAll}>
              {t(showAll ? 'bankRates.fewer' : 'bankRates.all')}
              <ChevronDown size={18} aria-hidden className={showAll ? styles.flipped : ''} />
            </button>
            <button type="button" className="btn-soft btn-quiet" onClick={() => setConverting(x => !x)} aria-expanded={converting}>
              {t('bankRates.convert')}
            </button>
            {refreshBtn('icon-btn phone-only')}
          </div>

          {converting && <Converter rates={rates} currency={currency} onCurrency={setCurrency} nameOf={nameOf} />}
        </>
      )}
    </div>
  )
}

interface ConverterProps {
  rates: BankRate[]
  currency: string
  onCurrency: (code: string) => void
  nameOf: (code: string) => string
}

function Converter({ rates, currency, onCurrency, nameOf }: ConverterProps) {
  const { t } = useTranslation()
  const [amount, setAmount] = useState('')
  const [fromIls, setFromIls] = useState(false)

  const rate = rates.find(r => r.currency === currency) ?? rates[0]
  // Some currencies are quoted per 100 units.
  const perUnit = rate.rate / rate.unit
  const factor = fromIls ? 1 / perUnit : perUnit
  const value = parseFloat(amount)
  const [from, to] = fromIls ? ['ILS', rate.currency] : [rate.currency, 'ILS']

  return (
    <div className={styles.converter}>
      <div className={styles.convertRow}>
        <label className={styles.amount}>
          <span className={styles.label}>{t('bankRates.amount')}</span>
          <input type="number" inputMode="decimal" min="0" placeholder="0" value={amount} onChange={e => setAmount(e.target.value)} dir="ltr" />
        </label>
        <label className={styles.currency}>
          <span className={styles.label}>{t('bankRates.from')}</span>
          <select value={from} onChange={e => {
            if (e.target.value === 'ILS') setFromIls(true)
            else { onCurrency(e.target.value); setFromIls(false) }
          }}>
            <option value="ILS">{t('bankRates.ils')}</option>
            {rates.map(r => <option key={r.currency} value={r.currency}>{nameOf(r.currency)}</option>)}
          </select>
        </label>
        <button type="button" className={styles.swap} onClick={() => setFromIls(x => !x)} title={t('bankRates.swap')} aria-label={t('bankRates.swap')}>
          <ArrowLeftRight size={18} />
        </button>
      </div>
      <div className={styles.result} aria-live="polite">
        <Num className={styles.resultNum}>{isNaN(value) ? '–' : money(value * factor, fromIls ? 3 : 2)} {to}</Num>
        <Num className={styles.label}>1 {from} = {factor.toFixed(4)} {to}</Num>
      </div>
    </div>
  )
}
