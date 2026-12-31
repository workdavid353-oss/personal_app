import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { BankRate } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { shareHook } from '../../lib/shareHook'

function useBankRatesData(active: boolean) {
  const [rates, setRates] = useState<BankRate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase.from('table_bank_rates').select('*').order('currency')
    if (error) setError(friendlyError(error, 'errors.loadFailed'))
    else setRates(data as BankRate[])
    setLoading(false)
  }, [])

  useEffect(() => { if (active) refresh() }, [active, refresh])

  const updatedAt = rates.reduce<string | null>((max, r) => !max || r.fetched_at > max ? r.fetched_at : max, null)
  return { rates, updatedAt, loading, error, refresh }
}

export const [BankRatesProvider, useBankRates] = shareHook(useBankRatesData)
