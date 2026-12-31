import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { TodoList } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { toastError } from '../ui/toast'

export const LIST_COLORS = ['sky', 'sage', 'tangerine', 'coral', 'lavender', 'magenta']
export const listColor = (c: string) => `var(--${LIST_COLORS.includes(c) ? c : 'sky'})`

export function useTodoLists(active: boolean) {
  const { user } = useAuth()
  const uid = user?.id
  const [lists, setLists] = useState<TodoList[]>([])

  useEffect(() => {
    if (!uid || !active) return
    supabase.from('todo_lists').select('*').eq('user_id', uid).order('sort_order').order('id').then(({ data, error }) => {
      if (error) toastError(error, 'errors.loadFailed')
      else setLists(data ?? [])
    })
  }, [uid, active])

  async function createList(name: string, color: string): Promise<TodoList | null> {
    const { data, error } = await supabase.from('todo_lists')
      .insert([{ name, color, sort_order: lists.length, user_id: uid }]).select().single()
    if (error) { toastError(error, 'errors.saveFailed'); return null }
    setLists(prev => [...prev, data])
    return data
  }

  async function updateList(id: number, changes: { name: string; color: string }): Promise<boolean> {
    const { error } = await supabase.from('todo_lists').update(changes).eq('id', id)
    if (error) { toastError(error, 'errors.saveFailed'); return false }
    setLists(prev => prev.map(l => l.id === id ? { ...l, ...changes } : l))
    return true
  }

  async function deleteList(id: number): Promise<boolean> {
    const { error } = await supabase.from('todo_lists').delete().eq('id', id)
    if (error) { toastError(error, 'errors.deleteFailed'); return false }
    setLists(prev => prev.filter(l => l.id !== id))
    return true
  }

  return { lists, createList, updateList, deleteList }
}
