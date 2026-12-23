import { useSyncExternalStore } from 'react'

export type Theme = 'device' | 'light' | 'dark'
const KEY = 'semita.theme'
const device = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function saved(): Theme {
  try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'device' } catch { return 'device' }
}
let theme = saved()
/** The browser's own bar: index.html has one theme-color per device scheme, and a chosen theme overrides both. */
const bar = () => document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => { m.content = (theme === 'device' ? m.media.includes('dark') : theme === 'dark') ? '#272729' : '#ffffff' })
/** index.css reads the attribute; without it the colors follow the device. */
const show = () => { if (theme === 'device') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme; bar(); listeners.forEach((f) => f()) }
show()
device.addEventListener('change', show)
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { theme = saved(); show() } }) // changed in another tab

export function setTheme(next: Theme) {
  theme = next
  // Without storage the choice lasts until the page closes.
  try { if (next === 'device') localStorage.removeItem(KEY); else localStorage.setItem(KEY, next) } catch { /* nothing to do */ }
  show()
}
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useTheme = () => useSyncExternalStore(listen, () => theme)
export const useDark = () => useSyncExternalStore(listen, () => (theme === 'device' ? device.matches : theme === 'dark'))
