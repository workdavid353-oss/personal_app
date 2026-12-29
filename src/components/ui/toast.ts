// Tiny global toast store: call toast()/toastError() from anywhere (components, hooks, contexts).
// <Toaster /> (rendered once in App) shows the messages.
import { friendlyError } from '../../lib/errors'

export type ToastKind = 'info' | 'error'
export interface ToastAction { label: string; onClick: () => void }
export interface ToastItem { id: number; message: string; kind: ToastKind; action?: ToastAction }

type Listener = (items: ToastItem[]) => void

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<Listener>()

function emit() { listeners.forEach(l => l(items)) }

export function subscribeToasts(l: Listener) {
  listeners.add(l)
  l(items)
  return () => { listeners.delete(l) }
}

export function dismissToast(id: number) {
  items = items.filter(i => i.id !== id)
  emit()
}

export function toast(message: string, kind: ToastKind = 'info', action?: ToastAction) {
  // Same message already on screen: don't stack duplicates (but a new action replaces the old one).
  if (!action && items.some(i => i.message === message)) return
  const id = nextId++
  items = [...items.filter(i => i.message !== message), { id, message, kind, action }].slice(-3)
  emit()
  setTimeout(() => dismissToast(id), action ? 6000 : kind === 'error' ? 4500 : 2200)
}

/** Show a friendly, translated error toast for any error object. */
export function toastError(err: unknown, fallbackKey?: string) {
  toast(friendlyError(err, fallbackKey), 'error')
}
