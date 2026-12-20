import { createContext, useContext, useEffect, useState } from 'react'

export type ThemePref = 'system' | 'light' | 'dark'
type Theme = 'light' | 'dark'

interface ThemeContextType {
  /** What the user chose. */
  pref: ThemePref
  setPref: (p: ThemePref) => void
  /** What is applied right now (system resolved). */
  theme: Theme
  /** Flip between light and dark (used by the login page button). */
  toggle: () => void
}

const KEY = 'theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
// Keep in sync with the inline script in index.html and --bg in index.css.
const META_COLORS: Record<Theme, string> = { light: '#f9f9f9', dark: '#111111' }

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
  } catch {
    return 'system'
  }
}

function systemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

const ThemeContext = createContext<ThemeContextType>({
  pref: 'system', setPref: () => {}, theme: 'light', toggle: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(readPref)
  const [system, setSystem] = useState<Theme>(systemTheme)
  const theme: Theme = pref === 'system' ? system : pref

  // Follow the OS setting live while on "system".
  useEffect(() => {
    const mq = window.matchMedia(DARK_QUERY)
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-mode', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[theme])
  }, [theme])

  function setPref(p: ThemePref) {
    setPrefState(p)
    try { localStorage.setItem(KEY, p) } catch { /* private mode */ }
  }

  const toggle = () => setPref(theme === 'dark' ? 'light' : 'dark')

  return (
    <ThemeContext.Provider value={{ pref, setPref, theme, toggle }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
