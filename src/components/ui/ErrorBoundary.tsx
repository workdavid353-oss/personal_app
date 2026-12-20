import { Component, useEffect } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'
import styles from './ui.module.css'

interface BoundaryProps {
  children: ReactNode
  fallback: (error: Error, reset: () => void) => ReactNode
  /** Changing this value clears the error (e.g. the route path). */
  resetKey?: unknown
}
interface BoundaryState { error: Error | null; key: unknown }

export class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error) { return { error } }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error(error, info.componentStack)
  }

  reset = () => this.setState({ error: null })

  render() {
    if (this.state.error) return this.props.fallback(this.state.error, this.reset)
    return this.props.children
  }
}

// ─── Widget: one broken widget must not blank the dashboard ───
function WidgetFallback({ reset }: { reset: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="card" role="alert">
      <div className={styles.crash}>
        <span>{t('ui.widgetCrashed')}</span>
        <button type="button" className={styles.btnSecondary} onClick={reset}>{t('ui.retry')}</button>
      </div>
    </div>
  )
}

export function WidgetBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary fallback={(_e, reset) => <WidgetFallback reset={reset} />}>{children}</ErrorBoundary>
}

// ─── Page: also handles "old tab after a new deploy" ───
const RELOADED_KEY = 'chunk-reload-at'

/** A page's code failed to download: usually a new version was deployed while the tab was open. */
export function isChunkError(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|module script failed|Importing a module script|Loading chunk|Failed to fetch/i.test(msg)
}

/** Reload once to pick up the new deploy. At most once every 30s so a real outage can't loop. */
export function reloadForNewVersion(): boolean {
  const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0)
  if (Date.now() - last < 30_000) return false
  sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
  window.location.reload()
  return true
}

export function PageSpinner() {
  const { t } = useTranslation()
  return (
    <div className={styles.pageStatus} role="status">
      <Loader2 size={20} className={styles.spin} aria-hidden />
      <span>{t('common.loading')}</span>
    </div>
  )
}

function PageFallback({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useTranslation()
  const chunk = isChunkError(error)
  const willReload = chunk && Date.now() - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) >= 30_000

  useEffect(() => { if (willReload) reloadForNewVersion() }, [willReload])

  if (willReload) {
    return (
      <div className={styles.pageStatus} role="status">
        <Loader2 size={20} className={styles.spin} aria-hidden />
        <span>{t('ui.updating')}</span>
      </div>
    )
  }
  return (
    <div className={styles.pageStatus} role="alert">
      <span>{t('ui.pageCrashed')}</span>
      <div className={styles.pageStatusActions}>
        <button type="button" className={styles.btnSecondary} onClick={reset}>{t('ui.retry')}</button>
        <button type="button" className={styles.btnPrimary} onClick={() => window.location.reload()}>{t('ui.reload')}</button>
      </div>
    </div>
  )
}

export function PageBoundary({ children, resetKey }: { children: ReactNode; resetKey?: unknown }) {
  return (
    <ErrorBoundary resetKey={resetKey} fallback={(error, reset) => <PageFallback error={error} reset={reset} />}>
      {children}
    </ErrorBoundary>
  )
}
