// src/components/Notes/useNotes.ts
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import type { Note } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { DEFAULT_NOTE_COLOR } from './colors'
import { friendlyError } from '../../lib/errors'
import { toastError } from '../ui/toast'

export function useNotes() {
  const { user } = useAuth()
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // ─── Fetch ────────────────────────────────────────────────────────────────
  const fetchNotes = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('table_notes')
      .select('*')
      .order('sort_order', { ascending: true })

    if (error) setError(friendlyError(error, 'errors.loadFailed'))
    else { setError(null); setNotes(data as Note[]) }
    setLoading(false)
  }, [])

  useEffect(() => { fetchNotes() }, [fetchNotes])

  // ─── Create ───────────────────────────────────────────────────────────────
  const addNote = useCallback(async (categoryId: number | null = null) => {
    const maxOrder = notes.reduce((m, n) => Math.max(m, n.sort_order), 0)

    const { data, error } = await supabase
      .from('table_notes')
      .insert({
        content: '',
        title: null,
        color: DEFAULT_NOTE_COLOR,
        category_id: categoryId,
        sort_order: maxOrder + 1,
        user_id: user?.id ?? null,
      })
      .select()
      .single()

    if (error) toastError(error, 'errors.saveFailed')
    else setNotes(prev => [...prev, data as Note])
  }, [notes, user])

  // ─── Update content / title / category / completed ────────────────────────
  const updateNote = useCallback(
    async (id: number, changes: Partial<Pick<Note, 'content' | 'title' | 'category_id' | 'completed'>>) => {
      const before = notes.find(n => n.id === id)
      setNotes(prev => prev.map(n => (n.id === id ? { ...n, ...changes } : n)))
      const { error } = await supabase.from('table_notes').update(changes).eq('id', id)
      if (error) {
        if (before) setNotes(prev => prev.map(n => (n.id === id ? before : n)))
        toastError(error, 'errors.saveFailed')
      }
    },
    [notes]
  )

  // ─── Reorder (drag & drop) ────────────────────────────────────────────────
  const reorderNotes = useCallback(
    async (fromIndex: number, toIndex: number) => {
      const reordered = [...notes]
      const [moved] = reordered.splice(fromIndex, 1)
      reordered.splice(toIndex, 0, moved)

      // Assign new sort_order values
      const updated = reordered.map((n, i) => ({ ...n, sort_order: i }))
      setNotes(updated)

      // Persist all changed sort_orders; on failure reload the real order from the DB
      const results = await Promise.all(updated.map(n =>
        supabase.from('table_notes').update({ sort_order: n.sort_order }).eq('id', n.id)
      ))
      const failed = results.find(r => r.error)
      if (failed) { toastError(failed.error, 'errors.saveFailed'); fetchNotes() }
    },
    [notes, fetchNotes]
  )

  // ─── Delete ───────────────────────────────────────────────────────────────
  const deleteNote = useCallback(async (id: number) => {
    const { error } = await supabase.from('table_notes').delete().eq('id', id)
    if (error) { toastError(error, 'errors.deleteFailed'); return false }
    setNotes(prev => prev.filter(n => n.id !== id))
    return true
  }, [])

  return { notes, loading, error, refetch: fetchNotes, addNote, updateNote, reorderNotes, deleteNote }
}
