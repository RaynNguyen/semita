import { useEffect, useState } from 'react'
import { CalendarDays, CirclePlay, House, Link2, Lock, Mail, NotebookText, PencilLine } from 'lucide-react'
import { Dashboard } from './Dashboard'
import { Planner } from './Planner'
import { Practice } from './Practice'
import { Onboarding } from './Onboarding'
import { Inbox } from './Inbox'
import { Notes } from './Notes'
import { Settings } from './Settings'
import { Connections } from './Connections'
import { Videos } from './Videos'
import { Logo } from './Logo'
import { start } from './links'
import { ME } from './data'
import { update, useStorageError } from './state'

const screens = ['today', 'plan', 'practice', 'inbox', 'notes', 'videos', 'connections', 'settings', 'setup'] as const
export type Screen = (typeof screens)[number]
const current = () => screens.find((s) => s === location.hash.slice(1) && (ME || s !== 'connections')) ?? 'today'
const nav = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'practice', label: 'Practice', icon: PencilLine },
  { id: 'inbox', label: 'Inbox', icon: Mail },
  { id: 'notes', label: 'Notes', icon: NotebookText },
  { id: 'videos', label: 'Videos', icon: CirclePlay },
  ...(ME ? [{ id: 'connections', label: 'Connections', icon: Link2 } as const] : []),
] as const

// A real day moves on while the page is open. Only screens with nothing half-typed reload.
const stale = (s: Screen) => ME && (s === 'today' || s === 'plan') && Date.now() - loaded > 15 * 60000
const loaded = Date.now()

export default function App() {
  const [screen, setScreen] = useState<Screen>(current)
  const storageError = useStorageError()
  const go = (s: Screen) => { setScreen(s); location.hash = s; if (stale(s)) location.reload() }
  useEffect(() => {
    const follow = () => setScreen(current())
    const wake = () => { if (document.visibilityState === 'visible' && stale(current())) location.reload() }
    void start()
    addEventListener('hashchange', follow)
    document.addEventListener('visibilitychange', wake)
    return () => { removeEventListener('hashchange', follow); document.removeEventListener('visibilitychange', wake) }
  }, [])

  if (screen === 'setup') return <Onboarding done={() => { update({ ready: true }); go('today') }} />
  return (
    <div className="flex h-screen min-w-[1180px]">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-6">
        <p className="px-2"><Logo size={24} /></p>
        <nav className="mt-8 space-y-1">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm ${screen === id ? 'bg-accent-wash font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}>
              <Icon size={17} strokeWidth={1.75} /> {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2 text-xs text-muted">
          <button onClick={() => go('settings')} aria-current={screen === 'settings' ? 'page' : undefined} className="hover:text-ink hover:underline">Settings</button>
          <p className="flex gap-2"><Lock size={14} className="mt-px shrink-0" /> Your school data stays on this device.</p>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        {storageError && <p role="alert" className="bg-miss-wash px-8 py-2 text-sm text-miss">{storageError} Changes are not being saved.</p>}
        {screen === 'today' && <Dashboard go={go} />}
        {screen === 'plan' && <Planner />}
        {screen === 'inbox' && <Inbox />}
        {screen === 'notes' && <Notes />}
        {screen === 'videos' && <Videos />}
        {screen === 'connections' && <Connections />}
        {screen === 'settings' && <Settings />}
        {screen === 'practice' && <Practice done={() => go('today')} />}
      </main>
    </div>
  )
}
