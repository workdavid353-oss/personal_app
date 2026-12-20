import type { ReactNode } from 'react'
import styles from './ui.module.css'

interface EmptyStateProps {
  children: ReactNode
  /** Optional button under the text. */
  action?: { label: string; onClick: () => void }
  tone?: 'muted' | 'error'
}

/** One look for every "nothing here", "loading" and "failed to load" message. */
export function EmptyState({ children, action, tone = 'muted' }: EmptyStateProps) {
  return (
    <div className={styles.empty} data-tone={tone} role={tone === 'error' ? 'alert' : undefined}>
      <span>{children}</span>
      {action && (
        <button type="button" className={styles.emptyAction} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}
