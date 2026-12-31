import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLang } from '../../context/LangContext'
import { useWidgetSettings } from '../../context/WidgetSettingsContext'
import { useNow } from '../../lib/useNow'
import { useTab } from '../../lib/useTab'
import { money, signed, timeAgo, trend } from '../../lib/format'
import { ScreenHeader } from '../ui/ScreenHeader'
import { EmptyState } from '../ui/EmptyState'
import { Num } from '../ui/Num'
import { useTodos } from '../todos/useTodos'
import { byDue, dueGroup } from '../todos/dates'
import { TodoCheck, TodoMeta } from '../todos/TodoItem'
import { useWeather } from '../Weather/useWeather'
import { splitTip, tipFor } from '../Weather/api'
import { useBankRates } from '../BankRates/useBankRates'
import { useGoldPrices } from '../Gold/useGold'
import { useDigest } from '../NewsDigest/useDigest'
import styles from './Today.module.css'

/** Phones: the first screen. Everything here is a short look at a widget, from the same data. */
export default function Today() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const { widgets } = useWidgetSettings()
  const navigate = useNavigate()
  const now = useNow()
  const locale = lang === 'he' ? 'he-IL' : 'en-US'
  const nothing = !widgets.weather && !widgets.todos && !widgets.bankRates && !widgets.newsDigest

  return (
    <>
      <ScreenHeader
        title={now.toLocaleDateString(locale, { weekday: 'long' })}
        sub={now.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}
      />
      <div className={styles.cards}>
        {widgets.weather && <WeatherCard />}
        {widgets.todos && <TasksCard />}
        {widgets.bankRates && <FiguresCard />}
        {widgets.newsDigest && <NewsCard />}
        {nothing && (
          <div className="card">
            <EmptyState action={{ label: t('today.openSettings'), onClick: () => navigate('/settings#widgets') }}>{t('today.allOff')}</EmptyState>
          </div>
        )}
      </div>
    </>
  )
}

/** Loading and errors of one card, so a failure in one never empties the others. */
function CardStatus({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="card" aria-busy={loading}>
      {loading || !error
        ? <EmptyState>{t('common.loading')}</EmptyState>
        : <EmptyState tone="error" action={{ label: t('ui.retry'), onClick: onRetry }}>{error}</EmptyState>}
    </div>
  )
}

function WeatherCard() {
  const { t } = useTranslation()
  const { go } = useTab()
  const { data, name, loading, error, retry } = useWeather()
  if (!data) return <CardStatus loading={loading} error={error} onRetry={retry} />

  const tip = tipFor(data)
  const [headline, advice] = splitTip(t(`weather.${tip.key}`, { time: tip.time }))
  return (
    <button type="button" className={`card ${styles.tap} ${styles.weather}`} onClick={() => go('weather')}>
      <span className={styles.weatherTop}>
        <span>
          <span className={styles.small}><bdi>{name}</bdi> · <bdi>{data.current.condition.text}</bdi></span>
          <span className={styles.headline}>{headline}</span>
          {advice && <span className={styles.small}>{advice}</span>}
        </span>
        <Num className={styles.temp}>{Math.round(data.current.temp_c)}°</Num>
      </span>
      <span className={styles.bars}>
        {data.hours.slice(0, 6).map(h => (
          <span key={h.time_epoch} className={styles.hour}>
            <span className={styles.bar} role="img" aria-label={t('today.rainAt', { time: h.time.slice(11), chance: h.chance_of_rain })}>
              <span style={{ height: `${h.chance_of_rain}%` }} />
            </span>
            <span aria-hidden>{h.time.slice(11)}</span>
          </span>
        ))}
      </span>
    </button>
  )
}

function TasksCard() {
  const { t } = useTranslation()
  const { go } = useTab()
  const { todos, lists, loading, error, fetchTodos, toggle } = useTodos()
  if ((loading && !todos.length) || error) return <CardStatus loading={loading} error={error} onRetry={fetchTodos} />

  const due = todos.filter(x => !x.completed && ['overdue', 'today'].includes(dueGroup(x.due_date))).sort(byDue)
  return (
    <section className="card" aria-label={t('nav.tasks')}>
      <button type="button" className={styles.cardHead} onClick={() => go('tasks')}>
        <h2>{t('nav.tasks')}</h2>
        {due.length > 0 && <span className={styles.small}>{t('today.dueToday', { count: due.length })}</span>}
      </button>
      {due.length === 0 && <p className={styles.none}>{t('today.nothingDue')}</p>}
      {due.slice(0, 3).map(todo => (
        <div key={todo.id} className={styles.task}>
          <TodoCheck todo={todo} onToggle={() => toggle(todo)} />
          <button type="button" className={styles.taskText} onClick={() => go('tasks')}>
            <span className={styles.taskTitle}>{todo.title}</span>
            <TodoMeta todo={todo} list={lists.find(l => l.id === todo.list_id)} brief />
          </button>
        </div>
      ))}
    </section>
  )
}

function FiguresCard() {
  const { t } = useTranslation()
  const { go } = useTab()
  const bank = useBankRates()
  const gold = useGoldPrices()

  const figures: { key: string; label: string; value?: string; change?: number; changeText?: string }[] = ['USD', 'EUR'].map(currency => {
    const rate = bank.rates.find(r => r.currency === currency)
    return {
      key: currency, label: t(`bankRates.currencies.${currency}`),
      value: rate && `₪${money(rate.rate, 3)}`, change: rate?.change, changeText: rate && signed(rate.change, 3),
    }
  })
  const best = gold.prices[0]
  figures.push({
    key: 'gold', label: t('today.gold24', { karat: best?.karat ?? 24 }),
    value: best && `₪${money(best.price)}`, change: best?.change_pct ?? undefined,
    changeText: best && best.change_pct !== null ? `${signed(best.change_pct)}%` : undefined,
  })
  const waiting = (key: string) => key === 'gold' ? gold.loading : bank.loading

  return (
    <button type="button" className={`card ${styles.tap} ${styles.figures}`} onClick={() => go('money')}>
      {figures.map(f => (
        <span key={f.key} className={styles.figure}>
          <span className={styles.small}>{f.label}</span>
          {f.value
            ? <Num className={styles.value}>{f.value}</Num>
            : <span className={styles.small}>{waiting(f.key) ? '…' : t('common.error')}</span>}
          {f.changeText && <Num className={styles.change} trend={trend(f.change)}>{f.changeText}</Num>}
        </span>
      ))}
    </button>
  )
}

function NewsCard() {
  const { t } = useTranslation()
  const { go } = useTab()
  const { items, loading, error, refresh } = useDigest()
  const story = items[0]
  if (!story) {
    return !loading && !error
      ? <div className="card"><EmptyState>{t('newsDigest.empty')}</EmptyState></div>
      : <CardStatus loading={loading} error={error} onRetry={refresh} />
  }
  return (
    <button type="button" className={`card ${styles.tap}`} onClick={() => go('news', 'newsDigest')}>
      <span className={styles.small}><bdi>{story.category}</bdi> · {timeAgo(story.created_at, t)}</span>
      <span className={styles.storyTitle} dir="auto">{story.title}</span>
      <span className={styles.storyText} dir="auto">{story.summary}</span>
    </button>
  )
}
