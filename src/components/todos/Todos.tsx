import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListFilter, Pencil, Plus, Search } from 'lucide-react'
import type { Todo } from '../../lib/supabase'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { EmptyState } from '../ui/EmptyState'
import { MenuButton, ScreenHeader } from '../ui/ScreenHeader'
import { byDue, byPriority, dayStr, dueGroup, DUE_GROUPS } from './dates'
import type { DueGroup } from './dates'
import { useTodos } from './useTodos'
import { listColor } from './useTodoLists'
import { TodoItem } from './TodoItem'
import { TodoForm } from './TodoForm'
import { ListModal } from './ListModal'
import styles from './Todos.module.css'

type SortBy = 'due' | 'priority' | 'order'
type Status = 'active' | 'completed' | 'all'
const PRIORITIES: Todo['priority'][] = ['high', 'medium', 'low']
const SORT_KEY = 'todos-sort'

function savedSort(): SortBy {
  const s = localStorage.getItem(SORT_KEY)
  return s === 'priority' || s === 'order' ? s : 'due'
}

function move(ids: number[], from: number, to: number) {
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export default function Todos() {
  const { t } = useTranslation()
  const { todos, loading, error, fetchTodos, add, update, toggle, remove, reorder, forgetList, lists, createList, updateList, deleteList } = useTodos()
  const isMobile = useMediaQuery(MOBILE_QUERY)

  const [form, setForm] = useState<Todo | 'new' | null>(null)
  const [listModal, setListModal] = useState<'new' | 'edit' | null>(null)

  const [status, setStatus] = useState<Status>('active')
  const [sortBy, setSortBy] = useState<SortBy>(savedSort)
  const [listId, setListId] = useState<number | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState<Todo['priority'] | null>(null)
  const [due, setDue] = useState<DueGroup | null>(null)
  const [tag, setTag] = useState<string | null>(null)

  // Quick add
  const [draft, setDraft] = useState('')
  const [draftDue, setDraftDue] = useState<string | null>(null)
  const [draftPriority, setDraftPriority] = useState<Todo['priority']>('medium')
  const adding = useRef(false)

  // While a task is being dragged: the order shown on screen, saved when it is dropped.
  const [drag, setDrag] = useState<{ id: number; ids: number[] } | null>(null)
  const stopDrag = useRef<(() => void) | null>(null)
  useEffect(() => () => stopDrag.current?.(), [])

  const allTags = Array.from(new Set(todos.flatMap(x => x.tags ?? []))).sort()
  const activeList = lists.find(l => l.id === listId)
  const inList = todos.filter(x => !activeList || x.list_id === activeList.id)
  const activeCount = inList.filter(x => !x.completed).length
  const filterCount = [query.trim(), priority, due, tag].filter(Boolean).length
  // Shown as a mark on the filter button, because these choices are behind it.
  const changedView = filterCount > 0 || status !== 'active' || sortBy !== 'due'

  const q = query.trim().toLowerCase()
  const visible = inList
    .filter(x => status === 'all' || x.completed === (status === 'completed'))
    .filter(x => !priority || x.priority === priority)
    .filter(x => !due || dueGroup(x.due_date) === due)
    .filter(x => !tag || x.tags?.includes(tag))
    .filter(x => !q || [x.title, x.content, ...(x.tags ?? []), ...(x.subtasks ?? []).map(s => s.title)].some(s => s?.toLowerCase().includes(q)))
    .sort(sortBy === 'priority' ? byPriority : sortBy === 'due' ? byDue : (a, b) => a.sort_order - b.sort_order)
  if (drag) visible.sort((a, b) => drag.ids.indexOf(a.id) - drag.ids.indexOf(b.id))

  // Groups say "overdue", which means nothing for finished tasks.
  const grouped = sortBy === 'due' && status === 'active'

  function changeSort(s: SortBy) {
    setSortBy(s)
    localStorage.setItem(SORT_KEY, s)
  }

  function clearFilters() {
    setQuery(''); setPriority(null); setDue(null); setTag(null)
  }

  async function quickAdd() {
    const title = draft.trim()
    if (!title || adding.current) return
    adding.current = true
    const ok = await add({
      title, content: null, priority: draftPriority, due_date: draftDue, due_time: null,
      list_id: activeList?.id ?? null, subtasks: [], tags: null, recurrence_type: 'none', recurrence_weekdays: null,
    })
    adding.current = false
    if (ok) { setDraft(''); setDraftDue(null); setDraftPriority('medium') }
  }

  const manualIds = () => [...todos].sort((a, b) => a.sort_order - b.sort_order).map(x => x.id)

  function grab(e: React.PointerEvent, id: number) {
    if (e.button !== 0) return
    e.preventDefault()
    let ids = manualIds()
    setDrag({ id, ids })

    const onMove = (ev: PointerEvent) => {
      const row = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-todo-id]')
      const over = Number(row?.dataset.todoId)
      if (!row || over === id) return
      const from = ids.indexOf(id), to = ids.indexOf(over)
      if (to < 0) return
      // Swap only past the middle, so rows of different heights don't flicker.
      const box = row.getBoundingClientRect()
      const past = ev.clientY > box.top + box.height / 2
      if (to > from ? !past : past) return
      ids = move(ids, from, to)
      setDrag({ id, ids })
    }
    const finish = (save: boolean) => {
      stopDrag.current?.()
      setDrag(null)
      if (save) reorder(ids)
    }
    const onUp = () => finish(true)
    const onCancel = () => finish(false)
    // On window, because React moves the row in the page while it is being dragged.
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    stopDrag.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      stopDrag.current = null
    }
  }

  function moveByKey(id: number, step: -1 | 1) {
    const neighbour = visible[visible.findIndex(x => x.id === id) + step]
    if (!neighbour) return
    const ids = manualIds()
    reorder(move(ids, ids.indexOf(id), ids.indexOf(neighbour.id)))
  }

  const renderItem = (todo: Todo) => (
    <TodoItem
      key={todo.id}
      todo={todo}
      list={activeList ? undefined : lists.find(l => l.id === todo.list_id)}
      dragging={drag?.id === todo.id}
      onToggle={() => toggle(todo)}
      onDelete={() => remove(todo)}
      onOpen={() => setForm(todo)}
      onToggleSubtask={sid => update(todo.id, { subtasks: todo.subtasks.map(s => s.id === sid ? { ...s, done: !s.done } : s) })}
      onGrab={sortBy === 'order' ? e => grab(e, todo.id) : undefined}
      onMove={step => moveByKey(todo.id, step)}
    />
  )

  const chip = (key: string, label: string, on: boolean, onClick: () => void) => (
    <button key={key} type="button" className="chip" aria-pressed={on}
      // Keeps the phone keyboard open while picking a date in quick add.
      onMouseDown={e => e.preventDefault()} onClick={onClick}>{label}</button>
  )

  return (
    <>
      {isMobile && (
        <ScreenHeader title={t('todos.title')} sub={t('todos.open', { count: activeCount })}>
          <MenuButton />
          <button type="button" className="icon-btn icon-btn-main" onClick={() => setForm('new')} aria-label={t('todos.newTask')}><Plus size={24} /></button>
        </ScreenHeader>
      )}
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('todos.title')}</h2>
        <span className="card-subtitle">{t('todos.open', { count: activeCount })}</span>
        <div className="card-tools">
          <button type="button" className={styles.newBtn} onClick={() => setForm('new')} aria-label={t('todos.newTask')}><Plus size={16} />{t('todos.addShort')}</button>
        </div>
      </div>

      <div className={styles.bar}>
        <div className="chips">
          {chip('all', t('common.all'), !activeList, () => setListId(null))}
          {lists.map(l => (
            <button key={l.id} type="button" className="chip" aria-pressed={activeList?.id === l.id} onClick={() => setListId(l.id)}>
              <i className="swatch-dot" style={{ background: listColor(l.color) }} />{l.name}
            </button>
          ))}
          {activeList && <button type="button" className="chip" onClick={() => setListModal('edit')} title={t('todos.editList')} aria-label={t('todos.editList')}><Pencil size={16} /></button>}
          <button type="button" className="chip" onClick={() => setListModal('new')} title={t('todos.newList')} aria-label={t('todos.newList')}><Plus size={16} /></button>
        </div>
        <button type="button" className={`chip ${styles.filterBtn}`} data-on={changedView || undefined} onClick={() => setShowFilters(x => !x)} aria-expanded={showFilters} title={t('todos.filter')} aria-label={t('todos.filter')}>
          <ListFilter size={18} />
        </button>
      </div>

      {showFilters && (
        <div className={styles.filterPanel}>
          <div className="field-box">
            <Search size={18} aria-hidden />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('todos.search')} aria-label={t('todos.search')} />
          </div>
          <div className={styles.filterRow} role="group" aria-label={t('todos.status')}>
            {(['active', 'completed', 'all'] as const).map(s => chip(s, t(s === 'all' ? 'common.all' : 'todos.' + s), status === s, () => setStatus(s)))}
          </div>
          <label className={styles.sort}>
            <span className={styles.label}>{t('todos.sort')}</span>
            <select value={sortBy} onChange={e => changeSort(e.target.value as SortBy)}>
              <option value="due">{t('todos.byDueDate')}</option>
              <option value="priority">{t('todos.byPriority')}</option>
              <option value="order">{t('todos.manualOrder')}</option>
            </select>
          </label>
          <div className={styles.filterRow} role="group" aria-label={t('todos.priority')}>{PRIORITIES.map(p => chip(p, t(p === 'medium' ? 'todos.normal' : 'todos.' + p), priority === p, () => setPriority(priority === p ? null : p)))}</div>
          <div className={styles.filterRow} role="group" aria-label={t('todos.dueDate')}>{DUE_GROUPS.map(g => chip(g, t('todos.group.' + g), due === g, () => setDue(due === g ? null : g)))}</div>
          {allTags.length > 0 && <div className={styles.filterRow} role="group" aria-label={t('todos.tags')}>{allTags.map(x => chip(x, x, tag === x, () => setTag(tag === x ? null : x)))}</div>}
        </div>
      )}

      <div className={`field-box ${styles.quickAdd}`}>
        <Plus size={18} aria-hidden />
        <input
          placeholder={t('todos.quickAdd')}
          aria-label={t('todos.quickAdd')}
          enterKeyHint="done"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) quickAdd() }}
        />
        {draft.trim() && <button type="button" className={styles.quickSave} onMouseDown={e => e.preventDefault()} onClick={quickAdd}>{t('common.add')}</button>}
      </div>
      {draft.trim() && (
        <div className={styles.filterRow}>
          {([['today', 0], ['tomorrow', 1], ['nextWeek', 7]] as const).map(([key, days]) => {
            const day = dayStr(days)
            return chip(key, t('todos.' + key), draftDue === day, () => setDraftDue(draftDue === day ? null : day))
          })}
          <span className={styles.chipGap} />
          {PRIORITIES.map(p => chip(p, t(p === 'medium' ? 'todos.normal' : 'todos.' + p), draftPriority === p, () => setDraftPriority(p)))}
        </div>
      )}

      <div className={styles.todoList}>
        {loading && <div className={styles.box}><EmptyState>{t('common.loading')}</EmptyState></div>}
        {!loading && error && <div className={styles.box}><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: fetchTodos }}>{error}</EmptyState></div>}
        {!loading && !error && visible.length === 0 && (
          <div className={styles.box}>
            {filterCount > 0
              ? <EmptyState action={{ label: t('todos.clearFilters'), onClick: clearFilters }}>{t('todos.noMatches')}</EmptyState>
              : <EmptyState>{t(status === 'completed' ? 'todos.noCompleted' : 'todos.noTasks')}</EmptyState>}
          </div>
        )}
        {!grouped && visible.length > 0 && <div className={styles.box}>{visible.map(renderItem)}</div>}
        {grouped && DUE_GROUPS.map(g => {
          const items = visible.filter(x => dueGroup(x.due_date) === g)
          if (!items.length) return null
          return (
            <section key={g} aria-label={t('todos.group.' + g)}>
              <h3 className={styles.groupTitle} data-group={g}>{t('todos.group.' + g)}</h3>
              <div className={styles.box}>{items.map(renderItem)}</div>
            </section>
          )
        })}
      </div>

      {form && (
        <TodoForm
          key={form === 'new' ? 'new' : form.id}
          todo={form === 'new' ? null : form}
          lists={lists}
          defaultListId={activeList?.id ?? null}
          existingTags={allTags}
          onSave={values => form === 'new' ? add(values) : update(form.id, values)}
          onDelete={form === 'new' ? undefined : () => { remove(form); setForm(null) }}
          onClose={() => setForm(null)}
        />
      )}
      {listModal && (
        <ListModal
          list={listModal === 'edit' ? activeList ?? null : null}
          onSave={async (name, color) => {
            if (listModal === 'edit' && activeList) return updateList(activeList.id, { name, color })
            const created = await createList(name, color)
            if (created) setListId(created.id)
            return !!created
          }}
          onDelete={async () => {
            if (!activeList || !(await deleteList(activeList.id))) return false
            forgetList(activeList.id)
            setListId(null)
            return true
          }}
          onClose={() => setListModal(null)}
        />
      )}
    </div>
    </>
  )
}
