import { createContext, useContext } from 'react'

/** Opens the links and settings menu on phones. */
export const MenuContext = createContext<() => void>(() => {})
export const useOpenMenu = () => useContext(MenuContext)
