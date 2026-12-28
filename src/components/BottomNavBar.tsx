import { Home, Briefcase, MessageCircle, Wallet, User, type LucideIcon } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useInboxBadges } from '@/hooks/useInboxBadges'

interface NavTab {
  id: 'home' | 'work' | 'inbox' | 'wallet' | 'me'
  label: string
  path: string
  icon: LucideIcon
  /** Any route that starts with one of these keeps the tab highlighted. */
  match: string[]
}

// Five fixed tabs, the same for every role. Everything else lives one tap away
// in the Work hub, the Me tab's Explore grid, or the Home screen.
const TABS: NavTab[] = [
  { id: 'home', label: 'Home', path: '/home', icon: Home, match: ['/home', '/feed'] },
  {
    id: 'work',
    label: 'Work',
    path: '/work',
    icon: Briefcase,
    match: ['/work', '/jobs', '/gigs', '/experts', '/orders', '/my-gigs', '/workrooms', '/contracts', '/post-job', '/post-gig', '/marketplace', '/digital-products'],
  },
  { id: 'inbox', label: 'Inbox', path: '/inbox', icon: MessageCircle, match: ['/inbox', '/chat', '/notifications'] },
  { id: 'wallet', label: 'Wallet', path: '/wallet', icon: Wallet, match: ['/wallet', '/earn', '/payments', '/rewards'] },
  { id: 'me', label: 'Me', path: '/me', icon: User, match: ['/me', '/profile', '/settings', '/premium'] },
]

const isActive = (pathname: string, tab: NavTab) =>
  tab.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

export const BottomNavBar = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { totalUnread } = useInboxBadges()

  return (
    <>
    <aside className="nl-desktop-sidebar fixed left-0 top-0 z-40 hidden h-screen w-[260px] flex-col border-r border-border bg-background/95 px-4 py-6 backdrop-blur-xl lg:flex">
      <div className="mb-8 px-3">
        <div className="text-xl font-extrabold tracking-tight text-foreground">Naija<span className="text-primary">Lancers</span></div>
        <p className="mt-1 text-xs text-muted-foreground">Your work, all in one place</p>
      </div>
      <nav aria-label="Main navigation" className="flex-1 space-y-1">
        {TABS.map((tab) => {
          const active = isActive(location.pathname, tab)
          const badge = tab.id === 'inbox' ? totalUnread : 0
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.path)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${
                active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <tab.icon className="h-5 w-5 shrink-0" />
              <span className="flex-1">{tab.label}</span>
              {badge > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-destructive-foreground">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>
    </aside>
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-50 lg:hidden border-t border-border bg-background/95 backdrop-blur-sm safe-area-bottom safe-area-x"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 py-1.5">
        {TABS.map((tab) => {
          const active = isActive(location.pathname, tab)
          const badge = tab.id === 'inbox' ? totalUnread : 0
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={badge > 0 ? `${tab.label}, ${badge} unread` : tab.label}
              className="group relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 transition-colors"
            >
              <span
                className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                  active ? 'bg-primary/15 text-primary' : 'text-muted-foreground group-hover:text-primary'
                }`}
              >
                <tab.icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
                {badge > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span
                className={`max-w-full truncate text-[11px] ${
                  active ? 'font-semibold text-primary' : 'font-medium text-muted-foreground'
                }`}
              >
                {tab.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
    </>
  )
}

export default BottomNavBar
