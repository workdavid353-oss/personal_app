/** "example.com" → "https://example.com/". Returns null when it is not a web address. */
export function normalizeUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text || /\s/.test(text)) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`)
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:'
    return isWeb && (url.hostname.includes('.') || url.hostname === 'localhost') ? url.href : null
  } catch { return null }
}

export function hostOf(raw: string): string | null {
  const url = normalizeUrl(raw)
  return url && new URL(url).hostname
}

/** Suggested display name: "https://www.github.com/x" → "Github". */
export function nameFromUrl(raw: string): string {
  const host = hostOf(raw)?.replace(/^www\./, '')
  if (!host || /^[\d.]+$/.test(host)) return host ?? ''
  const name = host.split('.')[0]
  return name.charAt(0).toUpperCase() + name.slice(1)
}
