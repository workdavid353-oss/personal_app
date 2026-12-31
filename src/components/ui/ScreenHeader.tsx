import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Menu, X } from 'lucide-react'
import { useOpenMenu } from '../../context/MenuContext'
import styles from './ScreenHeader.module.css'

/** Top of every phone screen and of the separate pages. Without children it shows the menu button. */
export function ScreenHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {sub && <div className={styles.sub}>{sub}</div>}
      </div>
      <div className={styles.buttons}>{children ?? <MenuButton />}</div>
    </header>
  )
}

export function MenuButton() {
  const { t } = useTranslation()
  const openMenu = useOpenMenu()
  return (
    <button type="button" className="icon-btn" onClick={openMenu} aria-label={t('nav.menu')} aria-controls="app-sidebar">
      <Menu size={20} />
    </button>
  )
}

/** Goes back to where the page was opened from, or to the dashboard when it was opened directly. */
export function CloseButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <button type="button" className="icon-btn" aria-label={t('common.close')}
      onClick={() => { if (window.history.state?.idx > 0) navigate(-1); else navigate('/') }}>
      <X size={20} />
    </button>
  )
}
