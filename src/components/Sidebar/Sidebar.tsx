import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowDown, ArrowUp, Bell, ChevronDown, ChevronLeft, Coins, Eye, EyeOff, Globe, KeyRound, Languages, LayoutGrid, Lock, LockOpen, LogOut, Menu, Pencil, Plus, Search, Settings, Trash2, User, X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLang } from '../../context/LangContext'
import { useWidgetSettings } from '../../context/WidgetSettingsContext'
import { useMasterPassword } from '../../context/MasterPasswordContext'
import { encryptPassword, decryptPassword, isEncrypted } from '../../lib/crypto'
import { confirmDialog } from '../ui/confirm'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { useNow } from '../../lib/useNow'
import { useTab } from '../../lib/useTab'
import { loadPush } from '../../lib/push'
import { ThemeMenu } from '../ThemeMenu'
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

// On a computer categories start closed and the open ones are remembered. On a phone they start open.
const OPEN_KEY = 'links-open-groups'
const CLOSED_KEY = 'links-closed-groups-phone'
function loadIds(key: string): Set<number> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')) } catch { return new Set() }
}

function Favicon({ url }: { url: string }) {
  const host = hostOf(url)
  const [failed, setFailed] = useState(false)
  if (!host || failed) return <Globe size={20} className={styles.favicon} />
  return <img src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" className={styles.favicon} loading="lazy" onError={() => setFailed(true)} />
}

// ─── Main Sidebar ─────────────────────────────────────────────
interface SidebarProps {
  onToast: (msg: string) => void
  /** Phones: the menu is a full screen, opened from the button in a screen's header. */
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
}

export function Sidebar({ onToast, mobileOpen, onMobileOpenChange: setMobileOpen }: SidebarProps) {
  const { t } = useTranslation()
  const { lang, toggleLang } = useLang()
  const { widgets } = useWidgetSettings()
  const { tabs, tab, go } = useTab()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const now = useNow()
  const { user, signOut } = useAuth()
  const { masterPassword, setMasterPassword } = useMasterPassword()
  const { groups, links, loading, addGroup, patchGroup, removeGroup, moveGroup, addLink, patchLink, removeLink, moveLink } = useLinks(user?.id)

  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [openGroups, setOpenGroups] = useState(() => loadIds(OPEN_KEY))
  const [closedGroups, setClosedGroups] = useState(() => loadIds(CLOSED_KEY))
  const [remindersOn, setRemindersOn] = useState<boolean | null>(null)
  const [linkModal, setLinkModal] = useState<{ link: LinkRow | null; groupId: number | null } | null>(null)
  const [groupModal, setGroupModal] = useState<{ group: LinkGroup | null } | null>(null)
  const [unlockFor, setUnlockFor] = useState<{ run: (password: string) => void } | null>(null)

  // Desktop: ☰ folds the menu to a narrow strip with the icons of the sections. Remembered across visits.
  const [collapsedPref, setCollapsedPref] = useState(() => localStorage.getItem('sidebar-collapsed') === '1')
  const isMobile = useMediaQuery(MOBILE_QUERY)
  // The phone drawer always shows the full sidebar, even if it was collapsed on desktop.
  const collapsed = collapsedPref && !isMobile

  function toggleCollapsed() {
    localStorage.setItem('sidebar-collapsed', collapsedPref ? '0' : '1')
    setCollapsedPref(!collapsedPref)
  }

  function setGroupOpen(id: number, open: boolean) {
    const [setIds, key, include] = isMobile ? [setClosedGroups, CLOSED_KEY, !open] as const : [setOpenGroups, OPEN_KEY, open] as const
    setIds(prev => {
      const next = new Set(prev)
      if (include) next.add(id)
      else next.delete(id)
      localStorage.setItem(key, JSON.stringify([...next]))
      return next
    })
  }

  // The reminders row says whether this device gets them.
  useEffect(() => {
    if (mobileOpen) loadPush().then(p => setRemindersOn(!!p)).catch(() => setRemindersOn(null))
  }, [mobileOpen])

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
  const locale = lang === 'he' ? 'he-IL' : 'en-US'
  const widgetCount = Object.values(widgets).filter(Boolean).length
  const hasPasswords = links.some(l => l.password)
  const goldItems = !widgets.bankRates   // otherwise it is opened from the gold card

  const lockBtn = hasPasswords && (
    <button
      type="button"
      className={styles.iconBtn}
      data-on={!!masterPassword || undefined}
      onClick={() => masterPassword ? setMasterPassword(null) : setUnlockFor({ run: () => {} })}
      title={t(masterPassword ? 'sidebar.lockPasswords' : 'sidebar.unlockTitle')}
      aria-label={t(masterPassword ? 'sidebar.lockPasswords' : 'sidebar.unlockTitle')}
    >
      {masterPassword ? <LockOpen size={18} /> : <Lock size={18} />}
    </button>
  )
  const addLinkBtn = (
    <button type="button" className={`${styles.iconBtn} ${styles.addBtn}`} onClick={() => setLinkModal({ link: null, groupId: null })} disabled={loading} title={t('sidebar.addLink')} aria-label={t('sidebar.addLink')}>
      <Plus size={20} />
    </button>
  )

  return (
    <>
      <nav
        id="app-sidebar"
        className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
        aria-label={t('nav.menu')}
        aria-hidden={isMobile && !mobileOpen ? true : undefined}
        inert={isMobile && !mobileOpen ? true : undefined}
      >
        {isMobile ? (
          <div className={styles.phoneHead}>
            <div>
              <h1>{t('sidebar.title')}</h1>
              {!loading && <div>{t('sidebar.summary', { links: links.length, groups: groups.length })}</div>}
            </div>
            <button type="button" className="icon-btn" onClick={() => setMobileOpen(false)} aria-label={t('common.close')}><X size={20} /></button>
          </div>
        ) : (
          <>
            <div className={styles.dayHead}>
              {!collapsed && (
                <div>
                  <h1>{now.toLocaleDateString(locale, { weekday: 'long' })}</h1>
                  <div>{now.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}</div>
                </div>
              )}
              <button type="button" className={styles.iconBtn} onClick={toggleCollapsed} title={t(collapsed ? 'nav.unfoldMenu' : 'nav.foldMenu')} aria-label={t(collapsed ? 'nav.unfoldMenu' : 'nav.foldMenu')} aria-expanded={!collapsed}>
                <Menu size={18} />
              </button>
            </div>
            <div className={styles.sections}>
              {/* Only Money: the owner didn't want the other sections here. Phones have them all as tabs. */}
              {tabs.filter(x => x.key === 'money').map(({ key, icon: Icon }) => {
                const current = pathname === '/' && tab === key
                return (
                  <button key={key} type="button" className={styles.section} aria-current={current ? 'true' : undefined} onClick={() => go(key)} title={collapsed ? t(`nav.${key}`) : undefined} aria-label={t(`nav.${key}`)}>
                    <Icon size={20} aria-hidden />{!collapsed && t(`nav.${key}`)}
                  </button>
                )
              })}
              {goldItems && (
                <button type="button" className={styles.section} aria-current={pathname === '/gold-items' ? 'page' : undefined} onClick={() => navigate('/gold-items')} title={collapsed ? t('gold.seeDeals') : undefined} aria-label={t('gold.seeDeals')}>
                  <Coins size={20} aria-hidden />{!collapsed && t('gold.seeDeals')}
                </button>
              )}
            </div>
          </>
        )}

        {!collapsed && (
          <div className={styles.scroll}>
            {!isMobile && (
              <div className={styles.linksHead}>
                <h2>{t('sidebar.title')}</h2>
                {lockBtn}
                {addLinkBtn}
              </div>
            )}
            <div className={styles.searchRow}>
              <div className={`field-box ${styles.search}`}>
                <Search size={18} aria-hidden />
                <input
                  ref={searchRef}
                  placeholder={t('sidebar.search')}
                  aria-label={t('sidebar.search')}
                  title="Ctrl K"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
                {query && <button type="button" className={styles.clearSearch} onClick={() => { setQuery(''); searchRef.current?.focus() }} aria-label={t('common.clear')}><X size={16} /></button>}
              </div>
              {isMobile && lockBtn}
              {isMobile && addLinkBtn}
            </div>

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
                const isOpen = !!q || (isMobile ? !closedGroups.has(group.id) : openGroups.has(group.id))
                const prevGroup = sections[gi - 1]?.group
                const nextGroup = sections[gi + 1]?.group
                return (
                  <section key={group.id} className={`${styles.group} ${group.visible === false ? styles.hiddenRow : ''}`}>
                    <div className={styles.groupHeader}>
                      <button className={styles.groupToggle} onClick={() => setGroupOpen(group.id, !isOpen)} aria-expanded={isOpen} disabled={!!q}>
                        <ChevronDown size={16} className={`${styles.groupChevron} ${isOpen ? '' : styles.groupChevronCollapsed}`} />
                        <i className="swatch-dot" style={{ background: groupColor(group.id) }} />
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
                              <span className={styles.linkName} dir="auto">{link.link_name}</span>
                              {link.visible === false && <EyeOff size={13} aria-label={t('common.hidden')} />}
                            </a>
                            <span className={styles.rowTools}>
                            {link.username && (
                              <button
                                className={styles.rowBtn}
                                onClick={() => { void copy(link.username!, t('sidebar.usernameCopied', { name: link.link_name })) }}
                                title={t('sidebar.copyUsername', { name: link.username })}
                                aria-label={t('sidebar.copyUsername', { name: link.username })}
                              ><User size={16} /></button>
                            )}
                            {link.password && (
                              <button
                                className={styles.rowBtn}
                                onClick={() => { void copyPassword(link) }}
                                title={t('sidebar.copyPassword')}
                                aria-label={t('sidebar.copyPassword')}
                              ><KeyRound size={16} /></button>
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
                            </span>
                          </div>
                        ))}
                        {rows.length === 0 && (
                          <button className={styles.quietBtn} onClick={() => setLinkModal({ link: null, groupId: group.id })}>
                            <Plus size={16} /> {t('sidebar.addLinkHere')}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )
              })}

              {!loading && !q && (
                <button className={styles.quietBtn} onClick={() => setGroupModal({ group: null })}>
                  <Plus size={16} /> {t('sidebar.addCategory')}
                </button>
              )}
              {!loading && hiddenCount > 0 && (
                <button className={styles.quietBtn} onClick={() => setShowHidden(x => !x)}>
                  {showHidden ? <EyeOff size={16} /> : <Eye size={16} />}
                  {showHidden ? t('sidebar.hideHidden') : t('sidebar.showHidden', { count: hiddenCount })}
                </button>
              )}
            </div>

            {isMobile && (
              <section className={styles.settings}>
                <h2 className={styles.settingsTitle}>{t('settings.title')}</h2>
                <div className={styles.rows}>
                  <button type="button" className={styles.settingRow} onClick={toggleLang}>
                    <Languages size={20} aria-hidden /><span>{t('settings.language')}</span><small>{t(lang === 'he' ? 'settings.hebrew' : 'settings.english')}</small>
                  </button>
                  <ThemeMenu className={styles.settingRow}>
                    {(icon, current) => <>{icon}<span>{t('settings.appearance')}</span><small>{current}</small></>}
                  </ThemeMenu>
                  <button type="button" className={styles.settingRow} onClick={() => navigate('/settings#reminders')}>
                    <Bell size={20} aria-hidden /><span>{t('reminders.title')}</span>{remindersOn !== null && <small>{t(remindersOn ? 'settings.on' : 'settings.off')}</small>}<ChevronLeft size={18} aria-hidden />
                  </button>
                  <button type="button" className={styles.settingRow} onClick={() => navigate('/settings#widgets')}>
                    <LayoutGrid size={20} aria-hidden /><span>{t('settings.whatOnToday')}</span><small>{widgetCount}</small><ChevronLeft size={18} aria-hidden />
                  </button>
                  {goldItems && (
                    <button type="button" className={styles.settingRow} onClick={() => navigate('/gold-items')}>
                      <Coins size={20} aria-hidden /><span>{t('gold.seeDeals')}</span><ChevronLeft size={18} aria-hidden />
                    </button>
                  )}
                  {user && (
                    <button type="button" className={styles.settingRow} onClick={signOut}>
                      <LogOut size={20} aria-hidden /><span>{t('app.logout')}</span><small dir="ltr">{user.email}</small>
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {!isMobile && (
          <div className={styles.foot}>
            <div className={styles.footTools}>
              <button type="button" className={`${styles.iconBtn} ${styles.lang}`} onClick={toggleLang} title={lang === 'he' ? 'Switch to English' : 'מעבר לעברית'} aria-label={lang === 'he' ? 'Switch to English' : 'מעבר לעברית'}>
                {lang === 'he' ? 'EN' : 'עב'}
              </button>
              <ThemeMenu className={styles.iconBtn} />
              <button type="button" className={styles.iconBtn} data-on={pathname === '/settings' || undefined} onClick={() => navigate('/settings')} title={t('settings.title')} aria-label={t('settings.title')}>
                <Settings size={20} />
              </button>
              {user && (
                <button type="button" className={styles.iconBtn} onClick={signOut} title={`${t('app.logout')} (${userName})`} aria-label={t('app.logout')}>
                  <LogOut size={20} />
                </button>
              )}
            </div>
            {!collapsed && user && <div className={styles.account} dir="ltr" title={user.email}>{user.email}</div>}
          </div>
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
