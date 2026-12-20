import { useEffect, useRef } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import styles from './ui.module.css'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** When set, the modal box is a <form> and Enter submits it. */
  onSubmit?: (e: FormEvent) => void
  width?: number
  /** Role for screen readers; ConfirmDialog uses alertdialog. */
  role?: 'dialog' | 'alertdialog'
}

/**
 * Shared modal: portal to <body> (escapes transformed ancestors), Escape and
 * backdrop click close it, focus returns to the opener on close.
 */
export function Modal({ title, onClose, children, onSubmit, width = 440, role = 'dialog' }: ModalProps) {
  const { t } = useTranslation()
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onCloseRef.current() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [])

  const boxProps = {
    className: styles.modal,
    style: { maxWidth: width },
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    role,
    'aria-modal': true,
    'aria-label': title,
  }

  const content = (
    <>
      <div className={styles.modalHeader}>
        <span className={styles.modalTitle}>{title}</span>
        <button type="button" className={styles.modalClose} onClick={onClose} aria-label={t('common.close')}>
          <X size={15} />
        </button>
      </div>
      {children}
    </>
  )

  return createPortal(
    <div className={styles.overlay} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      {onSubmit
        ? <form {...boxProps} onSubmit={onSubmit}>{content}</form>
        : <div {...boxProps}>{content}</div>}
    </div>,
    document.body,
  )
}
