import i18n from '../i18n'

interface MaybeError {
  message?: string
  code?: string
  status?: number
}

/**
 * Turn any error (Supabase, fetch, thrown) into a short message in the user's language.
 * Never shows the raw Supabase/English message. The raw error is logged in dev only.
 */
export function friendlyError(err: unknown, fallbackKey = 'errors.generic'): string {
  if (import.meta.env.DEV) console.error(err)
  const e: MaybeError = typeof err === 'string' ? { message: err } : ((err ?? {}) as MaybeError)
  const code = String(e.code ?? '')
  const msg = String(e.message ?? '').toLowerCase()
  const t = (k: string) => i18n.t(k)

  if (typeof navigator !== 'undefined' && !navigator.onLine) return t('errors.network')
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed'))
    return t('errors.network')
  if (code === 'PGRST301' || msg.includes('jwt') || e.status === 401) return t('errors.session')
  if (code === '42501' || msg.includes('row-level security') || e.status === 403) return t('errors.permission')
  if (code === '23505' || msg.includes('duplicate key')) return t('errors.duplicate')
  if (code === 'PGRST116' || e.status === 404) return t('errors.notFound')
  if (e.status === 429 || msg.includes('rate limit')) return t('errors.rateLimit')
  return t(fallbackKey)
}
