import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { shareHook } from '../../lib/shareHook'

export interface GoldPrice {
  karat: number
  currency: string
  price: number
  prev_price: number | null
  change: number | null
  change_pct: number | null
  fetched_at: string
}

export interface GoldDeal {
  description: string
  price: number
  real_price: number
  delta: number
  karats: string
  weight: number
  url: string | null
  image_url?: string | null
}

function useRpc<T>(active: boolean, load: () => PromiseLike<{ data: unknown; error: unknown }>) {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error } = await load()
      if (error) setError(friendlyError(error, 'errors.loadFailed'))
      else setRows((data ?? []) as T[])
    } catch (e) {
      setError(friendlyError(e, 'errors.loadFailed'))
    }
    setLoading(false)
  }, [load])

  useEffect(() => { if (active) refresh() }, [active, refresh])
  return { rows, loading, error, refresh }
}

const loadPrices = () => supabase.rpc('get_gold_price_summary')
const loadDeals = () => supabase.rpc('get_gold_deals').limit(1000)

/** Price per gram, highest purity first. */
export const [GoldPricesProvider, useGoldPrices] = shareHook((active: boolean) => {
  const { rows, ...rest } = useRpc<GoldPrice>(active, loadPrices)
  return { prices: [...rows].sort((a, b) => b.karat - a.karat), ...rest }
})

/** Items for sale below the value of their gold. */
export const [GoldDealsProvider, useGoldDeals] = shareHook((active: boolean) => {
  const { rows, ...rest } = useRpc<GoldDeal>(active, loadDeals)
  return { deals: rows, ...rest }
})
