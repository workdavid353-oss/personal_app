import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import { shareHook } from '../../lib/shareHook'

const PAGE_SIZE = 20

export interface DigestItem {
  id: number
  run_at: string
  title: string
  category: string
  summary: string
  sources: string
  msg_count: number
  image_url: string | null
  created_at: string
}

function useDigestData(active: boolean) {
  const [items, setItems] = useState<DigestItem[]>([])
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error } = await supabase
      .from('table_news_digest')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1) // one extra, to know whether there is more to show

    if (error) setError(friendlyError(error, 'errors.loadFailed'))
    else {
      const items = data as DigestItem[]
      setItems(items.slice(0, limit))
      setHasMore(items.length > limit)
    }
    setLoading(false)
  }, [limit])

  useEffect(() => { if (active) refresh() }, [active, refresh])

  const showMore = () => setLimit(items.length + PAGE_SIZE)
  return { items, hasMore, loading, error, refresh, showMore }
}

export const [DigestProvider, useDigest] = shareHook(useDigestData)
