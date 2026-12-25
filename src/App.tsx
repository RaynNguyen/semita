import { useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarDays, ClipboardList, Ellipsis, ListChecks, House, Link2, Lock, Mail, Moon, NotebookText, PencilLine, SlidersHorizontal, Sun } from 'lucide-react'
import { Dashboard } from './Dashboard'
import { Planner } from './Planner'
import { Practice } from './Practice'
import { Onboarding } from './Onboarding'
import { Inbox } from './Inbox'
import { Notes } from './Notes'
import { Settings } from './Settings'
import { Connections } from './Connections'
import { Classes } from './Classes'
import { DailyPlans } from './DailyPlans'
import { Notice } from './Notice'
import { Logo } from './Logo'
import { Homework } from './Homework'
import { Account } from './Account'
import { Privacy } from './Privacy'
import { startSchool } from './school'
import { asking, startCloud, useSaveState } from './cloud'
import { signIn } from './auth'
import { ACCOUNT, REAL, SIGN_IN } from './mode'
import { start } from './links'
import { getState, update, useStorageError } from './state'
import { usePhone } from './phone'
import { setTheme, useDark } from './theme'
import { float } from './ui'

const screens = ['today', 'plan', 'homework', 'classes', 'plans', 'practice', 'inbox', 'notes', 'connections', 'settings', 'setup', 'privacy'] as const
export type Screen = (typeof screens)[number]
// The page was once under Classes, and saved links still say so.
const screenOf = (path: string) => (/^classes\/plans(\/|$)/.test(path) ? 'plans' : screens.find((s) => s === path.split('/')[0]) ?? 'today')
const current = () => screenOf(location.hash.slice(1))
const all = [
  { id: 'today', label: 'Today', icon: House },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'homework', label: 'Homework', icon: ListChecks },
  { id: 'classes', label: 'Classes', icon: BookOpen },
  { id: 'plans', label: 'Daily plans', icon: ClipboardList },
  { id: 'practice', label: 'Practice', icon: PencilLine },
  { id: 'inbox', label: 'Inbox', icon: Mail },
  { id: 'notes', label: 'Notes', icon: NotebookText },
  { id: 'connections', label: 'Courses & accounts', icon: Link2 },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
] as const
// Reading emails and photos needs the AI, which the website does not have.
const nav = all.filter(({ id }) => !ACCOUNT || (id !== 'inbox' && id !== 'notes'))
const tabs = nav.slice(0, 4), more = nav.slice(4)

// A real day moves on while the page is open. Only screens with nothing half-typed reload.
const stale = (s: Screen) => REAL && (s === 'today' || s === 'plan' || s === 'homework') && Date.now() - loaded > 15 * 60000
const loaded = Date.now()

function ThemeButton() {
  const dark = useDark(), name = dark ? 'Light mode' : 'Dark mode'
  return <button onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={name} title={name} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">{dark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}</button>
}

export default function App() {
  const [path, setPath] = useState(() => location.hash.slice(1)) // like "classes/Chemistry/6.4"
  const screen = screenOf(path)
  const storageError = useStorageError()
  const phone = usePhone()
  // A new device waits for the saved week, or an early edit would clash with it. Never longer than 15 seconds.
  const [waiting, setWaiting] = useState(() => ACCOUNT && !getState().ready)
  const loading = useSaveState().at === 'loading' && waiting
  const main = useRef<HTMLElement>(null)
  // A new page removes the link that was used, so the keyboard goes on from the page and not from the top.
  const shown = useRef(path)
  useEffect(() => {
    if (shown.current !== path && document.activeElement === document.body) main.current?.focus({ preventScroll: true })
    shown.current = path
  }, [path])
  const go = (to: Screen | 'practice/review') => { setPath(to); location.hash = to; if (stale(screenOf(to))) location.reload() }
  useEffect(() => {
    const follow = () => setPath(location.hash.slice(1))
    const wake = () => { if (document.visibilityState === 'visible' && stale(current()) && !document.querySelector('main form')) location.reload() }
    void start()
    const giveUp = setTimeout(() => setWaiting(false), 15000)
    // Only a read that worked can say this student is new.
    if (ACCOUNT) void startCloud().then((read) => { setWaiting(false); if (read) startSchool(); if (read && !getState().ready && !asking() && current() !== 'privacy') location.hash = 'setup' })
    addEventListener('hashchange', follow)
    follow() // the address may have changed between the first drawing and now
    document.addEventListener('visibilitychange', wake)
    return () => { clearTimeout(giveUp); removeEventListener('hashchange', follow); document.removeEventListener('visibilitychange', wake) }
  }, [])

  if (loading && screen !== 'privacy') return <p role="status" className="grid h-dvh place-items-center text-muted">Opening your week…</p>
  if (screen === 'setup') return <Onboarding done={() => { update({ ready: true }); go('today') }} />
  return (
    <div className="flex h-screen pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] phone:h-dvh phone:flex-col">
      {phone && (
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 border-b border-line bg-surface px-4 pt-[calc(env(safe-area-inset-top)+10px)] pb-2.5">
          <Logo size={22} />
          <div className="-my-1 -mr-3 flex items-center gap-1">{!REAL && <p className="text-xs text-muted">Made-up student: Linh</p>}{SIGN_IN && !ACCOUNT && <button onClick={() => void signIn()} className="min-h-11 px-1.5 text-sm font-medium text-accent">Sign in</button>}<ThemeButton /></div>
        </header>
      )}
      <aside className="flex w-[232px] shrink-0 flex-col overflow-y-auto border-r border-line bg-surface px-4 py-6 phone:hidden">
        <div className="flex items-center justify-between pl-2"><Logo size={24} /><ThemeButton /></div>
        {!REAL && <p className="mt-3 px-2 text-xs text-muted">Made-up student: Linh</p>}
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm last:mt-auto ${screen === id ? 'bg-surface-2 font-semibold text-ink' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}>
              <Icon size={17} strokeWidth={screen === id ? 2.5 : 1.75} /> {label}
            </button>
          ))}
        </nav>
        <Account />
        <p className="mt-3 flex gap-2.5 border-t border-line px-2.5 pt-4 text-xs text-muted"><Lock size={17} strokeWidth={1.75} className="shrink-0" /> {ACCOUNT ? 'Other students cannot open your saved week.' : 'Your school data stays on this device.'}</p>
      </aside>
      <main key={path} ref={main} tabIndex={-1} className="relative flex-1 overflow-auto outline-none phone:min-h-0">{/* relative: hidden screen-reader lines stay inside this scrolling area instead of making the whole page taller */}
        {storageError && <div className="bg-miss-wash px-8 py-2 phone:px-4">{/Semita save/.test(storageError)
          ? <Notice bad happened="Semita could not open what this browser saved." means="The saved copy is left as it is. Changes made now are not saved." now="Reload the page. If this stays, open Settings and import a backup." why={`${storageError} An old tab or a damaged file can cause this. Reload old tabs after Semita updates.`} />
          : <Notice bad happened="This browser is not saving." means="Changes made now are lost when the tab closes." now="Leave private browsing or free some space, then reload." why={`${storageError} A private window or a full disk can stop a browser from saving. Use a normal window with free space.`} />}</div>}
        {screen === 'today' && <Dashboard go={go} />}
        {screen === 'plan' && <Planner />}
        {screen === 'homework' && <Homework />}
        {screen === 'inbox' && (ACCOUNT ? <Homework /> : <Inbox />)}
        {screen === 'notes' && (ACCOUNT ? <Homework /> : <Notes />)}
        {screen === 'classes' && <Classes path={path.split('/').slice(1)} />}
        {screen === 'plans' && <DailyPlans />}
        {screen === 'connections' && <Connections />}
        {screen === 'settings' && <Settings />}
        {screen === 'privacy' && <Privacy />}
        {screen === 'practice' && <Practice path={path.split('/').slice(1)} done={() => go('today')} />}
      </main>
      {phone && (
        <nav className="flex shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
              className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${screen === id ? 'font-semibold text-ink' : 'text-muted'}`}>
              <Icon size={20} strokeWidth={screen === id ? 2.5 : 1.75} /> {label}
            </button>
          ))}
          <button popoverTarget="more" className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${more.some((n) => n.id === screen) ? 'font-semibold text-ink' : 'text-muted'}`}>
            <Ellipsis size={20} strokeWidth={more.some((n) => n.id === screen) ? 2.5 : 1.75} /> More
          </button>
          <div id="more" popover="auto" aria-label="More" className={`fixed inset-auto right-2 bottom-[calc(var(--tabs)+8px)] m-0 w-64 rounded-2xl p-2 text-ink ${float}`}>
            {more.map(({ id, label, icon: Icon }) => (
              <button key={id} popoverTarget="more" popoverTargetAction="hide" onClick={() => go(id)} aria-current={screen === id ? 'page' : undefined}
                className={`flex h-12 w-full items-center gap-3 rounded-lg px-3 text-sm ${screen === id ? 'bg-surface-2 font-semibold text-ink' : ''}`}>
                <Icon size={18} strokeWidth={screen === id ? 2.5 : 1.75} /> {label}
              </button>
            ))}
            <Account />
            <p className="mt-1 flex gap-2.5 border-t border-line px-3 pt-3 pb-1 text-xs text-muted"><Lock size={16} strokeWidth={1.75} className="shrink-0" /> {ACCOUNT ? 'Other students cannot open your saved week.' : 'Your school data stays on this device.'}</p>
          </div>
        </nav>
      )}
    </div>
  )
}
