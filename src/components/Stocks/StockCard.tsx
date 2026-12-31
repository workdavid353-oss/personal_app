// src/components/Stocks/StockCard.tsx
import { useState } from 'react'
import { RefreshCw, Trash2 } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { useTranslation } from 'react-i18next'
import type { StockData } from './useStocks'
import { money, signed, trend } from '../../lib/format'
import { Num } from '../ui/Num'
import styles from './Stocks.module.css'

interface Props {
  symbol: string
  data: StockData | undefined
  onRemove: (symbol: string) => void
  onRefresh: (symbol: string, force?: boolean) => void
  range: 7 | 30
  onRange: (range: 7 | 30) => void
}

function fmtVol(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(1)}B`
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(0)}K`
  return `${v}`
}

function fmtMktCap(m: number): string {
  if (m >= 1e6) return `$${(m / 1e6).toFixed(1)}T`
  if (m >= 1e3) return `$${(m / 1e3).toFixed(1)}B`
  return `$${m.toFixed(0)}M`
}

function CustomTooltip({ active, payload }: any) {
  const { t } = useTranslation()
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  if (p.close == null) return null
  return (
    <div className={styles.tooltip}>
      <span className={styles.tooltipDate}>{p.date.slice(5)}</span>
      <div className={styles.tooltipRow}><span className={styles.tooltipLabel}>{t('stocks.close')}</span><Num>${p.close.toFixed(2)}</Num></div>
      {p.high != null && <div className={styles.tooltipRow}><span className={styles.tooltipLabel}>{t('stocks.high')}</span><Num className={styles.tooltipHigh}>${p.high.toFixed(2)}</Num></div>}
      {p.low  != null && <div className={styles.tooltipRow}><span className={styles.tooltipLabel}>{t('stocks.low')}</span> <Num className={styles.tooltipLow}>${p.low.toFixed(2)}</Num></div>}
    </div>
  )
}

function shortExchange(ex: string): string {
  if (ex.includes('NASDAQ')) return 'NASDAQ'
  if (ex.includes('NYSE'))   return 'NYSE'
  return ex.split(' ')[0]
}

export default function StockCard({ symbol, data, onRemove, onRefresh, range, onRange }: Props) {
  const [logoError, setLogoError] = useState(false)
  const { t } = useTranslation()
  const isLoading = !data || data.loading
  const change = data?.quote?.changePct
  const color = !change ? 'var(--ink-3)' : change > 0 ? 'var(--up)' : 'var(--down)'
  const chartData = data?.history?.slice(-range) ?? []
  const quote = data?.quote
  const metrics = data?.metrics
  const about = [data?.profile?.exchange && shortExchange(data.profile.exchange), data?.profile?.industry].filter(Boolean).join(' · ')

  const stat = (key: string, value: string) => (
    <div key={key} className={styles.stat}>
      <span className={styles.statLabel}>{t(`stocks.${key}`)}</span>
      <Num className={styles.statValue}>{value}</Num>
    </div>
  )

  return (
    <div className={styles.detail}>
      {data?.profile?.name && (
        <div className={styles.identity}>
          {data.profile.logo && !logoError && <img src={data.profile.logo} alt="" className={styles.logo} onError={() => setLogoError(true)} />}
          <div className={styles.names} dir="ltr">
            <span className={styles.name}>{data.profile.name}</span>
            {about && <span className={styles.about}>{about}</span>}
          </div>
        </div>
      )}

      {isLoading && <div className={styles.status}>{t('common.loading')}</div>}
      {!isLoading && data?.error && <div className={styles.status} data-error>{t(data.error === 'notFound' ? 'stocks.notFound' : 'errors.loadFailed')}</div>}

      {!isLoading && quote && !data.error && (
        <>
          <div className={styles.priceRow}>
            <Num className={styles.price}>${money(quote.price)}</Num>
            <Num trend={trend(quote.changePct)}>{signed(quote.changePct)}%</Num>
            <Num trend={trend(quote.change)}>{signed(quote.change)}</Num>
          </div>

          <div className="chips" role="group" aria-label={t('stocks.range')}>
            {([7, 30] as const).map(r => (
              <button key={r} type="button" className="chip" aria-pressed={range === r} onClick={() => onRange(r)}>{t('stocks.days', { n: r })}</button>
            ))}
          </div>

          {/* Chart */}
          {chartData.length > 0 && (
            <div className={styles.chartWrap} dir="ltr">
              <ResponsiveContainer width="100%" height={140}>
                <AreaChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id={`grad-${symbol}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={color} stopOpacity={0.16} />
                      <stop offset="95%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" hide />
                  <YAxis domain={['auto', 'auto']} hide />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="close" stroke={color} strokeWidth={2}
                    fill={`url(#grad-${symbol})`} dot={false} activeDot={{ r: 3, fill: color }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          {chartData.length === 0 && <div className={styles.chartUnavailable}>{t('stocks.chartUnavailable')}</div>}

          <div className={styles.statsGrid}>
            {stat('open', `$${money(quote.open)}`)}
            {stat('high', `$${money(quote.high)}`)}
            {stat('low', `$${money(quote.low)}`)}
            {stat('prevClose', `$${money(quote.prevClose)}`)}
            {metrics && <>
              {stat('weekHigh', metrics.weekHigh52 != null ? `$${money(metrics.weekHigh52, 0)}` : '–')}
              {stat('weekLow', metrics.weekLow52 != null ? `$${money(metrics.weekLow52, 0)}` : '–')}
              {stat('forwardPE', metrics.forwardPE?.toFixed(1) ?? '–')}
              {stat('eps', metrics.eps?.toFixed(2) ?? '–')}
            </>}
            {stat('volume', fmtVol(quote.volume))}
            {data.profile?.marketCap ? stat('marketCap', fmtMktCap(data.profile.marketCap)) : null}
            {metrics?.beta != null && stat('beta', metrics.beta.toFixed(2))}
          </div>
        </>
      )}

      <div className={styles.actions}>
        <button type="button" className="btn-soft btn-quiet" onClick={() => onRefresh(symbol, true)} disabled={isLoading}>
          <RefreshCw size={18} className={isLoading ? 'spin' : ''} />{t('stocks.refresh')}
        </button>
        <button type="button" className={`btn-soft btn-quiet ${styles.remove}`} onClick={() => onRemove(symbol)}>
          <Trash2 size={18} />{t('stocks.remove')}
        </button>
      </div>
    </div>
  )
}
