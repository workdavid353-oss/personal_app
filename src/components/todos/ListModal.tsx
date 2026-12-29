import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TodoList } from '../../lib/supabase'
import { Modal } from '../ui/Modal'
import { confirmDialog } from '../ui/confirm'
import { LIST_COLORS, listColor } from './useTodoLists'
import styles from './Todos.module.css'

interface Props {
  list: TodoList | null   // null = new list
  onSave: (name: string, color: string) => Promise<boolean>
  onDelete: () => Promise<boolean>
  onClose: () => void
}

export function ListModal({ list, onSave, onDelete, onClose }: Props) {
  const { t } = useTranslation()
  const [name, setName] = useState(list?.name ?? '')
  const [color, setColor] = useState(list?.color ?? LIST_COLORS[0])
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    if (await onSave(name.trim(), color)) onClose()
    else setBusy(false)
  }

  async function remove() {
    const ok = await confirmDialog({ title: t('todos.deleteListTitle', { name: list!.name }), body: t('todos.deleteListBody'), danger: true })
    if (ok && await onDelete()) onClose()
  }

  return (
    <Modal title={t(list ? 'todos.editList' : 'todos.newList')} onClose={onClose} onSubmit={submit} width={360}>
      <input className={styles.input} value={name} maxLength={60} autoFocus onChange={e => setName(e.target.value)} placeholder={t('todos.listName')} aria-label={t('todos.listName')} />
      <div className={styles.swatches}>
        {LIST_COLORS.map(c => (
          <button key={c} type="button" className={styles.swatch} style={{ background: listColor(c) }} aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} />
        ))}
      </div>
      <div className={styles.modalActions}>
        {list ? <button type="button" className={styles.dangerBtn} onClick={remove}>{t('common.delete')}</button> : <span />}
        <div className={styles.actionPair}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className={styles.submitBtn} disabled={!name.trim() || busy}>{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  )
}
