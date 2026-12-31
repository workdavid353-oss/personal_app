import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import type { Todo } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { getNextOccurrence, needsRollover } from './recurrence'
import { toast, toastError } from '../ui/toast'
import { friendlyError } from '../../lib/errors'
import { shareHook } from '../../lib/shareHook'
import { useTodoLists } from './useTodoLists'

export type NewTodo = Omit<Todo, 'id' | 'created_at' | 'updated_at' | 'completed' | 'sort_order' | 'user_id'>

const TABLE = 'table_todos'
const clearChecks = (t: Todo) => (t.subtasks ?? []).map(s => ({ ...s, done: false }))

/** Loads and saves the user's tasks. Every change shows at once and is undone if the save fails. */
function useTodosData(active: boolean) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const uid = user?.id
  const lists = useTodoLists(active)
  const [todos, setTodos] = useState<Todo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Undo buttons run later, so they need the current list and not the one from their render.
  const latest = useRef<Todo[]>([])
  useEffect(() => { latest.current = todos }, [todos])

  const fetchTodos = useCallback(async () => {
    if (!uid) return
    setLoading(true)
    const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', uid).order('sort_order', { ascending: true })
    if (error) { setError(friendlyError(error, 'errors.loadFailed')); setLoading(false); return }
    setError(null)

    const fetched: Todo[] = (data ?? []).map((t: Todo) => ({
      ...t,
      recurrence_type: t.recurrence_type ?? 'none',
      recurrence_weekdays: t.recurrence_weekdays ?? null,
      subtasks: t.subtasks ?? [],
    }))
    setTodos(await Promise.all(fetched.map(async t => {
      if (!needsRollover(t.due_date, t.recurrence_type)) return t
      const due_date = getNextOccurrence(t.due_date, t.recurrence_type, t.recurrence_weekdays, new Date())
      if (!due_date) return t
      const changes = { due_date, completed: false, subtasks: clearChecks(t), updated_at: new Date().toISOString() }
      const { error } = await supabase.from(TABLE).update(changes).eq('id', t.id)
      if (error) { toastError(error, 'errors.saveFailed'); return t }
      return { ...t, ...changes }
    })))
    setLoading(false)
  }, [uid])

  useEffect(() => { if (active) fetchTodos() }, [active, fetchTodos])

  async function add(todo: NewTodo): Promise<boolean> {
    const sort_order = Math.max(-1, ...latest.current.map(t => t.sort_order)) + 1
    const { data, error } = await supabase.from(TABLE)
      .insert([{ ...todo, completed: false, sort_order, user_id: uid ?? null }]).select().single()
    if (error) { toastError(error, 'errors.saveFailed'); return false }
    setTodos(prev => [...prev, data])
    return true
  }

  async function update(id: number, changes: Partial<Todo>): Promise<boolean> {
    const before = latest.current.find(t => t.id === id)
    setTodos(prev => prev.map(t => t.id === id ? { ...t, ...changes } : t))
    const { error } = await supabase.from(TABLE).update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id)
    if (!error) return true
    if (before) setTodos(prev => prev.map(t => t.id === id ? before : t))
    toastError(error, 'errors.saveFailed')
    return false
  }

  async function toggle(todo: Todo) {
    const completed = !todo.completed
    if (await update(todo.id, { completed }) && completed) {
      toast(t('todos.doneToast', { title: todo.title }), 'info', {
        label: t('common.undo'), onClick: () => { update(todo.id, { completed: false }) },
      })
    }
  }

  async function remove(todo: Todo) {
    setTodos(prev => prev.filter(x => x.id !== todo.id))
    const { error } = await supabase.from(TABLE).delete().eq('id', todo.id)
    if (error) {
      setTodos(prev => [...prev, todo])
      toastError(error, 'errors.deleteFailed')
      return
    }
    toast(t('todos.deletedToast', { title: todo.title }), 'info', {
      label: t('common.undo'),
      onClick: async () => {
        // The row is really gone, so put back a copy (the database gives it a new id).
        const { id: _id, ...copy } = todo
        const { data, error } = await supabase.from(TABLE).insert([copy]).select().single()
        if (error) toastError(error, 'errors.saveFailed')
        else setTodos(prev => [...prev, data])
      },
    })
  }

  /** Saves a new manual order: ids in the order they should appear. */
  async function reorder(ids: number[]) {
    const before = latest.current
    const position = new Map(ids.map((id, i) => [id, i]))
    const next = before.map(t => ({ ...t, sort_order: position.get(t.id) ?? t.sort_order }))
    const changed = next.filter((t, i) => t.sort_order !== before[i].sort_order)
    if (!changed.length) return
    setTodos(next)
    const results = await Promise.all(changed.map(t => supabase.from(TABLE).update({ sort_order: t.sort_order }).eq('id', t.id)))
    const failed = results.find(r => r.error)
    if (failed) { setTodos(before); toastError(failed.error, 'errors.saveFailed') }
  }

  /** The database clears list_id itself when a list is deleted; this keeps the screen in step. */
  function forgetList(listId: number) {
    setTodos(prev => prev.map(t => t.list_id === listId ? { ...t, list_id: null } : t))
  }

  return { todos, loading, error, fetchTodos, add, update, toggle, remove, reorder, forgetList, ...lists }
}

/** One copy for the whole app: loading also moves repeating tasks forward, so it must happen once. */
export const [TodosProvider, useTodos] = shareHook(useTodosData)
