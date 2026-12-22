import { useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarDays, House, Link2, Lock, Mail, NotebookText, PencilLine, SlidersHorizontal } from 'lucide-react'
import { Dashboard } from './Dashboard'
import { Planner } from './Planner'
import { Practice } from './Practice'
import { Onboarding } from './Onboarding'
import { Inbox } from './Inbox'
import { Notes } from './Notes'
import { Settings } from './Settings'
import { Connections } from './Connections'
import { Classes } from './Classes'
import { Logo } from './Logo'
import { start } from './links'
import { ME } from './data'
import { update, useStorageError } from './state'

const screens = ['today', 'plan', 'classes', 'practice', 'inbox', 'notes', 'connections', 'settings', 'setup'] as const
export type Screen = (typeof screens)[number]
const screenOf = (path: string) => screens.find((s) => s === path.split('/')[0]) ?? 'today'
const current = () => screenOf(location.hash.slice(1))
const nav = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'classes', label: 'Classes', icon: BookOpen },
  { id: 'practice', label: 'Practice', icon: PencilLine },
  { id: 'inbox', label: 'Inbox', icon: Mail },
  { id: 'notes', label: 'Notes', icon: NotebookText },
  { id: 'connections', label: 'Courses & accounts', icon: Link2 },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
] as const

// A real day moves on while the page is open. Only screens with nothing half-typed reload.
const stale = (s: Screen) => ME && (s === 'today' || s === 'plan') && Date.now() - loaded > 15 * 60000
const loaded = Date.now()

export default function App() {
  const [path, setPath] = useState(() => location.hash.slice(1)) // like "classes/Chemistry/6.4"
  const screen = screenOf(path)
  const storageError = useStorageError()
  const main = useRef<HTMLElement>(null)
  // A new page removes the link that was used, so the keyboard goes on from the page and not from the top.
  const shown = useRef(path)
  useEffect(() => {
    if (shown.current !== path && document.activeElement === document.body) main.current?.focus({ preventScroll: true })
    shown.current = path
  }, [path])
  const go = (s: Screen) => { setPath(s); location.hash = s; if (stale(s)) location.reload() }
  useEffect(() => {
    const follow = () => setPath(location.hash.slice(1))
    const wake = () => { if (document.visibilityState === 'visible' && stale(current())) location.reload() }
    void start()
    addEventListener('hashchange', follow)
    document.addEventListener('visibilitychange', wake)
    return () => { removeEventListener('hashchange', follow); document.removeEventListener('visibilitychange', wake) }
  }, [])

  if (screen === 'setup') return <Onboarding done={() => { update({ ready: true }); go('today') }} />
  return (
    <div className="flex h-screen min-w-[1180px]">
      <p className="fixed inset-x-0 bottom-0 z-50 bg-ink px-4 py-3 text-sm text-bg min-[800px]:hidden">Semita is made for a computer screen.</p>
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-6">
        <p className="px-2"><Logo size={24} /></p>
        {!ME && <p className="mt-3 px-2 text-xs text-muted">Made-up student: Linh</p>}
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm last:mt-auto ${screen === id ? 'bg-accent-wash font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}>
              <Icon size={17} strokeWidth={1.75} /> {label}
            </button>
          ))}
        </nav>
        <p className="mt-3 flex gap-2.5 border-t border-line px-2.5 pt-4 text-xs text-muted"><Lock size={17} strokeWidth={1.75} className="shrink-0" /> Your school data stays on this device.</p>
      </aside>
      <main key={path} ref={main} tabIndex={-1} className="flex-1 overflow-auto outline-none">
        {storageError && <p role="alert" className="bg-miss-wash px-8 py-2 text-sm text-miss">{storageError} Changes are not being saved.</p>}
        {screen === 'today' && <Dashboard go={go} />}
        {screen === 'plan' && <Planner />}
        {screen === 'inbox' && <Inbox />}
        {screen === 'notes' && <Notes />}
        {screen === 'classes' && <Classes path={path.split('/').slice(1)} />}
        {screen === 'connections' && <Connections />}
        {screen === 'settings' && <Settings />}
        {screen === 'practice' && <Practice done={() => go('today')} />}
      </main>
    </div>
  )
}
