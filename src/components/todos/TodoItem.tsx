import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, Check, ChevronDown, GripVertical, Repeat, Trash2, X } from 'lucide-react'
import type { Todo, TodoList } from '../../lib/supabase'
import { dueGroup, formatDue } from './dates'
import { listColor } from './useTodoLists'
import styles from './Todos.module.css'

const SWIPE_DISTANCE = 90

/** The square that completes a task. */
export function TodoCheck({ todo, onToggle }: { todo: Todo; onToggle: () => void }) {
  const { t } = useTranslation()
  const overdue = !todo.completed && dueGroup(todo.due_date) === 'overdue'
  return (
    <button type="button" role="checkbox" aria-checked={todo.completed} className={styles.checkbox} data-overdue={overdue || undefined}
      onClick={onToggle} aria-label={`${t('todos.markComplete')}: ${todo.title}`}>
      {todo.completed && <Check size={18} strokeWidth={3} aria-hidden />}
    </button>
  )
}

const REPEAT_LABEL = { daily: 'todos.everyDay', weekly: 'todos.everyWeek', monthly: 'todos.everyMonth', yearly: 'todos.everyYear' } as const

/** The small line under a title: when, how often, which list. `brief` leaves out what Today has no room for. */
export function TodoMeta({ todo, list, brief }: { todo: Todo; list: TodoList | undefined; brief?: boolean }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'he' ? 'he-IL' : 'en-US'
  const group = dueGroup(todo.due_date)
  const time = todo.due_time?.slice(0, 5)
  const done = todo.subtasks?.filter(s => s.done).length ?? 0
  // A time already says "today".
  const day = todo.due_date && !(group === 'today' && time) && formatDue(todo.due_date, locale, { today: t('todos.today'), tomorrow: t('todos.tomorrow') })
  const parts = [
    day && <span key="day">{day}</span>,
    time && <span key="time" className={styles.metaIcon}>{!brief && <Bell size={13} aria-hidden />}<bdi>{time}</bdi></span>,
    !brief && todo.priority !== 'medium' && <span key="priority">{t(todo.priority === 'high' ? 'todos.priorityHigh' : 'todos.priorityLow')}</span>,
    !brief && todo.recurrence_type !== 'none' && <span key="repeat" className={styles.metaIcon}><Repeat size={13} aria-hidden />{t(REPEAT_LABEL[todo.recurrence_type])}</span>,
    todo.subtasks?.length > 0 && <span key="sub">{t('todos.doneOf', { done, total: todo.subtasks.length })}</span>,
    list && <span key="list" className={styles.metaIcon}><i className="swatch-dot" style={{ background: listColor(list.color) }} />{list.name}</span>,
    ...(brief ? [] : (todo.tags ?? []).map(tag => <span key={`#${tag}`}>#{tag}</span>)),
  ].filter(Boolean)
  if (!parts.length) return null
  return <span className={styles.meta} data-overdue={(!todo.completed && group === 'overdue') || undefined}>{parts}</span>
}

interface Props {
  todo: Todo
  list: TodoList | undefined
  dragging: boolean
  onToggle: () => void
  onDelete: () => void
  onOpen: () => void
  onToggleSubtask: (subtaskId: string) => void
  /** Only in manual order. */
  onGrab?: (e: React.PointerEvent) => void
  onMove?: (step: -1 | 1) => void
}

export function TodoItem({ todo, list, dragging, onToggle, onDelete, onOpen, onToggleSubtask, onGrab, onMove }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [dx, setDx] = useState(0)
  const touch = useRef<{ x: number; y: number; active: boolean } | null>(null)
  const swipedAt = useRef(0)

  const rtl = i18n.language === 'he'
  const subtasks = todo.subtasks ?? []
  // Swiping toward the end of the line completes; toward the start deletes.
  const completing = rtl ? dx < 0 : dx > 0

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType !== 'touch' || (e.target as HTMLElement).closest('[data-no-swipe]')) return
    touch.current = { x: e.clientX, y: e.clientY, active: false }
  }
  function onPointerMove(e: React.PointerEvent) {
    const s = touch.current
    if (!s) return
    const x = e.clientX - s.x
    if (!s.active) {
      if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(e.clientY - s.y)) return
      s.active = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    setDx(x)
  }
  function endSwipe(act: boolean) {
    if (touch.current?.active) {
      swipedAt.current = Date.now()
      if (act && Math.abs(dx) >= SWIPE_DISTANCE) (completing ? onToggle : onDelete)()
    }
    touch.current = null
    setDx(0)
  }

  return (
    <div className={styles.swipeRow} data-todo-id={todo.id} data-dragging={dragging || undefined}>
      {dx !== 0 && (
        <div className={`${styles.swipeBack} ${completing ? styles.swipeDone : styles.swipeDelete}`} data-side={dx > 0 ? 'left' : 'right'} data-ready={Math.abs(dx) >= SWIPE_DISTANCE || undefined}>
          {completing ? <Check size={20} /> : <Trash2 size={20} />}
        </div>
      )}
      <div
        className={styles.item}
        data-done={todo.completed}
        style={dx ? { transform: `translateX(${dx}px)`, transition: 'none' } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => endSwipe(true)}
        onPointerCancel={() => endSwipe(false)}
        onClickCapture={e => { if (Date.now() - swipedAt.current < 300) { e.preventDefault(); e.stopPropagation() } }}
      >
        <div className={styles.itemMain} data-open={open || undefined}>
          {onGrab && (
            <button
              type="button" className={styles.dragHandle} data-no-swipe title={t('todos.dragSort')} aria-label={t('todos.dragSort')}
              onPointerDown={onGrab}
              // Stops the browser from dragging the whole widget card instead.
              draggable onDragStart={e => { e.preventDefault(); e.stopPropagation() }}
              onKeyDown={e => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                onMove?.(e.key === 'ArrowUp' ? -1 : 1)
              }}
            ><GripVertical size={16} /></button>
          )}
          <TodoCheck todo={todo} onToggle={onToggle} />

          <div className={styles.itemContent}>
            <button type="button" className={styles.itemOpen} onClick={onOpen} title={t('todos.editTask')}>
              <span className={styles.itemTitle} dir="auto">{todo.title}</span>
              <TodoMeta todo={todo} list={list} />
            </button>
            {open && subtasks.map(s => (
              <label key={s.id} className={styles.subRow} data-done={s.done}>
                <input type="checkbox" checked={s.done} onChange={() => onToggleSubtask(s.id)} />
                <span>{s.title}</span>
              </label>
            ))}
          </div>

          {subtasks.length > 0 && (
            <button type="button" className={styles.expandBtn} aria-expanded={open} aria-label={t('todos.subtasks')} title={t('todos.subtasks')} onClick={() => setOpen(o => !o)}>
              <ChevronDown size={18} />
            </button>
          )}
          <button type="button" className={styles.deleteBtn} onClick={onDelete} title={t('todos.deleteTask')} aria-label={`${t('todos.deleteTask')}: ${todo.title}`}><X size={16} /></button>
        </div>
      </div>
    </div>
  )
}
