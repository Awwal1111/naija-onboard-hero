import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useRoleFeatures } from '@/hooks/useRoleFeatures'
import { MoreMenuDrawer } from '@/components/MoreMenuDrawer'
import { useLanguage } from '@/hooks/useLanguage'
import { Wallet, ShieldCheck, MoreHorizontal } from 'lucide-react'

export const BottomNavBar = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { bottomNavItems } = useRoleFeatures()
  const { t } = useLanguage()
  const navKeys: Record<string, string> = {
    feed: 'nav.feed', experts: 'nav.expert', jobs: 'nav.jobs', 'mini-apps': 'nav.apps'
  }
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)

  const handleNavigation = (path: string) => {
    navigate(path)
  }

  const isActive = (item: (typeof bottomNavItems)[number]) => {
    if (item.id === 'jobs') return location.pathname === '/jobs' && new URLSearchParams(location.search).get('tab') === 'jobs'
    if (item.id === 'gigs') return location.pathname === '/gigs' || (location.pathname === '/jobs' && new URLSearchParams(location.search).get('tab') !== 'jobs')
    return location.pathname === item.path
  }

  return (
    <>
      <aside className="nl-desktop-sidebar fixed left-0 top-0 z-40 hidden h-screen w-[260px] flex-col border-r border-border bg-background/95 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="mb-8 px-3">
          <div className="text-xl font-extrabold tracking-tight text-foreground">Naija<span className="text-primary">Lancers</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Your work, all in one place</p>
        </div>
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Workspace</p>
        <nav className="flex-1 space-y-1">
          {bottomNavItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavigation(item.path)}
              aria-current={isActive(item) ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${
                isActive(item) ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span>{item.id === 'gigs' ? 'Gigs' : item.label}</span>
            </button>
          ))}
          <div className="my-4 border-t border-border" />
          <button onClick={() => handleNavigation('/wallet')} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${location.pathname === '/wallet' || location.pathname === '/earn' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}>
            <Wallet className="h-5 w-5 shrink-0" /><span>My Wallet</span>
          </button>
          <button onClick={() => handleNavigation('/payments')} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors ${location.pathname === '/payments' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}>
            <ShieldCheck className="h-5 w-5 shrink-0" /><span>SafePay & Payments</span>
          </button>
        </nav>
        <button
          onClick={() => setMoreMenuOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <MoreHorizontal className="h-5 w-5" /><span>More options</span>
        </button>
      </aside>

      <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur-sm border-t border-border px-1 sm:px-4 py-1.5 sm:py-2 safe-area-bottom safe-area-x z-50 lg:hidden">
        <div className="flex justify-around items-center max-w-lg mx-auto">
          {bottomNavItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavigation(item.path)}
              className={`flex flex-col items-center gap-0.5 sm:gap-1 py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl transition-colors min-w-0 flex-1 ${
                isActive(item) ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary hover:bg-primary/5'
              }`}
            >
              <item.icon className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
              <span className="text-[10px] sm:text-xs font-medium truncate max-w-full">{item.id === 'gigs' ? 'Gig' : navKeys[item.id] ? t(navKeys[item.id]) : item.label}</span>
            </button>
          ))}
          <button
            onClick={() => setMoreMenuOpen(true)}
            className="flex flex-col items-center gap-0.5 sm:gap-1 py-1.5 sm:py-2 px-1.5 sm:px-3 rounded-xl transition-colors min-w-0 flex-1 text-muted-foreground hover:text-primary hover:bg-primary/5"
          >
            <svg className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span className="text-[10px] sm:text-xs font-medium truncate max-w-full">{t('nav.more')}</span>
          </button>
        </div>
      </div>
      <MoreMenuDrawer open={moreMenuOpen} onOpenChange={setMoreMenuOpen} />
    </>
  )
}
