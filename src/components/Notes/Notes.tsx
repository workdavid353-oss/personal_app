// src/components/Notes/Notes.tsx
import { useRef, useState } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNotes } from './useNotes'
import { useNoteCategories } from './useNoteCategories'
import NoteItem from './NoteItem'
import CategoryBar, { type CategoryFilter } from './CategoryBar'
import { useMediaQuery, MOBILE_QUERY } from '../../lib/useMediaQuery'
import { EmptyState } from '../ui/EmptyState'
import { MenuButton, ScreenHeader } from '../ui/ScreenHeader'
import { confirmDialog } from '../ui/confirm'
import { noteMatches, searchWords } from './search'
import type { Note } from '../../lib/supabase'
import styles from './Notes.module.css'

export default function Notes() {
  const { t } = useTranslation()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const { notes, loading, error, refetch, addNote, updateNote, reorderNotes, deleteNote } = useNotes()
  const { categories, addCategory, updateCategory, deleteCategory } = useNoteCategories()
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('all')
  const [query, setQuery] = useState('')
  const words = searchWords(query)
  const searchRef = useRef<HTMLInputElement>(null)
  const dragIndex = useRef<number | null>(null)

  const handleDragStart = (index: number) => { dragIndex.current = index }
  const handleDragEnter = (index: number) => {
    if (dragIndex.current === null || dragIndex.current === index) return
    reorderNotes(dragIndex.current, index)
    dragIndex.current = index
  }
  const handleDragEnd = () => { dragIndex.current = null }

  // A new search looks in every category; picking one afterwards narrows it.
  const handleSearch = (value: string) => {
    if (!words.length && value.trim()) setActiveFilter('all')
    setQuery(value)
  }

  const handleAddNote = () => {
    setQuery('')   // a new, empty note would not match the search
    addNote(typeof activeFilter === 'number' ? activeFilter : null)
  }

  const handleDeleteCategory = async (id: number) => {
    const cat = categories.find(c => c.id === id)
    const ok = await confirmDialog({
      title: t('confirm.deleteCategory', { name: cat?.name ?? '' }),
      body: notes.some(n => n.category_id === id) ? t('confirm.deleteCategoryBody') : undefined,
      danger: true,
    })
    if (!ok) return
    if (!(await deleteCategory(id))) return
    // The DB sets category_id to null (on delete set null); mirror that locally.
    notes.forEach(n => { if (n.category_id === id) updateNote(n.id, { category_id: null }) })
    if (activeFilter === id) setActiveFilter('all')
  }

  // Empty notes (nothing typed yet) go without asking.
  const handleDeleteNote = async (note: Note) => {
    if (note.title?.trim() || note.content.trim()) {
      const ok = await confirmDialog({ title: t('confirm.deleteNote'), body: note.title || undefined, danger: true })
      if (!ok) return
    }
    deleteNote(note.id)
  }

  const visibleNotes = notes.filter(n => {
    if (!noteMatches(n, words)) return false
    if (activeFilter === 'all') return true
    if (activeFilter === 'none') return n.category_id == null
    return n.category_id === activeFilter
  })

  return (
    <>
      {isMobile && (
        <ScreenHeader title={t('notes.title')} sub={t('notes.count', { count: notes.length })}>
          <MenuButton />
          <button type="button" className="icon-btn icon-btn-main" onClick={handleAddNote} disabled={loading} aria-label={t('notes.newNote')}><Plus size={24} /></button>
        </ScreenHeader>
      )}
    <div className="card bare">
      <div className="card-head">
        <h2 className="card-title">{t('notes.title')}</h2>
        <span className="card-subtitle">{t('notes.count', { count: notes.length })}</span>
        <div className="card-tools">
          <button type="button" className="tool" onClick={handleAddNote} disabled={loading} title={t('notes.newNote')} aria-label={t('notes.newNote')}><Plus size={18} /></button>
        </div>
      </div>

      {(notes.length > 0 || query) && (
        <div className={`field-box ${styles.search}`}>
          <Search size={18} aria-hidden />
          <input
            ref={searchRef}
            value={query}
            onChange={e => handleSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setQuery('') }}
            placeholder={t('notes.search')}
            aria-label={t('notes.search')}
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className={styles.searchClear} onClick={() => { setQuery(''); searchRef.current?.focus() }} aria-label={t('common.clear')}>
              <X size={18} />
            </button>
          )}
        </div>
      )}

      <CategoryBar
        categories={categories}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        onAddCategory={addCategory}
        onRenameCategory={(id, name) => updateCategory(id, { name })}
        onRecolorCategory={(id, color) => updateCategory(id, { color })}
        onDeleteCategory={handleDeleteCategory}
      />

      <div className={styles.notesList}>
        {visibleNotes.map((note) => (
          <NoteItem
            key={note.id}
            note={note}
            searchWords={words}
            index={notes.findIndex(n => n.id === note.id)}
            categories={categories}
            onUpdate={updateNote}
            onCreateCategory={addCategory}
            onDelete={handleDeleteNote}
            onDragStart={handleDragStart}
            onDragEnter={handleDragEnter}
            onDragEnd={handleDragEnd}
          />
        ))}

        {loading && notes.length === 0 && <div className={styles.status}><EmptyState>{t('common.loading')}</EmptyState></div>}
        {error && !loading && (
          <div className={styles.status}><EmptyState tone="error" action={{ label: t('ui.retry'), onClick: refetch }}>{error}</EmptyState></div>
        )}
        {visibleNotes.length === 0 && !loading && !error && (
          <div className={styles.status}>
            {words.length > 0
              ? <EmptyState>{t('notes.noResults')}</EmptyState>
              : <EmptyState action={{ label: t('notes.createFirst'), onClick: handleAddNote }}>{t('notes.empty')}</EmptyState>}
          </div>
        )}
      </div>
    </div>
    </>
  )
}
