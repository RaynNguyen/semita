import { useState } from 'react'
import { CalendarDays, House, Lock, PencilLine } from 'lucide-react'
import { Dashboard } from './Dashboard'
import { Planner } from './Planner'
import { Practice } from './Practice'
import { Onboarding } from './Onboarding'

type Screen = 'today' | 'plan' | 'practice' | 'setup'
const nav = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'practice', label: 'Practice', icon: PencilLine },
] as const

export default function App() {
  const [screen, setScreen] = useState<Screen>(() => (location.hash.slice(1) as Screen) || 'today')
  const go = (s: Screen) => { setScreen(s); history.replaceState(null, '', '#' + s) }

  if (screen === 'setup') return <Onboarding done={() => go('today')} />
  return (
    <div className="flex h-screen min-w-[1180px]">
      <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-6">
        <p className="px-2 font-display text-2xl text-accent">Semita</p>
        <nav className="mt-8 space-y-1">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm ${screen === id ? 'bg-accent-wash font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}>
              <Icon size={17} strokeWidth={1.75} /> {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2 text-xs text-muted">
          <button onClick={() => go('setup')} className="hover:text-ink hover:underline">Redo setup</button>
          <p className="flex gap-2"><Lock size={14} className="mt-px shrink-0" /> Your school data stays on this device.</p>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        {screen === 'today' && <Dashboard go={go} />}
        {screen === 'plan' && <Planner />}
        {screen === 'practice' && <Practice done={() => go('today')} />}
      </main>
    </div>
  )
}
