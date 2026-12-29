import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, Check, GripVertical, ListChecks, Repeat, Trash2 } from 'lucide-react'
import type { Todo, TodoList } from '../../lib/supabase'
import { dueGroup, formatDue } from './dates'
import { listColor } from './useTodoLists'
import styles from './Todos.module.css'

const SWIPE_DISTANCE = 90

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

  const locale = i18n.language === 'he' ? 'he-IL' : 'en-US'
  const rtl = i18n.language === 'he'
  const overdue = !todo.completed && dueGroup(todo.due_date) === 'overdue'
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
        <div className={styles.itemMain}>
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
          <button type="button" role="checkbox" aria-checked={todo.completed} className={styles.checkbox} onClick={onToggle} aria-label={t('todos.markComplete')}>
            {todo.completed && '✓'}
          </button>

          <div className={styles.itemContent}>
            <button type="button" className={styles.itemOpen} onClick={onOpen} title={t('todos.editTask')}>
              <span className={styles.itemTitle}>{todo.title}</span>
            </button>
            <div className={styles.itemMeta} onClick={onOpen}>
              <span className={`${styles.priorityDot} ${styles[todo.priority]}`} title={`${t('todos.priority')}: ${t('todos.' + todo.priority)}`} />
              {todo.due_date && (
                <span className={`${styles.dueDate} ${overdue ? styles.overdue : ''}`}>
                  {formatDue(todo.due_date, locale, { today: t('todos.today'), tomorrow: t('todos.tomorrow') })}
                </span>
              )}
              {todo.due_time && <span className={styles.dueDate}><Bell size={11} /> <bdi>{todo.due_time.slice(0, 5)}</bdi></span>}
              {todo.recurrence_type !== 'none' && (
                <span className={styles.dueDate} title={t('todos.repeat' + todo.recurrence_type[0].toUpperCase() + todo.recurrence_type.slice(1))}><Repeat size={11} /></span>
              )}
              {subtasks.length > 0 && (
                <button type="button" className={styles.subCount} aria-expanded={open} aria-label={t('todos.subtasks')} onClick={e => { e.stopPropagation(); setOpen(o => !o) }}>
                  <ListChecks size={12} /> <bdi>{subtasks.filter(s => s.done).length}/{subtasks.length}</bdi>
                </button>
              )}
              {list && <span className={styles.tagSmall}><i className={styles.listDot} style={{ background: listColor(list.color) }} />{list.name}</span>}
              {todo.tags?.map(tag => <span key={tag} className={styles.tagSmall}>{tag}</span>)}
            </div>
            {open && subtasks.map(s => (
              <label key={s.id} className={styles.subRow} data-done={s.done}>
                <input type="checkbox" checked={s.done} onChange={() => onToggleSubtask(s.id)} />
                <span>{s.title}</span>
              </label>
            ))}
          </div>

          <button type="button" className={styles.deleteBtn} onClick={onDelete} title={t('todos.deleteTask')} aria-label={t('todos.deleteTask')}>✕</button>
        </div>
      </div>
    </div>
  )
}
