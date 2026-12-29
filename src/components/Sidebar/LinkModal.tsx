import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Eye, EyeOff, Lock } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { encryptPassword } from '../../lib/crypto'
import { normalizeUrl, nameFromUrl } from './url'
import type { LinkGroup, LinkRow } from './useLinks'
import styles from './Sidebar.module.css'

const NEW_GROUP = 'new'

interface Props {
  link: LinkRow | null            // null = new link
  groupId: number | null          // preselected category
  groups: LinkGroup[]
  masterPassword: string | null
  /** Checks the master password against what is already encrypted, and remembers it when right. */
  unlock: (password: string) => Promise<boolean>
  addGroup: (name: string) => Promise<LinkGroup | null>
  onSave: (data: Partial<LinkRow>) => Promise<boolean>
  onClose: () => void
}

export function LinkModal({ link, groupId, groups, masterPassword, unlock, addGroup, onSave, onClose }: Props) {
  const { t } = useTranslation()
  const [url, setUrl] = useState(link?.link ?? '')
  const [name, setName] = useState(link?.link_name ?? '')
  const [nameTouched, setNameTouched] = useState(!!link)
  const [group, setGroup] = useState(String(link?.group_link_id ?? groupId ?? groups[0]?.id ?? NEW_GROUP))
  const [newGroup, setNewGroup] = useState('')
  const [loginOpen, setLoginOpen] = useState(!!(link?.username || link?.password))
  const [username, setUsername] = useState(link?.username ?? '')
  const [password, setPassword] = useState('')   // only a newly typed password; the saved one is never shown
  const [removePassword, setRemovePassword] = useState(false)
  const [master, setMaster] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState<'url' | 'master' | null>(null)
  const [busy, setBusy] = useState(false)

  const hasSaved = !!link?.password && !removePassword
  const needsMaster = !!password && !masterPassword
  const ready = !!url.trim() && !!name.trim() && (group !== NEW_GROUP || !!newGroup.trim()) && (!needsMaster || !!master)

  function changeUrl(value: string) {
    setUrl(value)
    if (error === 'url') setError(null)
    if (!nameTouched) setName(nameFromUrl(value))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    const href = normalizeUrl(url)
    if (!href) { setError('url'); return }
    setBusy(true)
    try {
      if (needsMaster && !(await unlock(master))) { setError('master'); return }
      let targetId = Number(group)
      if (group === NEW_GROUP) {
        const created = await addGroup(newGroup.trim())
        if (!created) return
        targetId = created.id
        setGroup(String(created.id))   // a retry must not create it twice
      }
      const data: Partial<LinkRow> = { link: href, link_name: name.trim(), group_link_id: targetId, username: username.trim() || null }
      if (password) data.password = await encryptPassword(password, masterPassword ?? master)
      else if (removePassword) data.password = null
      if (await onSave(data)) onClose()
    } finally { setBusy(false) }
  }

  return (
    <Modal title={t(link ? 'sidebar.editLinkTitle' : 'sidebar.newLinkTitle')} onClose={onClose} onSubmit={submit}>
      <label className={styles.field}>
        <span className={styles.label}>{t('sidebar.url')}</span>
        <input className={styles.input} value={url} onChange={e => changeUrl(e.target.value)} placeholder="example.com" dir="ltr"
          inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus={!link} aria-invalid={error === 'url'} />
        {error === 'url' && <span className={styles.fieldError} role="alert">{t('sidebar.badUrl')}</span>}
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('sidebar.displayName')}</span>
        <input className={styles.input} value={name} onChange={e => { setName(e.target.value); setNameTouched(!!e.target.value) }} />
      </label>

      <label className={styles.field}>
        <span className={styles.label}>{t('sidebar.category')}</span>
        <select className={styles.input} value={group} onChange={e => setGroup(e.target.value)}>
          {groups.map(g => <option key={g.id} value={g.id}>{g.group_name}</option>)}
          <option value={NEW_GROUP}>{t('sidebar.newCategoryOption')}</option>
        </select>
      </label>
      {group === NEW_GROUP && (
        <input className={styles.input} value={newGroup} onChange={e => setNewGroup(e.target.value)}
          placeholder={t('sidebar.categoryName')} aria-label={t('sidebar.categoryName')} />
      )}

      <button type="button" className={styles.loginToggle} aria-expanded={loginOpen} onClick={() => setLoginOpen(x => !x)}>
        <Lock size={14} /> {t('sidebar.loginDetails')}
        <ChevronDown size={14} className={`${styles.groupChevron} ${loginOpen ? '' : styles.groupChevronCollapsed}`} />
      </button>

      {loginOpen && (
        <div className={styles.loginBox}>
          <label className={styles.field}>
            <span className={styles.label}>{t('sidebar.username')}</span>
            <input className={styles.input} value={username} onChange={e => setUsername(e.target.value)} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </label>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="link-password">{t('sidebar.password')}</label>
            <div className={styles.passwordRow}>
              <input id="link-password" className={styles.input} type={showPass ? 'text' : 'password'} value={password} dir="ltr" autoComplete="new-password"
                onChange={e => setPassword(e.target.value)} placeholder={hasSaved ? '••••••••' : ''} />
              <button className={styles.eyeBtn} onClick={() => setShowPass(x => !x)} type="button" aria-label={t(showPass ? 'common.hide' : 'common.show')}>
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {hasSaved && !password && (
              <span className={styles.hint}>
                {t('sidebar.passwordKept')}{' '}
                <button type="button" className={styles.textBtn} onClick={() => setRemovePassword(true)}>{t('sidebar.removePassword')}</button>
              </span>
            )}
            {removePassword && !password && (
              <span className={styles.hint}>
                {t('sidebar.passwordWillBeRemoved')}{' '}
                <button type="button" className={styles.textBtn} onClick={() => setRemovePassword(false)}>{t('common.undo')}</button>
              </span>
            )}
          </div>

          {needsMaster && (
            <label className={styles.field}>
              <span className={styles.label}>{t('sidebar.masterPassword')}</span>
              <input className={styles.input} type="password" value={master} dir="ltr" autoComplete="off" aria-invalid={error === 'master'}
                onChange={e => { setMaster(e.target.value); setError(null) }} />
              {error === 'master'
                ? <span className={styles.fieldError} role="alert">{t('sidebar.masterWrong')}</span>
                : <span className={styles.hint}>{t('sidebar.masterHint')}</span>}
            </label>
          )}
        </div>
      )}

      <div className={styles.modalActions}>
        <button type="button" className={styles.cancelBtn} onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className={styles.saveBtn} disabled={!ready || busy}>{t(busy ? 'common.loading' : 'common.save')}</button>
      </div>
    </Modal>
  )
}
