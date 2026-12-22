import { useSyncExternalStore } from 'react'

// The same query as the `phone:` variant in index.css.
const query = () => matchMedia('(width < 1000px)')
const watch = (change: () => void) => { const q = query(); q.addEventListener('change', change); return () => q.removeEventListener('change', change) }
export const usePhone = () => useSyncExternalStore(watch, () => query().matches)

/** Brings a new result up to the top of the screen, without the glide when motion is off. */
export const bringUp = (el?: Element | null) => el?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
