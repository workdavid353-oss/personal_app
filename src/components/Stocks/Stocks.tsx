// src/components/Stocks/Stocks.tsx
import { lazy, Suspense, useState, useEffect } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useStocks } from './useStocks'
import type { HistoryPoint } from './useStocks'
import { money, signed, trend } from '../../lib/format'
import { EmptyState } from '../ui/EmptyState'
import { Modal } from '../ui/Modal'
import { Num } from '../ui/Num'
import styles from './Stocks.module.css'
import { toastError } from '../ui/toast'

// Pulls in the chart library, so only when a stock is opened.
const StockCard = lazy(() => import('./StockCard'))

const DEFAULT_FAVORITES = ['AAPL', 'TSLA', 'NVDA']

interface DBStock { id: number; symbol: string; sort_order: number }

export default function Stocks() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [dbStocks, setDbStocks] = useState<DBStock[]>([])
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState<7 | 30>(30)
  const [input, setInput] = useState('')
  const [openSymbol, setOpenSymbol] = useState<string | null>(null)

  const favorites = dbStocks.map(s => s.symbol)
  const { stocks, fetchStock, fetchAll } = useStocks(favorites)

  // ── Load from Supabase ──
  useEffect(() => {
    if (!user) return
    async function load() {
      setLoading(true)
      const { data, error } = await supabase
        .from('user_stocks')
        .select('id, symbol, sort_order')
        .eq('user_id', user!.id)
        .order('sort_order')
      if (error) {
        // Don't seed defaults on a failed read: that would re-add stocks the user removed.
        toastError(error, 'errors.loadFailed')
      } else if (data.length > 0) {
        setDbStocks(data)
      } else {
        // Seed defaults for new users
        await seedDefaults()
      }
      setLoading(false)
    }
    load()
  }, [user])

  async function seedDefaults() {
    const rows = DEFAULT_FAVORITES.map((symbol, i) => ({
      user_id: user!.id,
      symbol,
      sort_order: i,
    }))
    // ignoreDuplicates means a racing double-insert (e.g. StrictMode's double effect) is a no-op
    // rather than a second row; re-read the table afterward so both calls converge on the same state.
    const seed = await supabase.from('user_stocks').upsert(rows, { onConflict: 'user_id,symbol', ignoreDuplicates: true })
    if (seed.error) { toastError(seed.error, 'errors.saveFailed'); return }
    const { data } = await supabase
      .from('user_stocks')
      .select('id, symbol, sort_order')
      .eq('user_id', user!.id)
      .order('sort_order')
    if (data) setDbStocks(data)
  }

  // ── Fetch market data when favorites load ──
  useEffect(() => {
    if (favorites.length > 0) fetchAll()
  }, [dbStocks])

  // ── Add stock ──
  async function addStock() {
    const sym = input.trim().toUpperCase()
    if (!sym || favorites.includes(sym)) { setInput(''); return }
    const sort_order = dbStocks.length ? Math.max(...dbStocks.map(s => s.sort_order)) + 1 : 0
    const { data, error } = await supabase
      .from('user_stocks')
      .insert([{ user_id: user!.id, symbol: sym, sort_order }])
      .select('id, symbol, sort_order')
      .single()
    if (error) { toastError(error, 'errors.saveFailed'); return }   // keep the typed symbol
    setDbStocks(prev => [...prev, data])
    setInput('')
  }

  // ── Remove stock ──
  async function removeStock(sym: string) {
    const row = dbStocks.find(s => s.symbol === sym)
    if (!row) return
    const { error } = await supabase.from('user_stocks').delete().eq('id', row.id)
    if (error) { toastError(error, 'errors.deleteFailed'); return }
    setDbStocks(prev => prev.filter(s => s.symbol !== sym))
    setOpenSymbol(null)
  }

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">{t('stocks.title')}</h2>
        <div className="card-tools">
          <button type="button" className="tool" onClick={fetchAll} title={t('stocks.refreshAll')} aria-label={t('stocks.refreshAll')}>
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      <div className={styles.list}>
        {loading && <EmptyState>{t('common.loading')}</EmptyState>}
        {!loading && favorites.length === 0 && <EmptyState>{t('stocks.empty')}</EmptyState>}
        {!loading && favorites.map(sym => {
          const data = stocks[sym]
          const quote = data?.quote
          return (
            <button key={sym} type="button" className={styles.row} onClick={() => setOpenSymbol(sym)} aria-haspopup="dialog">
              <Num className={styles.symbol}>{sym}</Num>
              <span className={styles.line}><Sparkline points={data?.history ?? []} direction={trend(quote?.change)} /></span>
              {quote ? (
                <span className={styles.figures}>
                  <Num className={styles.rowPrice}>${money(quote.price)}</Num>
                  <Num className={styles.rowChange} trend={trend(quote.changePct)}>{signed(quote.changePct)}%</Num>
                </span>
              ) : (
                <span className={styles.rowStatus}>{t(!data || data.loading ? 'common.loading' : data.error === 'notFound' ? 'stocks.notFound' : 'errors.loadFailed')}</span>
              )}
            </button>
          )
        })}
      </div>

      <form className={styles.addRow} onSubmit={e => { e.preventDefault(); void addStock() }}>
        <input
          className={styles.addInput}
          value={input}
          onChange={e => setInput(e.target.value.toUpperCase())}
          placeholder={t('stocks.addPlaceholder')}
          aria-label={t('stocks.addPlaceholder')}
          maxLength={10}
        />
        <button type="submit" className="btn-soft" disabled={!input.trim()} aria-label={t('stocks.add')}><Plus size={18} /></button>
      </form>

      {openSymbol && (
        <Modal title={openSymbol} onClose={() => setOpenSymbol(null)}>
          <Suspense fallback={<EmptyState>{t('common.loading')}</EmptyState>}>
            <StockCard symbol={openSymbol} data={stocks[openSymbol]} onRemove={removeStock} onRefresh={fetchStock} range={range} onRange={setRange} />
          </Suspense>
        </Modal>
      )}
    </div>
  )
}

/** The last 30 closing prices as one small line. */
function Sparkline({ points, direction }: { points: HistoryPoint[]; direction: 'up' | 'down' | undefined }) {
  if (points.length < 2) return null
  const closes = points.map(p => p.close)
  const low = Math.min(...closes)
  const span = Math.max(...closes) - low || 1
  const path = closes.map((c, i) => `${i / (closes.length - 1) * 100},${26 - (c - low) / span * 24}`).join(' ')
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={styles.spark} data-trend={direction} aria-hidden>
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
