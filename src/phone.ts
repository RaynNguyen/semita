import { useSyncExternalStore } from 'react'

// The same query as the `phone:` variant in index.css.
const query = () => matchMedia('(width < 1000px)')
const watch = (change: () => void) => { const q = query(); q.addEventListener('change', change); return () => q.removeEventListener('change', change) }
export const usePhone = () => useSyncExternalStore(watch, () => query().matches)
