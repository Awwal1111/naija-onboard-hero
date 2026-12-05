import React from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  FileSignature,
  Package,
  PlusCircle,
  Sparkles,
  Users,
  Wallet,
  Newspaper,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { BottomNavBar } from '@/components/BottomNavBar'
import { HomeCommunitySwitch } from '@/components/HomeCommunitySwitch'
import { GetStartedCard } from '@/components/GetStartedCard'
import { useAuth } from '@/hooks/useAuth'
import { useCurrency } from '@/hooks/useCurrency'
import { useInboxBadges } from '@/hooks/useInboxBadges'
import { useHomeSummary, type AttentionKind } from '@/hooks/useHomeSummary'

const ATTENTION_ICON: Record<AttentionKind, LucideIcon> = {
  order_work: Package,
  order_review: CheckCircle2,
  contract_sign: FileSignature,
}

const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const SectionTitle: React.FC<{ title: string; action?: { label: string; onClick: () => void } }> = ({ title, action }) => (
  <div className="mb-2 flex items-center justify-between px-1">
    <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
    {action && (
      <button type="button" onClick={action.onClick} className="text-xs font-medium text-primary hover:underline">
        {action.label}
      </button>
    )}
  </div>
)

const Home: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { formatPreferred } = useCurrency()
  const { data, isLoading } = useHomeSummary()
  const { unreadMessages, unreadNotifications } = useInboxBadges()

  const firstName = (data?.fullName ?? user?.user_metadata?.full_name ?? '').toString().split(' ')[0]
  const initials = (data?.fullName ?? 'U').slice(0, 1).toUpperCase()

  const quickActions: { label: string; icon: LucideIcon; path: string }[] = [
    { label: 'Post a job', icon: PlusCircle, path: '/post-job' },
    { label: 'Post a gig', icon: Sparkles, path: '/post-gig' },
    { label: 'Experts', icon: Users, path: '/experts' },
    { label: 'Community', icon: Newspaper, path: '/feed' },
  ]

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <button type="button" onClick={() => navigate('/me')} className="flex items-center gap-3 text-left">
            <Avatar className="h-10 w-10">
              <AvatarImage src={data?.avatarUrl ?? undefined} alt="" />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div>
              <p className="text-xs text-muted-foreground">{greeting()}</p>
              <p className="text-base font-semibold leading-tight">{firstName || 'Welcome back'}</p>
            </div>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => navigate('/notifications')}
            aria-label={unreadNotifications > 0 ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
          >
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-background" />
            )}
          </Button>
        </div>
        <HomeCommunitySwitch />
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-5">
        <GetStartedCard />

        {/* Balance */}
        <Card className="overflow-hidden border-0 bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-lg">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-2 text-sm opacity-90">
              <Wallet className="h-4 w-4" /> Wallet balance
            </div>
            {isLoading ? (
              <Skeleton className="h-9 w-40 bg-primary-foreground/20" />
            ) : (
              <p className="text-3xl font-bold tracking-tight">{formatPreferred(data?.balance ?? 0, true)}</p>
            )}
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="flex-1" onClick={() => navigate('/wallet?action=deposit')}>
                <ArrowDownLeft className="mr-1.5 h-4 w-4" /> Add money
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="flex-1 bg-primary-foreground/15 text-primary-foreground hover:bg-primary-foreground/25"
                onClick={() => navigate('/wallet?action=withdraw')}
              >
                <ArrowUpRight className="mr-1.5 h-4 w-4" /> Withdraw
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Quick actions */}
        <div className="grid grid-cols-4 gap-2">
          {quickActions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => navigate(action.path)}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-1 py-3 text-center transition-colors hover:bg-accent"
            >
              <span className="rounded-xl bg-primary/10 p-2 text-primary">
                <action.icon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium leading-tight">{action.label}</span>
            </button>
          ))}
        </div>

        {/* Needs your attention */}
        <section aria-labelledby="attention-title">
          <SectionTitle title="Needs your attention" />
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : data && data.attention.length > 0 ? (
            <div className="space-y-2">
              {data.attention.map((item) => {
                const Icon = ATTENTION_ICON[item.kind]
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-accent"
                  >
                    <span className={`rounded-lg p-2 ${item.urgent ? 'bg-amber-500/15 text-amber-600' : 'bg-primary/10 text-primary'}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                )
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                You're all caught up. New orders, contracts and deliveries will show up here.
              </CardContent>
            </Card>
          )}

          {unreadMessages > 0 && (
            <button
              type="button"
              onClick={() => navigate('/inbox')}
              className="mt-2 flex w-full items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-sm font-medium text-primary"
            >
              {unreadMessages} unread {unreadMessages === 1 ? 'message' : 'messages'}
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </section>

        {/* Recent activity */}
        <section>
          <SectionTitle title="Recent activity" action={{ label: 'See all', onClick: () => navigate('/notifications') }} />
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : data && data.activity.length > 0 ? (
            <Card>
              <CardContent className="divide-y divide-border p-0">
                {data.activity.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        item.kind === 'wallet'
                          ? (item.amount ?? 0) >= 0
                            ? 'bg-green-500/10 text-green-600'
                            : 'bg-red-500/10 text-red-600'
                          : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {item.kind === 'wallet' ? (
                        (item.amount ?? 0) >= 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <Bell className="h-4 w-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm ${item.unread ? 'font-semibold' : 'font-medium'}`}>{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {item.kind === 'wallet' && item.amount !== undefined && (
                        <span className={`block text-sm font-semibold ${item.amount >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {item.amount >= 0 ? '+' : '-'}
                          {formatPreferred(Math.abs(item.amount), true)}
                        </span>
                      )}
                      <span className="block text-[11px] text-muted-foreground">
                        {formatDistanceToNow(new Date(item.at), { addSuffix: true })}
                      </span>
                    </span>
                  </button>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground">
                Nothing yet. Post a gig or apply for a job to get things moving.
              </CardContent>
            </Card>
          )}
        </section>

        {/* New jobs */}
        <section>
          <SectionTitle title="New jobs for you" action={{ label: 'Browse all', onClick: () => navigate('/jobs?tab=jobs') }} />
          {isLoading ? (
            <Skeleton className="h-28 w-full rounded-xl" />
          ) : data && data.jobs.length > 0 ? (
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
              {data.jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => navigate(`/jobs/${job.id}`)}
                  className="w-64 shrink-0 snap-start rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:bg-accent"
                >
                  <Briefcase className="mb-2 h-5 w-5 text-primary" />
                  <p className="line-clamp-2 text-sm font-semibold">{job.title}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {[job.company, job.isRemote ? 'Remote' : job.location].filter(Boolean).join(' · ') || 'Open role'}
                  </p>
                  {job.budgetMin != null && (
                    <p className="mt-2 text-xs font-medium">
                      {formatPreferred(job.budgetMin, true)}
                      {job.budgetMax != null && job.budgetMax !== job.budgetMin ? ` – ${formatPreferred(job.budgetMax, true)}` : ''}
                    </p>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground">No open jobs right now. Check back soon.</CardContent>
            </Card>
          )}
        </section>
      </main>

      <BottomNavBar />
    </div>
  )
}

export default Home
