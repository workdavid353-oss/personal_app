// src/components/Notes/NoteItem.tsx
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { Ban, Check, Circle, CircleCheck, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Note, NoteCategory } from '../../lib/supabase'
import { CATEGORY_COLORS, DEFAULT_NOTE_COLOR } from './colors'
import { Modal } from '../ui/Modal'
import { toast } from '../ui/toast'
import { RowMenu } from '../Sidebar/RowMenu'
import { Highlight, previewText } from './search'
import styles from './Notes.module.css'

const COLOR_DROPDOWN_WIDTH = 240

type CreateCategory = (name: string, color: string) => Promise<NoteCategory | null>

interface Props {
  note: Note
  searchWords: string[]
  index: number
  categories: NoteCategory[]
  onUpdate: (id: number, changes: Partial<Pick<Note, 'content' | 'title' | 'category_id' | 'completed'>>) => void
  onCreateCategory: CreateCategory
  onDelete: (note: Note) => void
  onDragStart: (index: number) => void
  onDragEnter: (index: number) => void
  onDragEnd: () => void
}

// ─── CategoryPicker ────────────────────────────────────────────
// Reused both in the header's floating dropdown and inline in the edit modal.
interface CategoryPickerProps {
  categories: NoteCategory[]
  selectedId: number | null
  onSelect: (id: number | null) => void
  onCreate: CreateCategory
  onAfterSelect?: () => void
}

function CategoryPicker({ categories, selectedId, onSelect, onCreate, onAfterSelect }: CategoryPickerProps) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(CATEGORY_COLORS[0])

  async function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed) return
    const created = await onCreate(trimmed, color)
    if (created) {
      onSelect(created.id)
      setName('')
      setAdding(false)
      onAfterSelect?.()
    }
  }

  return (
    <div className={styles.categoryPicker}>
      <div className={styles.pickerChoices}>
        <button type="button" className={styles.pickerChoice} aria-pressed={selectedId === null} onClick={() => { onSelect(null); onAfterSelect?.() }}>
          <Ban size={14} aria-hidden />{t('notes.noCategory')}
        </button>
        {categories.map(c => (
          <button key={c.id} type="button" className={styles.pickerChoice} aria-pressed={selectedId === c.id} onClick={() => { onSelect(c.id); onAfterSelect?.() }}>
            <i className="swatch-dot" style={{ background: c.color }} />{c.name}
          </button>
        ))}
        <button type="button" className={styles.pickerChoice} aria-expanded={adding} onClick={() => setAdding(v => !v)}>
          <Plus size={14} aria-hidden />{t('sidebar.addCategory')}
        </button>
      </div>
      {adding && (
        <div className={styles.categoryPickerAdd}>
          <div className={styles.categorySwatches}>
            {CATEGORY_COLORS.map(c => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={color === c}
                className={styles.colorOption}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
          <input
            className={styles.categoryPickerInput}
            placeholder={t('notes.newCategoryPlaceholder')}
            aria-label={t('notes.newCategoryPlaceholder')}
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCreate() }}
            autoFocus
            dir="auto"
          />
          <button type="button" className={styles.categoryAddBtn} onClick={handleCreate} disabled={!name.trim()} aria-label={t('common.save')}>
            <Check size={18} />
          </button>
        </div>
      )}
    </div>
  )
}

// ─── EditNoteModal ─────────────────────────────────────────────
interface EditNoteModalProps {
  note: Note
  categories: NoteCategory[]
  onSave: (id: number, changes: Partial<Pick<Note, 'title' | 'content' | 'category_id'>>) => void
  onCreateCategory: CreateCategory
  onClose: () => void
}

function EditNoteModal({ note, categories, onSave, onCreateCategory, onClose }: EditNoteModalProps) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(note.title ?? '')
  const [content, setContent] = useState(note.content)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (!note.completed) titleRef.current?.focus() }, [note.completed])

  function handleSave() {
    onSave(note.id, { title: title.trim() || null, content })
    onClose()
  }

  return (
    <Modal title={t('notes.editNote')} onClose={onClose} footer={
      <div className={styles.modalActions}>
        <button type="button" className={styles.modalCancelBtn} onClick={onClose}>{t('common.cancel')}</button>
        {!note.completed && <button type="button" className={styles.modalSaveBtn} onClick={handleSave}>{t('common.save')}</button>}
      </div>
    }>

        <div className={styles.modalBody}>
          <input
            ref={titleRef}
            className={styles.modalInput}
            placeholder={t('notes.titlePlaceholder')}
            aria-label={t('notes.titlePlaceholder')}
            value={title}
            onChange={e => setTitle(e.target.value)}
            readOnly={note.completed}
            dir="auto"
          />
          <textarea
            className={styles.modalTextarea}
            placeholder={t('notes.contentPlaceholder')}
            aria-label={t('notes.contentPlaceholder')}
            value={content}
            onChange={e => setContent(e.target.value)}
            readOnly={note.completed}
            rows={8}
            dir="auto"
          />
          {!note.completed && (
            <div className={styles.modalField}>
              <span className={styles.modalFieldLabel}>{t('notes.category')}</span>
              <CategoryPicker
                categories={categories}
                selectedId={note.category_id}
                onSelect={id => onSave(note.id, { category_id: id })}
                onCreate={onCreateCategory}
              />
            </div>
          )}
        </div>

    </Modal>
  )
}

export default function NoteItem({
  note, searchWords, index, categories, onUpdate, onCreateCategory, onDelete, onDragStart, onDragEnter, onDragEnd,
}: Props) {
  const { t } = useTranslation()
  const [showColors, setShowColors] = useState(false)
  const category = categories.find(c => c.id === note.category_id) ?? null
  const noteColor = category?.color ?? DEFAULT_NOTE_COLOR
  const [editing, setEditing] = useState(false)
  const [colorCoords, setColorCoords] = useState({ top: 0, left: 0 })
  const colorDotRef = useRef<HTMLButtonElement>(null)
  const colorPanelRef = useRef<HTMLDivElement>(null)

  function repositionColorDropdown() {
    const rect = colorDotRef.current?.getBoundingClientRect()
    if (!rect) return
    const panelWidth = colorPanelRef.current?.getBoundingClientRect().width ?? COLOR_DROPDOWN_WIDTH
    const left = Math.min(Math.max(rect.left, 8), window.innerWidth - panelWidth - 8)
    setColorCoords({ top: rect.bottom + 6, left })
  }

  useLayoutEffect(() => {
    if (!showColors) return
    repositionColorDropdown()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showColors])

  useEffect(() => {
    if (!showColors) return
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node
      if (colorDotRef.current?.contains(target) || colorPanelRef.current?.contains(target)) return
      setShowColors(false)
    }
    function handleReposition() { repositionColorDropdown() }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('scroll', handleReposition, true)
    window.addEventListener('resize', handleReposition)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('scroll', handleReposition, true)
      window.removeEventListener('resize', handleReposition)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showColors])

  async function copyTitle() {
    try {
      await navigator.clipboard.writeText(note.title!)
      toast(t('notes.titleCopied'))
    } catch { toast(t('sidebar.copyFailed'), 'error') }
  }

  return (
    <article
      className={styles.noteItem}
      data-done={note.completed || undefined}
      draggable={!note.completed}
      onDragStart={() => !note.completed && onDragStart(index)}
      onDragEnter={() => !note.completed && onDragEnter(index)}
      onDragEnd={onDragEnd}
      onDragOver={e => e.preventDefault()}
    >
      <div className={styles.noteHead}>
        <button
          ref={colorDotRef}
          type="button"
          className={styles.colorDot}
          onClick={() => setShowColors(v => !v)}
          disabled={note.completed}
          title={category ? category.name : t('notes.noCategory')}
          aria-label={`${t('notes.category')}: ${category ? category.name : t('notes.noCategory')}`}
          aria-expanded={showColors}
        >
          <i className="swatch-dot" style={{ background: noteColor }} />
        </button>
        {showColors && createPortal(
          <div ref={colorPanelRef} className={styles.colorDropdown} style={{ position: 'fixed', top: colorCoords.top, left: colorCoords.left, width: COLOR_DROPDOWN_WIDTH }}>
            <CategoryPicker
              categories={categories}
              selectedId={note.category_id}
              onSelect={id => onUpdate(note.id, { category_id: id })}
              onCreate={onCreateCategory}
              onAfterSelect={() => setShowColors(false)}
            />
          </div>,
          document.body
        )}

        <button type="button" className={styles.noteTitle} data-empty={!note.title || undefined} onClick={() => setEditing(true)} dir="auto">
          {note.title ? <Highlight text={note.title} words={searchWords} /> : t('notes.untitled')}
        </button>
        <span className={styles.noteCategory}>{category?.name ?? t('notes.noCategory')}</span>
        <RowMenu
          label={t('notes.optionsFor', { name: note.title || t('notes.untitled') })}
          items={[
            { label: t(note.completed ? 'notes.markIncomplete' : 'notes.markComplete'), icon: note.completed ? <Circle size={16} /> : <CircleCheck size={16} />, onSelect: () => onUpdate(note.id, { completed: !note.completed }) },
            { label: t('notes.editNote'), icon: <Pencil size={16} />, onSelect: () => setEditing(true) },
            !!note.title && { label: t('notes.copyTitle'), icon: <Copy size={16} />, onSelect: () => { void copyTitle() } },
            { label: t('notes.delete'), icon: <Trash2 size={16} />, danger: true, onSelect: () => onDelete(note) },
          ]}
        />
      </div>

      <div className={styles.notePreview} onClick={() => setEditing(true)} dir="auto">
        {note.content ? <Highlight text={previewText(note.content, searchWords)} words={searchWords} /> : t('notes.noContent')}
      </div>

      {editing && (
        <EditNoteModal
          note={note}
          categories={categories}
          onSave={onUpdate}
          onCreateCategory={onCreateCategory}
          onClose={() => setEditing(false)}
        />
      )}
    </article>
  )
}
