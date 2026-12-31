import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Plus, X } from 'lucide-react'
import type { Subtask, Todo, TodoList } from '../../lib/supabase'
import { Modal } from '../ui/Modal'
import DatePicker from './DatePicker'
import { WEEKDAY_KEYS } from './recurrence'
import { dayStr } from './dates'
import type { NewTodo } from './useTodos'
import { listColor } from './useTodoLists'
import styles from './Todos.module.css'

interface Props {
  todo: Todo | null   // null = new task
  lists: TodoList[]
  defaultListId: number | null
  existingTags: string[]
  onSave: (values: NewTodo) => Promise<boolean>
  onDelete?: () => void
  onClose: () => void
}

export function TodoForm({ todo, lists, defaultListId, existingTags, onSave, onDelete, onClose }: Props) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(todo?.title ?? '')
  const [content, setContent] = useState(todo?.content ?? '')
  const [priority, setPriority] = useState<Todo['priority']>(todo?.priority ?? 'medium')
  const [dueDate, setDueDate] = useState(todo?.due_date ?? '')
  const [dueTime, setDueTime] = useState(todo?.due_time?.slice(0, 5) ?? '')
  const [listId, setListId] = useState<number | null>(todo ? todo.list_id ?? null : defaultListId)
  const [subtasks, setSubtasks] = useState<Subtask[]>(todo?.subtasks ?? [])
  const [subInput, setSubInput] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [tags, setTags] = useState<string[]>(todo?.tags ?? [])
  const [repeat, setRepeat] = useState<Todo['recurrence_type']>(todo?.recurrence_type ?? 'none')
  const [weekdays, setWeekdays] = useState<number[]>(todo?.recurrence_weekdays ?? [])
  const [busy, setBusy] = useState(false)
  // Open from the start when the task already uses something in there.
  const [more, setMore] = useState(!!todo && !!(todo.content || todo.due_time || todo.subtasks?.length || todo.tags?.length || todo.recurrence_type !== 'none'))
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => { titleRef.current?.focus() }, [])

  function withTag(list: string[]) {
    const tag = tagInput.trim().toLowerCase()
    return tag && !list.includes(tag) ? [...list, tag] : list
  }
  function withSubtask(list: Subtask[]) {
    const text = subInput.trim()
    return text ? [...list, { id: `${Date.now()}-${list.length}`, title: text, done: false }] : list
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    // Text still sitting in the tag and subtask inputs counts too.
    const allTags = withTag(tags)
    const ok = await onSave({
      title: title.trim(),
      content: content.trim() || null,
      priority,
      due_date: dueDate || (repeat !== 'none' || dueTime ? dayStr() : null),
      due_time: dueTime || null,
      list_id: listId,
      subtasks: withSubtask(subtasks).filter(s => s.title.trim()),
      tags: allTags.length ? allTags : null,
      recurrence_type: repeat,
      recurrence_weekdays: repeat === 'weekly' && weekdays.length ? weekdays : null,
    })
    if (ok) onClose()
    else setBusy(false)
  }

  const onEnter = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); fn() }
  }
  const addSub = () => { setSubtasks(withSubtask); setSubInput('') }
  const addTag = () => { setTags(withTag); setTagInput('') }
  const notificationsOff = !('Notification' in window) || Notification.permission !== 'granted'

  const choice = (key: string | number, label: React.ReactNode, on: boolean, onClick: () => void, extra = '') => (
    <button key={key} type="button" className={`${styles.choice} ${extra}`} aria-pressed={on} onClick={onClick}>{label}</button>
  )
  const today = dayStr()
  const tomorrow = dayStr(1)
  const otherDate = dueDate === today || dueDate === tomorrow ? '' : dueDate

  return (
    <Modal
      title={t(todo ? 'todos.editTask' : 'todos.newTask')}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <div className={styles.formActions}>
          {onDelete && <button type="button" className={styles.dangerBtn} onClick={onDelete}>{t('todos.deleteTask')}</button>}
          <button type="submit" className={styles.submitBtn} disabled={busy || !title.trim()}>{t(todo ? 'common.save' : 'todos.addTask')}</button>
        </div>
      }
    >
      <label className={styles.formGroup}>
        <span className={styles.label}>{t('todos.whatToDo')}</span>
        <input ref={titleRef} className={`${styles.input} ${styles.mainInput}`} value={title} onChange={e => setTitle(e.target.value)} dir="auto" required />
      </label>

      <div className={styles.formGroup} role="group" aria-label={t('todos.when')}>
        <span className={styles.label}>{t('todos.when')}</span>
        <div className={styles.choices}>
          {choice('today', t('todos.today'), dueDate === today, () => setDueDate(dueDate === today ? '' : today))}
          {choice('tomorrow', t('todos.tomorrow'), dueDate === tomorrow, () => setDueDate(dueDate === tomorrow ? '' : tomorrow))}
          <DatePicker value={otherDate} onChange={setDueDate} placeholder={t('todos.otherDate')} />
        </div>
      </div>

      {lists.length > 0 && (
        <div className={styles.formGroup} role="group" aria-label={t('todos.list')}>
          <span className={styles.label}>{t('todos.list')}</span>
          <div className={styles.choices}>
            {lists.map(l => choice(l.id, <><i className="swatch-dot" style={{ background: listColor(l.color) }} />{l.name}</>, listId === l.id, () => setListId(listId === l.id ? null : l.id)))}
          </div>
        </div>
      )}

      <div className={styles.formGroup} role="group" aria-label={t('todos.priority')}>
        <span className={styles.label}>{t('todos.priority')}</span>
        <div className={styles.choices}>
          {(['low', 'medium', 'high'] as const).map(p => choice(p, t(p === 'medium' ? 'todos.normal' : 'todos.' + p), priority === p, () => setPriority(p)))}
        </div>
      </div>

      <button type="button" className={styles.moreBtn} aria-expanded={more} onClick={() => setMore(x => !x)}>
        {t('todos.moreOptions')} <ChevronDown size={20} aria-hidden />
      </button>

      {more && (
        <>
          <label className={styles.formGroup}>
            <span className={styles.label}>{t('todos.details')}</span>
            <textarea className={styles.textarea} value={content} onChange={e => setContent(e.target.value)} rows={3} dir="auto" />
          </label>

          <div className={styles.formGroup} role="group" aria-label={t('todos.subtasks')}>
            <span className={styles.label}>{t('todos.subtasks')}</span>
            {subtasks.map(s => (
              <div key={s.id} className={styles.subEdit}>
                <input type="checkbox" checked={s.done} aria-label={s.title} onChange={() => setSubtasks(prev => prev.map(x => x.id === s.id ? { ...x, done: !x.done } : x))} />
                <input className={styles.input} value={s.title} aria-label={t('todos.subtasks')} dir="auto" onKeyDown={onEnter(() => {})} onChange={e => setSubtasks(prev => prev.map(x => x.id === s.id ? { ...x, title: e.target.value } : x))} />
                <button type="button" className={styles.addTagBtn} aria-label={`${t('common.remove')}: ${s.title}`} onClick={() => setSubtasks(prev => prev.filter(x => x.id !== s.id))}><X size={18} /></button>
              </div>
            ))}
            <div className={styles.tagInputRow}>
              <input className={styles.input} placeholder={t('todos.addSubtask')} aria-label={t('todos.addSubtask')} value={subInput} dir="auto" onChange={e => setSubInput(e.target.value)} onKeyDown={onEnter(addSub)} />
              <button type="button" className={styles.addTagBtn} onClick={addSub} aria-label={t('todos.addSubtask')}><Plus size={18} /></button>
            </div>
          </div>

          <label className={styles.formGroup}>
            <span className={styles.label}>{t('todos.reminderTime')}</span>
            <input type="time" step={300} className={styles.input} value={dueTime} onChange={e => setDueTime(e.target.value)} />
          </label>
          {dueTime && notificationsOff && <div className={styles.hint}>{t('todos.reminderHint')}</div>}

          <label className={styles.formGroup}>
            <span className={styles.label}>{t('todos.repeat')}</span>
            <select className={styles.input} value={repeat} onChange={e => setRepeat(e.target.value as Todo['recurrence_type'])}>
              <option value="none">{t('todos.repeatNone')}</option>
              <option value="daily">{t('todos.repeatDaily')}</option>
              <option value="weekly">{t('todos.repeatWeekly')}</option>
              <option value="monthly">{t('todos.repeatMonthly')}</option>
              <option value="yearly">{t('todos.repeatYearly')}</option>
            </select>
          </label>
          {repeat === 'weekly' && (
            <div className={styles.choices}>
              {WEEKDAY_KEYS.map((key, i) => choice(key, t('todos.weekday.' + key), weekdays.includes(i),
                () => setWeekdays(prev => prev.includes(i) ? prev.filter(d => d !== i) : [...prev, i].sort()), styles.day))}
            </div>
          )}

          <div className={styles.formGroup} role="group" aria-label={t('todos.tags')}>
            <span className={styles.label}>{t('todos.tags')}</span>
            <div className={styles.tagInputRow}>
              <input className={styles.input} placeholder={t('todos.tagPlaceholder')} aria-label={t('todos.tagPlaceholder')} value={tagInput} dir="auto" onChange={e => setTagInput(e.target.value)} onKeyDown={onEnter(addTag)} list="existing-tags" />
              <datalist id="existing-tags">{existingTags.map(tag => <option key={tag} value={tag} />)}</datalist>
              <button type="button" className={styles.addTagBtn} onClick={addTag} aria-label={t('common.add')}><Plus size={18} /></button>
            </div>
            {tags.length > 0 && (
              <div className={styles.tagsList}>
                {tags.map(tag => (
                  <span key={tag} className={styles.tag}>
                    {tag}
                    <button type="button" aria-label={`${t('common.remove')}: ${tag}`} onClick={() => setTags(prev => prev.filter(x => x !== tag))}><X size={16} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}
