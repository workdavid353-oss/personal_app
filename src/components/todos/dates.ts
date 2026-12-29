import type { Todo } from '../../lib/supabase'

/** Local calendar day as 'YYYY-MM-DD' (toISOString would give yesterday shortly after midnight in Israel). */
export function dayStr(offset = 0): string {
  const n = new Date()
  const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export type DueGroup = 'overdue' | 'today' | 'week' | 'later' | 'none'
export const DUE_GROUPS: DueGroup[] = ['overdue', 'today', 'week', 'later', 'none']

/** 'week' = the next 7 days, so tomorrow never lands under "later" at the end of a week. */
export function dueGroup(due: string | null): DueGroup {
  if (!due) return 'none'
  const today = dayStr()
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  return due <= dayStr(7) ? 'week' : 'later'
}

export function formatDue(due: string, locale: string, words: { today: string; tomorrow: string }): string {
  if (due === dayStr()) return words.today
  if (due === dayStr(1)) return words.tomorrow
  const d = new Date(due + 'T00:00:00')
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}

const PRIORITY: Record<Todo['priority'], number> = { high: 0, medium: 1, low: 2 }

export function byPriority(a: Todo, b: Todo) {
  return PRIORITY[a.priority] - PRIORITY[b.priority] || a.sort_order - b.sort_order
}
export function byDue(a: Todo, b: Todo) {
  return (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')
    || (a.due_time ?? '99').localeCompare(b.due_time ?? '99')
    || byPriority(a, b)
}
