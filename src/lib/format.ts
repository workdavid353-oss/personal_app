/** 1234.5 → "1,234.50" */
export function money(n: number, digits = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Sign first, with a real minus: "+0.021", "−0.64". Show it inside <Num> so Hebrew text can't move the sign. */
export function signed(n: number, digits = 2): string {
  const size = money(Math.abs(n), digits)
  if (!/[1-9]/.test(size)) return size
  return (n > 0 ? '+' : '−') + size
}

/** For data-trend, which colours the number green or red. */
export function trend(n: number | null | undefined): 'up' | 'down' | undefined {
  return !n ? undefined : n > 0 ? 'up' : 'down'
}

export function timeAgo(date: string, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60_000)
  if (minutes < 1) return t('news.now')
  if (minutes < 60) return t('news.minutesAgo', { n: minutes })
  if (minutes < 1440) return t('news.hoursAgo', { n: Math.floor(minutes / 60) })
  return t('news.daysAgo', { n: Math.floor(minutes / 1440) })
}

/** "14:02" */
export function clockTime(date: string | number | Date): string {
  return new Date(date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
