import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal } from 'lucide-react'
import styles from './Sidebar.module.css'

export interface MenuItem {
  label: string
  icon: ReactNode
  onSelect: () => void
  danger?: boolean
}

/** "⋯" button with a small menu. Falsy items are skipped. */
export function RowMenu({ label, items }: { label: string; items: (MenuItem | false)[] }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Rendered in <body> so the scrolling list cannot clip it; kept inside the screen.
  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const b = btnRef.current!.getBoundingClientRect()
    const m = menuRef.current!.getBoundingClientRect()
    const rtl = document.documentElement.dir === 'rtl'
    const left = rtl ? b.left : b.right - m.width
    const below = b.bottom + 4
    setPos({
      left: Math.max(8, Math.min(left, innerWidth - m.width - 8)),
      top: below + m.height > innerHeight - 8 ? Math.max(8, b.top - m.height - 4) : below,
    })
  }, [open])

  useEffect(() => {
    if (!open || !pos) return
    menuRef.current?.querySelector('button')?.focus()
  }, [open, pos])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    function onDown(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) close()
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      setOpen(false)
      btnRef.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = [...menuRef.current!.querySelectorAll('button')]
      const i = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus()
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={styles.rowBtn}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(x => !x)}
      >
        <MoreHorizontal size={18} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          className={styles.menu}
          style={pos ?? { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={onKeyDown}
        >
          {items.filter(i => !!i).map(item => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`${styles.menuItem} ${item.danger ? styles.menuDanger : ''}`}
              onClick={() => { setOpen(false); btnRef.current?.focus(); item.onSelect() }}
            >
              {item.icon}{item.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
