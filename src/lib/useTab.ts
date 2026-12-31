import { useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CircleCheck, Coins, Newspaper, StickyNote, Sun } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useWidgetSettings } from '../context/WidgetSettingsContext'
import type { WidgetKey } from '../context/WidgetSettingsContext'

export type TabKey = 'today' | 'tasks' | 'notes' | 'money' | 'news' | 'weather'

/** The five sections: tabs on a phone. The side menu on a computer shows only Money. */
const TABS: { key: TabKey; icon: LucideIcon; widgets: WidgetKey[] }[] = [
  { key: 'today', icon: Sun,         widgets: [] },
  { key: 'tasks', icon: CircleCheck, widgets: ['todos'] },
  { key: 'notes', icon: StickyNote,  widgets: ['notes'] },
  { key: 'money', icon: Coins,       widgets: ['bankRates', 'stocks'] },
  { key: 'news',  icon: Newspaper,   widgets: ['newsDigest', 'news', 'wiki'] },
]

/** The open section, kept in the address (/?tab=money) so back and reload work. */
export function useTab() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { widgets } = useWidgetSettings()

  const tabs = TABS
    .map(x => ({ ...x, widgets: x.widgets.filter(w => widgets[w]) }))
    .filter(x => x.key === 'today' || x.widgets.length > 0)
  const asked = params.get('tab')
  // Weather is a screen without a tab, opened from Today.
  const tab: TabKey = asked === 'weather' && widgets.weather ? 'weather' : tabs.find(x => x.key === asked)?.key ?? 'today'

  /** The widgets of the news tab are shown one at a time. */
  const newsKeys = tabs.find(x => x.key === 'news')?.widgets ?? []
  const newsView = newsKeys.find(k => k === params.get('view')) ?? newsKeys[0]

  const go = useCallback((key: TabKey, view?: WidgetKey) => {
    navigate(key === 'today' ? '/' : `/?tab=${key}${view ? `&view=${view}` : ''}`)
  }, [navigate])

  return { tabs, tab, newsKeys, newsView, go }
}
