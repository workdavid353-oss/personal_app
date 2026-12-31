import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import styles from './ui.module.css'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** Buttons that stay visible under the scrolling content. */
  footer?: ReactNode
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
export function Modal({ title, onClose, children, footer, onSubmit, width = 440, role = 'dialog' }: ModalProps) {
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

  // The phone keyboard covers the page without resizing it: fit into the part that is still visible.
  const [area, setArea] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const update = () => setArea(view.height < window.innerHeight - 80 && view.scale === 1 ? { top: view.offsetTop, height: view.height } : null)
    update()
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    return () => { view.removeEventListener('resize', update); view.removeEventListener('scroll', update) }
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
        <h2 className={styles.modalTitle}>{title}</h2>
        <button type="button" className={`icon-btn ${styles.modalClose}`} onClick={onClose} aria-label={t('common.close')}>
          <X size={20} />
        </button>
      </div>
      <div className={styles.modalScroll}>{children}</div>
      {footer && <div className={styles.modalFooter}>{footer}</div>}
    </>
  )

  return createPortal(
    <div className={styles.overlay} style={area ? { top: area.top, height: area.height, bottom: 'auto' } : undefined} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      {onSubmit
        ? <form {...boxProps} onSubmit={onSubmit}>{content}</form>
        : <div {...boxProps}>{content}</div>}
    </div>,
    document.body,
  )
}
