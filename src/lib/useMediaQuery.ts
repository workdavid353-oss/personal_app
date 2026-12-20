import { useSyncExternalStore } from 'react'

/** Live boolean for a CSS media query, e.g. useMediaQuery('(max-width: 768px)'). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    onChange => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Phone / small tablet layout (matches the CSS breakpoint used across the app). */
export const MOBILE_QUERY = '(max-width: 768px)'
/** Real mouse: HTML5 drag-and-drop and hover-only controls work. */
export const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'
