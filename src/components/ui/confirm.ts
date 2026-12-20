// Promise-based confirm dialog: `if (!(await confirmDialog({...}))) return`
// <ConfirmHost /> (rendered once in App) shows it.

export interface ConfirmOptions {
  title: string
  body?: string
  confirmLabel?: string
  danger?: boolean
}

interface Pending extends ConfirmOptions { resolve: (ok: boolean) => void }

type Listener = (p: Pending | null) => void
let current: Pending | null = null
const listeners = new Set<Listener>()

export function subscribeConfirm(l: Listener) {
  listeners.add(l)
  l(current)
  return () => { listeners.delete(l) }
}

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  current?.resolve(false)
  return new Promise(resolve => {
    current = {
      ...opts,
      resolve: ok => {
        current = null
        listeners.forEach(l => l(null))
        resolve(ok)
      },
    }
    listeners.forEach(l => l(current))
  })
}
