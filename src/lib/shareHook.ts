import { createContext, createElement, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Runs a data hook once and lets several components read the same copy.
 * Nothing loads until the first component asks for it, so a widget that is turned off costs nothing.
 * The hook gets `active`: false until someone uses it.
 */
export function shareHook<T>(useData: (active: boolean) => T) {
  const Context = createContext<{ value: T; activate: () => void } | null>(null)

  function Provider({ children }: { children: ReactNode }) {
    const [active, setActive] = useState(false)
    const [activate] = useState(() => () => setActive(true))
    const value = useData(active)
    return createElement(Context.Provider, { value: { value, activate } }, children)
  }

  function useShared(): T {
    const context = useContext(Context)
    if (!context) throw new Error('Provider missing')
    const { value, activate } = context
    useEffect(activate, [activate])
    return value
  }

  return [Provider, useShared] as const
}
