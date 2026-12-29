import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from './Modal'
import { dismissToast, subscribeToasts } from './toast'
import type { ToastItem } from './toast'
import { subscribeConfirm } from './confirm'
import type { ConfirmOptions } from './confirm'
import styles from './ui.module.css'

/** Renders the global toasts. Mount once. */
export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([])
  useEffect(() => subscribeToasts(setItems), [])
  if (!items.length) return null
  return (
    <div className={styles.toastStack} role="status" aria-live="polite">
      {items.map(i => (
        <div key={i.id} className={`toast ${i.kind === 'error' ? styles.toastError : ''}`}>
          <span className={styles.toastText}>{i.message}</span>
          {i.action && (
            <button type="button" className={styles.toastAction} onClick={() => { dismissToast(i.id); i.action!.onClick() }}>{i.action.label}</button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Renders the global confirm dialog. Mount once. */
export function ConfirmHost() {
  const { t } = useTranslation()
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)
  useEffect(() => subscribeConfirm(setPending), [])
  if (!pending) return null

  return (
    <Modal title={pending.title} onClose={() => pending.resolve(false)} width={380} role="alertdialog">
      {pending.body && <p className={styles.confirmBody}>{pending.body}</p>}
      <div className={styles.modalActions}>
        <button type="button" className={styles.btnSecondary} onClick={() => pending.resolve(false)}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          autoFocus
          className={pending.danger ? styles.btnDanger : styles.btnPrimary}
          onClick={() => pending.resolve(true)}
        >
          {pending.confirmLabel ?? t('common.delete')}
        </button>
      </div>
    </Modal>
  )
}
