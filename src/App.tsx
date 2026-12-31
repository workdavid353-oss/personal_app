import { useState, useRef, useEffect, useLayoutEffect, useCallback, lazy, Suspense } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider } from './context/AuthContext'
import { LangProvider } from './context/LangContext'
import { WidgetSettingsProvider, useWidgetSettings } from './context/WidgetSettingsContext'
import type { WidgetKey, ColKey, WidgetLayout } from './context/WidgetSettingsContext'
import { MasterPasswordProvider } from './context/MasterPasswordContext'
import { MenuContext } from './context/MenuContext'
import { Sidebar } from './components/Sidebar/Sidebar'
import Today from './components/Today/Today'
import Notes from './components/Notes/Notes'
import Todos from './components/todos/Todos'
import { TodosProvider } from './components/todos/useTodos'
import News from './components/News/News'
import Weather from './components/Weather/Weather'
import { WeatherProvider } from './components/Weather/useWeather'
import ProtectedRoute from './components/ProtectedRoute'
import { ChevronDown } from 'lucide-react'
import { useMediaQuery, FINE_POINTER_QUERY, MOBILE_QUERY } from './lib/useMediaQuery'
import { useTab } from './lib/useTab'
import { clockTime } from './lib/format'
import styles from './App.module.css'
import NewsDigest from './components/NewsDigest/NewsDigest'
import { DigestProvider, useDigest } from './components/NewsDigest/useDigest'
import BankRates from './components/BankRates/BankRates'
import { BankRatesProvider, useBankRates } from './components/BankRates/useBankRates'
import { GoldCard } from './components/Gold/GoldCard'
import { GoldDealsProvider, GoldPricesProvider } from './components/Gold/useGold'
import Stocks from './components/Stocks/Stocks'
import Reading from './components/Reading/Reading'
import { WidgetTabs } from './components/WidgetTabs'
import { Toaster, ConfirmHost } from './components/ui/Hosts'
import { ScreenHeader } from './components/ui/ScreenHeader'
import { toast } from './components/ui/toast'
import { WidgetBoundary, PageBoundary, PageSpinner } from './components/ui/ErrorBoundary'

// Loaded on demand: pages most visits never open.
const LoginPage         = lazy(() => import('./pages/LoginPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const GoldItemsPage     = lazy(() => import('./pages/GoldItemsPage'))
const SettingsPage      = lazy(() => import('./pages/SettingsPage'))

/** Data that more than one screen shows: loaded once, on first use, and dropped on sign out. */
function SharedData({ children }: { children: ReactNode }) {
  return (
    <TodosProvider><WeatherProvider><BankRatesProvider><GoldPricesProvider><GoldDealsProvider><DigestProvider>
      {children}
    </DigestProvider></GoldDealsProvider></GoldPricesProvider></BankRatesProvider></WeatherProvider></TodosProvider>
  )
}

// ─── Shared app layout ────────────────────────────────────────
function AppLayout() {
  const { pathname, key } = useLocation()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const [menuOpen, setMenuOpen] = useState(false)
  const openMenu = useCallback(() => setMenuOpen(true), [])

  // Close the phone menu after navigating.
  useEffect(() => { setMenuOpen(false) }, [key])

  return (
    <SharedData>
      <MenuContext.Provider value={openMenu}>
        <div className={styles.layout}>
          <Sidebar onToast={msg => toast(msg)} mobileOpen={menuOpen} onMobileOpenChange={setMenuOpen} />
          <main className={styles.main} inert={isMobile && menuOpen ? true : undefined}>
            <div className={styles.body} data-scroller>
              <PageBoundary resetKey={pathname}>
                <Suspense fallback={<PageSpinner />}>
                  <Outlet />
                </Suspense>
              </PageBoundary>
            </div>
            {isMobile && pathname === '/' && <WidgetTabs />}
          </main>
        </div>
      </MenuContext.Provider>
    </SharedData>
  )
}

// ─── Dashboard ────────────────────────────────────────────────
const ORDER: WidgetKey[] = ['todos', 'notes', 'weather', 'bankRates', 'stocks', 'newsDigest', 'news', 'wiki']

function MoneyHeader() {
  const { t } = useTranslation()
  const { updatedAt } = useBankRates()
  return <ScreenHeader title={t('nav.money')} sub={updatedAt && t('bankRates.updated', { time: clockTime(updatedAt) })} />
}

function NewsHeader() {
  const { t } = useTranslation()
  const { items } = useDigest()
  return <ScreenHeader title={t('nav.news')} sub={items[0] && t('news.digestFrom', { time: clockTime(items[0].created_at) })} />
}

function Dashboard() {
  const { t } = useTranslation()
  const { widgets, widgetLayout, updateLayout, widgetCollapsed, toggleCollapse } = useWidgetSettings()
  const { tabs, tab, newsKeys, newsView, go } = useTab()
  const { key: visit } = useLocation()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  // HTML5 drag-and-drop doesn't work with touch, and a draggable card fights page scrolling.
  const canDrag = useMediaQuery(FINE_POINTER_QUERY) && !isMobile
  const dragSrc = useRef<{ key: WidgetKey; col: ColKey } | null>(null)
  const [dragOverKey, setDragOverKey]   = useState<WidgetKey | null>(null)
  const [draggingKey, setDraggingKey]   = useState<WidgetKey | null>(null)
  const [isDragging,  setIsDragging]    = useState(false)
  const [dragOverCol, setDragOverCol]   = useState<ColKey | null>(null)

  function handleDrop(targetKey: WidgetKey | null, targetCol: ColKey) {
    if (!dragSrc.current) return
    const { key: srcKey, col: srcCol } = dragSrc.current
    if (srcKey === targetKey) return

    const next: WidgetLayout = {
      col1: [...widgetLayout.col1],
      col2: [...widgetLayout.col2],
      col3: [...widgetLayout.col3],
    }
    next[srcCol] = next[srcCol].filter(k => k !== srcKey)
    if (targetKey !== null && next[targetCol].includes(targetKey)) {
      next[targetCol].splice(next[targetCol].indexOf(targetKey), 0, srcKey)
    } else {
      next[targetCol].push(srcKey)
    }
    updateLayout(next)
  }

  function cleanup() {
    dragSrc.current = null
    setDragOverKey(null)
    setDraggingKey(null)
    setIsDragging(false)
    setDragOverCol(null)
  }

  // Computers show every widget; phones only those of the open tab.
  const inTab: WidgetKey[] = tab === 'weather' ? ['weather'] : tab === 'news' ? newsKeys.filter(k => k === newsView) : tabs.find(x => x.key === tab)?.widgets ?? []
  const visible = ORDER.filter(key => widgets[key] && (!isMobile || inTab.includes(key)))
  // A widget loads when it is first shown and then stays, hidden, so unfinished text is never lost.
  // It is the same element on phones and computers, so turning a phone sideways keeps it too.
  const [opened, setOpened] = useState<WidgetKey[]>([])
  if (visible.some(key => !opened.includes(key))) setOpened([...new Set([...opened, ...visible])])

  // Phones: each tab keeps its own scroll position.
  const rootRef = useRef<HTMLDivElement>(null)
  const screen = tab === 'news' ? `news-${newsView}` : tab
  const scrolls = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest('[data-scroller]')
    if (!isMobile || !scroller) return
    const saved = scrolls.current
    scroller.scrollTop = saved.get(screen) ?? 0
    const remember = () => { saved.set(screen, scroller.scrollTop) }
    scroller.addEventListener('scroll', remember, { passive: true })
    return () => scroller.removeEventListener('scroll', remember)
  }, [isMobile, screen])

  // Computers: a name in the side menu scrolls to the first widget of that section.
  useEffect(() => {
    if (isMobile) return
    const first = tab === 'weather' ? 'weather' : tabs.find(x => x.key === tab)?.widgets[0]
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    if (first) rootRef.current?.querySelector(`[data-widget="${first}"]`)?.scrollIntoView({ behavior, block: 'start' })
    else rootRef.current?.closest('[data-scroller]')?.scrollTo({ top: 0, behavior })
    // Only after a click: not when a widget is moved or turned on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit, isMobile])

  const newsChips = isMobile && newsKeys.length > 1 ? (
    <div className="chips">
      {newsKeys.map(key => (
        <button key={key} type="button" className="chip" aria-pressed={newsView === key} onClick={() => go('news', key)}>
          {t(key === 'newsDigest' ? 'news.digests' : key === 'news' ? 'news.channels' : 'news.reading')}
        </button>
      ))}
    </div>
  ) : undefined

  function renderWidget(key: WidgetKey): ReactElement {
    switch (key) {
      case 'todos':      return <Todos />
      case 'weather':    return <Weather />
      case 'bankRates':  return <><BankRates /><GoldCard /></>
      case 'newsDigest': return <NewsDigest chips={newsChips} />
      case 'stocks':     return <Stocks />
      case 'notes':      return <Notes />
      case 'news':       return <News chips={newsChips} />
      case 'wiki':       return <Reading visible={visible.includes('wiki')} onClose={newsKeys.length > 1 ? () => go('news') : undefined} />
    }
  }

  return (
    <div ref={rootRef}>
    {isMobile && tab === 'today' && <Today />}
    {isMobile && tab === 'money' && <MoneyHeader />}
    {isMobile && tab === 'news' && newsView !== 'wiki' && <NewsHeader />}
    <div className={styles.grid}>
      {(['col1', 'col2', 'col3'] as ColKey[]).map(colKey => (
        <div
          key={colKey}
          className={styles.col}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.stopPropagation(); handleDrop(null, colKey); cleanup() }}
        >
          {widgetLayout[colKey]
            .filter(key => widgets[key] && opened.includes(key))
            .map(key => (
              <div
                key={key}
                className={[
                  styles.draggable,
                  dragOverKey === key ? styles.dragOver : '',
                  draggingKey === key ? styles.dragging : '',
                ].join(' ')}
                data-widget={key}
                hidden={!visible.includes(key)}
                data-widget-collapsed={widgetCollapsed[key] ? 'true' : 'false'}
                draggable={canDrag}
                onDragStart={e => {
                  dragSrc.current = { key, col: colKey }
                  setDraggingKey(key)
                  setIsDragging(true)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragEnd={cleanup}
                onDragEnter={e => { e.stopPropagation(); setDragOverKey(key); setDragOverCol(null) }}
                onDragOver={e => { e.preventDefault(); e.stopPropagation() }}
                onDrop={e => { e.stopPropagation(); handleDrop(key, colKey); cleanup() }}
              >
                <button
                  className={styles.collapseBtn}
                  draggable={false}
                  onClick={e => { e.stopPropagation(); toggleCollapse(key) }}
                  title={t(widgetCollapsed[key] ? 'nav.expand' : 'nav.collapse')}
                  aria-label={`${t(widgetCollapsed[key] ? 'nav.expand' : 'nav.collapse')}: ${t(`widgets.${key}`)}`}
                  aria-expanded={!widgetCollapsed[key]}
                >
                  <ChevronDown
                    size={16}
                    className={widgetCollapsed[key] ? styles.chevronCollapsed : ''}
                  />
                </button>
                <WidgetBoundary>
                  {renderWidget(key)}
                </WidgetBoundary>
              </div>
            ))}
          {isDragging && (
            <div
              className={`${styles.dropZone} ${dragOverCol === colKey ? styles.dropZoneActive : ''}`}
              onDragEnter={e => { e.stopPropagation(); setDragOverCol(colKey); setDragOverKey(null) }}
              onDragOver={e => { e.preventDefault(); e.stopPropagation() }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={e => { e.stopPropagation(); handleDrop(null, colKey); cleanup() }}
            />
          )}
        </div>
      ))}
    </div>
    </div>
  )
}

// ─── Root ─────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <LangProvider>
            <MasterPasswordProvider>
              <WidgetSettingsProvider>
                <Toaster />
                <ConfirmHost />
                <PageBoundary>
                <Suspense fallback={<PageSpinner />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/gold-items" element={<GoldItemsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                </Suspense>
                </PageBoundary>
              </WidgetSettingsProvider>
            </MasterPasswordProvider>
          </LangProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
