import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Globe, KeyRound, Lock, LockOpen, LogOut, Menu, Pencil, Plus, Search, Trash2, User, X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useMasterPassword } from '../../context/MasterPasswordContext'
import { encryptPassword, decryptPassword, isEncrypted } from '../../lib/crypto'
import { confirmDialog } from '../ui/confirm'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { useLinks } from './useLinks'
import type { LinkGroup, LinkRow } from './useLinks'
import { hostOf, normalizeUrl } from './url'
import { RowMenu } from './RowMenu'
import { LinkModal } from './LinkModal'
import { GroupModal, UnlockModal } from './SmallModals'
import styles from './Sidebar.module.css'

const GROUP_PALETTE = [
  'var(--sage)', 'var(--sky)', 'var(--coral)', 'var(--tangerine)',
  'var(--lavender)', 'var(--magenta)', 'var(--lime)',
]
const groupColor = (id: number) => GROUP_PALETTE[Math.abs(id) % GROUP_PALETTE.length]

const OPEN_KEY = 'links-open-groups'
function loadOpenGroups(): Set<number> {
  try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]')) } catch { return new Set() }
}

function Favicon({ url }: { url: string }) {
  const host = hostOf(url)
  const [failed, setFailed] = useState(false)
  if (!host || failed) return <Globe size={16} className={styles.favicon} />
  return <img src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" className={styles.favicon} loading="lazy" onError={() => setFailed(true)} />
}

// ─── Main Sidebar ─────────────────────────────────────────────
interface SidebarProps {
  onToast: (msg: string) => void
  /** Phone drawer state; the open button lives in the app's top bar. */
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
}

export function Sidebar({ onToast, mobileOpen, onMobileOpenChange: setMobileOpen }: SidebarProps) {
  const { t } = useTranslation()
  const { user, signOut } = useAuth()
  const { masterPassword, setMasterPassword } = useMasterPassword()
  const { groups, links, loading, addGroup, patchGroup, removeGroup, moveGroup, addLink, patchLink, removeLink, moveLink } = useLinks(user?.id)

  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [openGroups, setOpenGroups] = useState(loadOpenGroups)
  const [linkModal, setLinkModal] = useState<{ link: LinkRow | null; groupId: number | null } | null>(null)
  const [groupModal, setGroupModal] = useState<{ group: LinkGroup | null } | null>(null)
  const [unlockFor, setUnlockFor] = useState<{ run: (password: string) => void } | null>(null)

  // Desktop: ☰ folds the sidebar to a narrow strip (only the ☰ button). Remembered across visits.
  const [collapsedPref, setCollapsedPref] = useState(() => localStorage.getItem('sidebar-collapsed') === '1')
  const isMobile = useMediaQuery(MOBILE_QUERY)
  // The phone drawer always shows the full sidebar, even if it was collapsed on desktop.
  const collapsed = collapsedPref && !isMobile

  function handleHamburgerClick() {
    if (isMobile) { setMobileOpen(false); return }
    localStorage.setItem('sidebar-collapsed', collapsedPref ? '0' : '1')
    setCollapsedPref(!collapsedPref)
  }

  function setGroupOpen(id: number, open: boolean) {
    setOpenGroups(prev => {
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]))
      return next
    })
  }

  // Drawer: Escape closes it, unless it is meant for an open menu or dialog.
  useEffect(() => {
    if (!mobileOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('[role=dialog],[role=alertdialog],[role=menu]')) setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileOpen, setMobileOpen])

  // ⌘K focuses the search
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── master password ──
  /** Right when it opens at least one saved password (or when none is encrypted yet). */
  async function unlock(password: string): Promise<boolean> {
    const encrypted = links.filter(l => isEncrypted(l.password))
    for (const l of encrypted) {
      try {
        await decryptPassword(l.password!, password)
        setMasterPassword(password)
        return true
      } catch { /* try the next one */ }
    }
    if (encrypted.length) return false
    setMasterPassword(password)
    return true
  }

  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      onToast(message)
    } catch { onToast(t('sidebar.copyFailed')) }
  }

  async function copyPassword(link: LinkRow, master = masterPassword) {
    const saved = link.password!
    const message = t('sidebar.passwordCopied', { name: link.link_name })
    if (!isEncrypted(saved)) return copy(saved, message)
    if (master) {
      let plain: string | null = null
      try { plain = await decryptPassword(saved, master) } catch { /* saved with another master password */ }
      if (plain !== null) return copy(plain, message)
      if (master !== masterPassword) return onToast(t('sidebar.otherMaster'))
    }
    setUnlockFor({ run: pw => { void copyPassword(link, pw) } })
  }

  const unprotected = links.filter(l => l.password && !isEncrypted(l.password))

  async function encryptAll(master: string) {
    let done = 0
    for (const l of unprotected) {
      if (!(await patchLink(l.id, { password: await encryptPassword(l.password!, master) }))) return
      done++
    }
    onToast(t('sidebar.encryptedCount', { count: done }))
  }

  // ── actions ──
  async function deleteGroup(group: LinkGroup) {
    const count = links.filter(l => l.group_link_id === group.id).length
    const ok = await confirmDialog({
      title: t('confirm.deleteGroup', { name: group.group_name }),
      body: count > 0 ? t('confirm.deleteGroupBody', { count }) : undefined,
      danger: true,
    })
    if (ok) await removeGroup(group.id)
  }

  async function deleteLink(link: LinkRow) {
    if (await confirmDialog({ title: t('confirm.deleteLink', { name: link.link_name }), danger: true })) await removeLink(link.id)
  }

  // ── what to show ──
  const q = query.trim().toLowerCase()
  const shown = (row: { visible: boolean | null }) => showHidden || row.visible !== false
  const hiddenCount = groups.filter(g => g.visible === false).length + links.filter(l => l.visible === false).length
  const sections = groups.filter(shown).map(group => {
    const own = links.filter(l => l.group_link_id === group.id && shown(l))
    const matches = !q || group.group_name.toLowerCase().includes(q)
      ? own
      : own.filter(l => [l.link_name, l.link, l.username].some(v => v?.toLowerCase().includes(q)))
    return { group, links: matches }
  }).filter(s => !q || s.links.length > 0)

  const userName = user?.email?.split('@')[0] ?? ''

  return (
    <>
      {mobileOpen && <div className={styles.backdrop} onClick={() => setMobileOpen(false)} />}

      <nav
        id="app-sidebar"
        className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
        aria-label={t('sidebar.title')}
        aria-hidden={isMobile && !mobileOpen ? true : undefined}
        inert={isMobile && !mobileOpen ? true : undefined}
      >
        <div className={styles.sidebarHeader}>
          <button
            className={styles.hamburger}
            onClick={handleHamburgerClick}
            title={t(collapsed ? 'sidebar.expand' : 'sidebar.collapse')}
            aria-label={t(collapsed ? 'sidebar.expand' : 'sidebar.collapse')}
            aria-expanded={!collapsed}
          >
            {isMobile ? <X size={18} /> : <Menu size={16} />}
          </button>
          {!collapsed && (
            <>
              <span className={styles.sidebarTitle}>{t('sidebar.title')}</span>
              {links.some(l => l.password) && (
                <button
                  className={`${styles.editToggle} ${masterPassword ? styles.unlocked : ''}`}
                  onClick={() => masterPassword ? setMasterPassword(null) : setUnlockFor({ run: () => {} })}
                  title={t(masterPassword ? 'sidebar.lockPasswords' : 'sidebar.unlockTitle')}
                  aria-label={t(masterPassword ? 'sidebar.lockPasswords' : 'sidebar.unlockTitle')}
                >
                  {masterPassword ? <LockOpen size={14} /> : <Lock size={14} />}
                </button>
              )}
            </>
          )}
        </div>

        {!collapsed && (
          <>
            <div className={styles.sidebarSearch}>
              <Search size={14} color="var(--ink-4)" />
              <input
                ref={searchRef}
                placeholder={t('sidebar.search')}
                aria-label={t('sidebar.search')}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
              {query
                ? <button className={styles.clearSearch} onClick={() => { setQuery(''); searchRef.current?.focus() }} aria-label={t('common.clear')}><X size={14} /></button>
                : <span className={styles.sidebarKbd}>⌘K</span>}
            </div>

            <button className={styles.addBtn} onClick={() => setLinkModal({ link: null, groupId: null })} disabled={loading}>
              <Plus size={16} /> {t('sidebar.addLink')}
            </button>

            <div className={styles.groupsList}>
              {loading && <div className={styles.loading}>{t('common.loading')}</div>}

              {!loading && unprotected.length > 0 && (
                <div className={styles.notice}>
                  <span>{t('sidebar.unprotected', { count: unprotected.length })}</span>
                  <button
                    className={styles.textBtn}
                    onClick={() => masterPassword ? void encryptAll(masterPassword) : setUnlockFor({ run: pw => { void encryptAll(pw) } })}
                  >
                    {t('sidebar.encryptNow')}
                  </button>
                </div>
              )}

              {!loading && sections.length === 0 && (
                <div className={styles.loading}>{t(q ? 'sidebar.noResults' : 'sidebar.empty')}</div>
              )}

              {sections.map(({ group, links: rows }, gi) => {
                const isOpen = !!q || openGroups.has(group.id)
                const prevGroup = sections[gi - 1]?.group
                const nextGroup = sections[gi + 1]?.group
                return (
                  <section key={group.id} className={`${styles.group} ${group.visible === false ? styles.hiddenRow : ''}`}>
                    <div className={styles.groupHeader}>
                      <button className={styles.groupToggle} onClick={() => setGroupOpen(group.id, !isOpen)} aria-expanded={isOpen} disabled={!!q}>
                        <ChevronDown size={14} className={`${styles.groupChevron} ${isOpen ? '' : styles.groupChevronCollapsed}`} />
                        <span className={styles.groupDot} style={{ '--accent': groupColor(group.id) } as React.CSSProperties} />
                        <span className={styles.groupName}>{group.group_name}</span>
                        {group.visible === false && <EyeOff size={13} aria-label={t('common.hidden')} />}
                        <span className={styles.groupCount}>{rows.length}</span>
                      </button>
                      <RowMenu
                        label={t('sidebar.optionsFor', { name: group.group_name })}
                        items={[
                          { label: t('sidebar.addLinkHere'), icon: <Plus size={15} />, onSelect: () => setLinkModal({ link: null, groupId: group.id }) },
                          { label: t('sidebar.rename'), icon: <Pencil size={15} />, onSelect: () => setGroupModal({ group }) },
                          !q && !!prevGroup && { label: t('sidebar.moveUp'), icon: <ArrowUp size={15} />, onSelect: () => { void moveGroup(group.id, prevGroup.id) } },
                          !q && !!nextGroup && { label: t('sidebar.moveDown'), icon: <ArrowDown size={15} />, onSelect: () => { void moveGroup(group.id, nextGroup.id) } },
                          group.visible === false
                            ? { label: t('common.show'), icon: <Eye size={15} />, onSelect: () => { void patchGroup(group.id, { visible: true }) } }
                            : { label: t('common.hide'), icon: <EyeOff size={15} />, onSelect: () => { void patchGroup(group.id, { visible: false }) } },
                          { label: t('common.delete'), icon: <Trash2 size={15} />, danger: true, onSelect: () => { void deleteGroup(group) } },
                        ]}
                      />
                    </div>

                    {isOpen && (
                      <div className={styles.linksList}>
                        {rows.map((link, i) => (
                          <div key={link.id} className={`${styles.linkRow} ${link.visible === false ? styles.hiddenRow : ''}`}>
                            <a
                              href={normalizeUrl(link.link) ?? undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.linkAnchor}
                              title={link.link_name}
                              onClick={() => setMobileOpen(false)}
                            >
                              <Favicon key={link.link} url={link.link} />
                              <span className={styles.linkName}>{link.link_name}</span>
                              {link.visible === false && <EyeOff size={13} aria-label={t('common.hidden')} />}
                            </a>
                            {link.username && (
                              <button
                                className={styles.rowBtn}
                                onClick={() => { void copy(link.username!, t('sidebar.usernameCopied', { name: link.link_name })) }}
                                title={t('sidebar.copyUsername', { name: link.username })}
                                aria-label={t('sidebar.copyUsername', { name: link.username })}
                              ><User size={14} /></button>
                            )}
                            {link.password && (
                              <button
                                className={styles.rowBtn}
                                onClick={() => { void copyPassword(link) }}
                                title={t('sidebar.copyPassword')}
                                aria-label={t('sidebar.copyPassword')}
                              ><KeyRound size={14} /></button>
                            )}
                            <RowMenu
                              label={t('sidebar.optionsFor', { name: link.link_name })}
                              items={[
                                { label: t('common.edit'), icon: <Pencil size={15} />, onSelect: () => setLinkModal({ link, groupId: group.id }) },
                                !q && i > 0 && { label: t('sidebar.moveUp'), icon: <ArrowUp size={15} />, onSelect: () => { void moveLink(link, rows[i - 1].id) } },
                                !q && i < rows.length - 1 && { label: t('sidebar.moveDown'), icon: <ArrowDown size={15} />, onSelect: () => { void moveLink(link, rows[i + 1].id) } },
                                link.visible === false
                                  ? { label: t('common.show'), icon: <Eye size={15} />, onSelect: () => { void patchLink(link.id, { visible: true }) } }
                                  : { label: t('common.hide'), icon: <EyeOff size={15} />, onSelect: () => { void patchLink(link.id, { visible: false }) } },
                                { label: t('common.delete'), icon: <Trash2 size={15} />, danger: true, onSelect: () => { void deleteLink(link) } },
                              ]}
                            />
                          </div>
                        ))}
                        {rows.length === 0 && (
                          <button className={styles.quietBtn} onClick={() => setLinkModal({ link: null, groupId: group.id })}>
                            <Plus size={14} /> {t('sidebar.addLinkHere')}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )
              })}

              {!loading && !q && (
                <button className={styles.quietBtn} onClick={() => setGroupModal({ group: null })}>
                  <Plus size={14} /> {t('sidebar.addCategory')}
                </button>
              )}
              {!loading && hiddenCount > 0 && (
                <button className={styles.quietBtn} onClick={() => setShowHidden(x => !x)}>
                  {showHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                  {showHidden ? t('sidebar.hideHidden') : t('sidebar.showHidden', { count: hiddenCount })}
                </button>
              )}
            </div>

            {user && (
              <div className={styles.sidebarFoot}>
                <div className={styles.sidebarAvatar}>{user.email?.charAt(0).toUpperCase() ?? 'U'}</div>
                <div className={styles.sidebarUser}>
                  <div className={styles.sidebarUserName}>{userName}</div>
                  <div className={styles.sidebarUserEmail}>{user.email}</div>
                </div>
                <button className={styles.editToggle} onClick={signOut} title={t('app.logout')} aria-label={t('app.logout')}>
                  <LogOut size={13} />
                </button>
              </div>
            )}
          </>
        )}
      </nav>

      {linkModal && (
        <LinkModal
          link={linkModal.link}
          groupId={linkModal.groupId}
          groups={groups}
          masterPassword={masterPassword}
          unlock={unlock}
          addGroup={addGroup}
          onSave={async data => {
            const ok = await (linkModal.link ? patchLink(linkModal.link.id, data) : addLink(data))
            if (ok) setGroupOpen(data.group_link_id!, true)   // so the saved link is in view
            return ok
          }}
          onClose={() => setLinkModal(null)}
        />
      )}
      {groupModal && (
        <GroupModal
          name={groupModal.group?.group_name ?? null}
          onSave={async name => {
            if (groupModal.group) return patchGroup(groupModal.group.id, { group_name: name })
            const created = await addGroup(name)
            if (created) setGroupOpen(created.id, true)
            return !!created
          }}
          onClose={() => setGroupModal(null)}
        />
      )}
      {unlockFor && <UnlockModal unlock={unlock} onUnlocked={unlockFor.run} onClose={() => setUnlockFor(null)} />}
    </>
  )
}
