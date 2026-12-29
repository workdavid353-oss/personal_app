import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { table_links_group, table_links } from '../../lib/supabase'
import { toastError } from '../ui/toast'

export interface LinkGroup extends table_links_group {
  visible: boolean | null
  sort_order: number | null
}

export interface LinkRow extends table_links {
  visible: boolean | null
  sort_order: number | null
  username: string | null
  password: string | null
}

interface Sortable { id: number; sort_order: number | null; created_at: string }

const bySortOrder = (a: Sortable, b: Sortable) =>
  (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at) || a.id - b.id

const nextOrder = (rows: Sortable[]) => rows.reduce((max, r) => Math.max(max, (r.sort_order ?? 0) + 1), 0)

/** Rows whose sort_order changes when `id` takes the place of `targetId`. */
function reorder<T extends Sortable>(rows: T[], id: number, targetId: number): T[] {
  const next = [...rows]
  const to = next.findIndex(r => r.id === targetId)
  const [moved] = next.splice(next.findIndex(r => r.id === id), 1)
  next.splice(to, 0, moved)
  return next.map((r, i) => ({ ...r, sort_order: i })).filter(r => rows.find(o => o.id === r.id)!.sort_order !== r.sort_order)
}

/** Links and categories of the signed-in user. Every change resolves to false/null (after a toast) when it fails. */
export function useLinks(userId: string | undefined) {
  const [groups, setGroups] = useState<LinkGroup[]>([])
  const [links, setLinks] = useState<LinkRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) return
    let stale = false
    setLoading(true)
    Promise.all([
      supabase.from('table_links_group').select('*').eq('user_id', userId),
      supabase.from('table_links').select('*').eq('user_id', userId),
    ]).then(([g, l]) => {
      if (stale) return
      if (g.error || l.error) toastError(g.error ?? l.error, 'errors.loadFailed')
      setGroups(((g.data ?? []) as LinkGroup[]).sort(bySortOrder))
      setLinks(((l.data ?? []) as LinkRow[]).sort(bySortOrder))
      setLoading(false)
    })
    return () => { stale = true }
  }, [userId])

  const addGroup = useCallback(async (name: string): Promise<LinkGroup | null> => {
    const { data, error } = await supabase.from('table_links_group')
      .insert([{ group_name: name, visible: true, sort_order: nextOrder(groups), user_id: userId }]).select().single()
    if (error || !data) { toastError(error, 'errors.saveFailed'); return null }
    setGroups(prev => [...prev, data as LinkGroup])
    return data as LinkGroup
  }, [groups, userId])

  const patchGroup = useCallback(async (id: number, data: Partial<LinkGroup>) => {
    const { error } = await supabase.from('table_links_group').update(data).eq('id', id)
    if (error) { toastError(error, 'errors.saveFailed'); return false }
    setGroups(prev => prev.map(g => g.id === id ? { ...g, ...data } : g))
    return true
  }, [])

  /** Deletes the category and every link in it. */
  const removeGroup = useCallback(async (id: number) => {
    const l = await supabase.from('table_links').delete().eq('group_link_id', id)
    if (l.error) { toastError(l.error, 'errors.deleteFailed'); return false }
    setLinks(prev => prev.filter(x => x.group_link_id !== id))
    const g = await supabase.from('table_links_group').delete().eq('id', id)
    if (g.error) { toastError(g.error, 'errors.deleteFailed'); return false }
    setGroups(prev => prev.filter(x => x.id !== id))
    return true
  }, [])

  const addLink = useCallback(async (data: Partial<LinkRow>) => {
    const siblings = links.filter(l => l.group_link_id === data.group_link_id)
    const { data: row, error } = await supabase.from('table_links')
      .insert([{ ...data, visible: true, sort_order: nextOrder(siblings), user_id: userId }]).select().single()
    if (error || !row) { toastError(error, 'errors.saveFailed'); return false }
    setLinks(prev => [...prev, row as LinkRow])
    return true
  }, [links, userId])

  const patchLink = useCallback(async (id: number, data: Partial<LinkRow>) => {
    const current = links.find(l => l.id === id)
    // Moved to another category: goes to the end of it.
    const moved = data.group_link_id !== undefined && data.group_link_id !== current?.group_link_id
    const patch = moved ? { ...data, sort_order: nextOrder(links.filter(l => l.group_link_id === data.group_link_id)) } : data
    const { error } = await supabase.from('table_links').update(patch).eq('id', id)
    if (error) { toastError(error, 'errors.saveFailed'); return false }
    setLinks(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l).sort(bySortOrder))
    return true
  }, [links])

  const removeLink = useCallback(async (id: number) => {
    const { error } = await supabase.from('table_links').delete().eq('id', id)
    if (error) { toastError(error, 'errors.deleteFailed'); return false }
    setLinks(prev => prev.filter(l => l.id !== id))
    return true
  }, [])

  const moveGroup = useCallback(async (id: number, targetId: number) => {
    const changed = reorder(groups, id, targetId)
    const previous = groups
    setGroups(groups.map(g => changed.find(c => c.id === g.id) ?? g).sort(bySortOrder))
    const results = await Promise.all(changed.map(g => supabase.from('table_links_group').update({ sort_order: g.sort_order }).eq('id', g.id)))
    const failed = results.find(r => r.error)
    if (failed) { setGroups(previous); toastError(failed.error, 'errors.saveFailed') }
  }, [groups])

  const moveLink = useCallback(async (link: LinkRow, targetId: number) => {
    const changed = reorder(links.filter(l => l.group_link_id === link.group_link_id), link.id, targetId)
    const previous = links
    setLinks(links.map(l => changed.find(c => c.id === l.id) ?? l).sort(bySortOrder))
    const results = await Promise.all(changed.map(l => supabase.from('table_links').update({ sort_order: l.sort_order }).eq('id', l.id)))
    const failed = results.find(r => r.error)
    if (failed) { setLinks(previous); toastError(failed.error, 'errors.saveFailed') }
  }, [links])

  return { groups, links, loading, addGroup, patchGroup, removeGroup, moveGroup, addLink, patchLink, removeLink, moveLink }
}
