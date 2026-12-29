import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '../ui/Modal'
import styles from './Sidebar.module.css'

/** Name of a new or existing category. */
export function GroupModal({ name: initial, onSave, onClose }: { name: string | null; onSave: (name: string) => Promise<boolean>; onClose: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial ?? '')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    if (await onSave(name.trim())) onClose()
    else setBusy(false)
  }

  return (
    <Modal title={t(initial === null ? 'sidebar.newCategoryTitle' : 'sidebar.editCategoryTitle')} onClose={onClose} onSubmit={submit} width={360}>
      <label className={styles.field}>
        <span className={styles.label}>{t('sidebar.categoryName')}</span>
        <input className={styles.input} value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus />
      </label>
      <div className={styles.modalActions}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className={styles.saveBtn} disabled={!name.trim() || busy}>{t('common.save')}</button>
      </div>
    </Modal>
  )
}

/** Asks for the master password. `unlock` checks it; `onUnlocked` continues what the user was doing. */
export function UnlockModal({ unlock, onUnlocked, onClose }: { unlock: (pw: string) => Promise<boolean>; onUnlocked: (pw: string) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    if (await unlock(password)) { onClose(); onUnlocked(password) }
    else { setWrong(true); setBusy(false) }
  }

  return (
    <Modal title={t('sidebar.unlockTitle')} onClose={onClose} onSubmit={submit} width={360}>
      <label className={styles.field}>
        <span className={styles.label}>{t('sidebar.masterPassword')}</span>
        <input className={styles.input} type="password" value={password} dir="ltr" autoComplete="off" autoFocus aria-invalid={wrong}
          onChange={e => { setPassword(e.target.value); setWrong(false) }} />
        {wrong
          ? <span className={styles.fieldError} role="alert">{t('sidebar.masterWrong')}</span>
          : <span className={styles.hint}>{t('sidebar.unlockHint')}</span>}
      </label>
      <div className={styles.modalActions}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className={styles.saveBtn} disabled={!password || busy}>{t(busy ? 'common.loading' : 'sidebar.unlock')}</button>
      </div>
    </Modal>
  )
}
