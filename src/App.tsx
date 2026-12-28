import { useState, useRef, useEffect, lazy, Suspense } from 'react'
import type { ReactElement } from 'react'
import { BrowserRouter, Routes, Route, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider } from './context/AuthContext'
import { LangProvider, useLang } from './context/LangContext'
import { WidgetSettingsProvider, useWidgetSettings } from './context/WidgetSettingsContext'
import type { WidgetKey, ColKey, WidgetLayout } from './context/WidgetSettingsContext'
import { MasterPasswordProvider } from './context/MasterPasswordContext'
import { Sidebar } from './components/Sidebar/Sidebar'
import Notes from './components/Notes/Notes'
import { Clock } from './components/Clock'
import Todos from './components/todos/Todos'
import News from './components/News/News'
import Weather from './components/Weather/Weather'
import ProtectedRoute from './components/ProtectedRoute'
import { ChevronDown, Settings, Menu } from 'lucide-react'
import { useMediaQuery, FINE_POINTER_QUERY } from './lib/useMediaQuery'
import styles from './App.module.css'
import NewsDigest from './components/NewsDigest/NewsDigest'
import BankRates from './components/BankRates/BankRates'
import WikiWidget from './components/WikiWidget/WikiWidget'
import SpanishReader from './components/SpanishReader/SpanishReader'
import { WidgetTabs } from './components/WidgetTabs'
import { ThemeMenu } from './components/ThemeMenu'
import { Toaster, ConfirmHost } from './components/ui/Hosts'
import { toast } from './components/ui/toast'
import { WidgetBoundary, PageBoundary, PageSpinner } from './components/ui/ErrorBoundary'

// Loaded on demand: pages most visits never open, and Stocks (pulls in Recharts).
const LoginPage         = lazy(() => import('./pages/LoginPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const GoldItemsPage     = lazy(() => import('./pages/GoldItemsPage'))
const SettingsPage      = lazy(() => import('./pages/SettingsPage'))
const Stocks            = lazy(() => import('./components/Stocks/Stocks'))

// ─── Shared app layout ────────────────────────────────────────
function AppLayout() {
  const { t } = useTranslation()
  const { lang, toggleLang } = useLang()
  const { pathname } = useLocation()
  const [navOpen, setNavOpen] = useState(false)

  // Close the phone drawer after navigating.
  useEffect(() => { setNavOpen(false) }, [pathname])

  return (
    <div className={styles.canvas}>
      <div className={styles.layout}>
        <Sidebar onToast={msg => toast(msg)} mobileOpen={navOpen} onMobileOpenChange={setNavOpen} />

        <main className={styles.main}>
          <header className={styles.topbar}>
            <button
              className={`${styles.chip} ${styles.chipIcon} ${styles.menuBtn}`}
              onClick={() => setNavOpen(true)}
              aria-label={t('sidebar.expand')}
              aria-controls="app-sidebar"
              aria-expanded={navOpen}
            >
              <Menu size={16} />
            </button>
            <Clock />

            <nav className={styles.topbarNav}>
              <NavLink
                to="/"
                end
                className={({ isActive }) => `${styles.navBtn} ${isActive ? styles.navBtnActive : ''}`}
              >
                {lang === 'he' ? 'לוח' : 'Dashboard'}
              </NavLink>
              <NavLink
                to="/gold-items"
                className={({ isActive }) => `${styles.navBtn} ${isActive ? styles.navBtnActive : ''}`}
              >
                {lang === 'he' ? 'פריטי זהב' : 'Gold items'}
              </NavLink>
            </nav>

            <div className={styles.topbarRight}>
              <button
                className={styles.chip}
                onClick={toggleLang}
                title={lang === 'he' ? 'Switch to English' : 'עבור לעברית'}
              >
                {lang === 'he' ? 'EN' : 'HE'}
              </button>
              <ThemeMenu buttonClassName={`${styles.chip} ${styles.chipIcon}`} />
              <NavLink
                to="/settings"
                className={({ isActive }) => `${styles.chip} ${styles.chipIcon} ${isActive ? styles.chipActive : ''}`}
                title={t('settings.title')}
              >
                <Settings size={14} />
              </NavLink>
            </div>
          </header>

          <div className={styles.body}>
            <PageBoundary resetKey={pathname}>
              <Suspense fallback={<PageSpinner />}>
                <Outlet />
              </Suspense>
            </PageBoundary>
          </div>
        </main>
      </div>
    </div>
  )
}

// ─── Dashboard ────────────────────────────────────────────────
const WIDGET_COMPONENTS: Record<WidgetKey, ReactElement> = {
  todos:      <Todos />,
  weather:    <Weather />,
  bankRates:  <BankRates />,
  newsDigest: <NewsDigest />,
  stocks:     <Stocks />,
  notes:      <Notes />,
  news:       <News />,
  wiki:         <WikiWidget />,
  spanishReader: <SpanishReader />,
}

function Dashboard() {
  const { widgets, widgetLayout, updateLayout, widgetCollapsed, toggleCollapse } = useWidgetSettings()
  // HTML5 drag-and-drop doesn't work with touch, and a draggable card fights page scrolling.
  const canDrag = useMediaQuery(FINE_POINTER_QUERY)
  const pagerRef = useRef<HTMLDivElement>(null)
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

  const visibleKeys = [...widgetLayout.col1, ...widgetLayout.col2, ...widgetLayout.col3].filter(key => widgets[key])

  // Phones: CSS turns the grid into a sideways pager (one widget per screen) and shows WidgetTabs.
  return (
    <div className={styles.dash}>
    <div className={styles.grid} ref={pagerRef}>
      {(['col1', 'col2', 'col3'] as ColKey[]).map(colKey => (
        <div
          key={colKey}
          className={styles.col}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.stopPropagation(); handleDrop(null, colKey); cleanup() }}
        >
          {widgetLayout[colKey]
            .filter(key => widgets[key])
            .map(key => (
              <div
                key={key}
                className={[
                  styles.draggable,
                  dragOverKey === key ? styles.dragOver : '',
                  draggingKey === key ? styles.dragging : '',
                ].join(' ')}
                data-widget={key}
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
                  title={widgetCollapsed[key] ? 'Expand' : 'Collapse'}
                  aria-label={widgetCollapsed[key] ? 'Expand' : 'Collapse'}
                  aria-expanded={!widgetCollapsed[key]}
                >
                  <ChevronDown
                    size={11}
                    className={widgetCollapsed[key] ? styles.chevronCollapsed : ''}
                  />
                </button>
                <WidgetBoundary>
                  <Suspense fallback={<div className="card" style={{ minHeight: 120 }} aria-busy="true" />}>
                    {WIDGET_COMPONENTS[key]}
                  </Suspense>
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
    {visibleKeys.length > 0 && <WidgetTabs keys={visibleKeys} pagerRef={pagerRef} />}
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
