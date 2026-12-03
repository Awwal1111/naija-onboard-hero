import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Award,
  BarChart3,
  Bookmark,
  BookOpen,
  Bot,
  Bug,
  Crown,
  GraduationCap,
  HelpCircle,
  LayoutGrid,
  Link2,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Target,
  Timer,
  Trophy,
  User,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { BottomNavBar } from '@/components/BottomNavBar'
import BugReportDialog from '@/components/BugReportDialog'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { useHomeSummary } from '@/hooks/useHomeSummary'
import { useRoleFeatures } from '@/hooks/useRoleFeatures'

interface Tile {
  label: string
  path: string
  icon: LucideIcon
  tint: string
}

interface TileGroup {
  title: string
  tiles: Tile[]
}

const Me: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data } = useHomeSummary()
  const { mode, isFreelancer, isClient } = useRoleFeatures()
  const [isAdmin, setIsAdmin] = useState(false)
  const [showBugReport, setShowBugReport] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase
      .rpc('has_admin_access')
      .then(({ data: allowed }) => {
        if (!cancelled) setIsAdmin(!!allowed)
      })
      .then(undefined, () => {
        if (!cancelled) setIsAdmin(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const modeLabel = mode === 'freelancer' ? 'Freelancer' : mode === 'client' ? 'Client' : 'Freelancer & Client'

  // Every feature that used to hide in the long "More" drawer, grouped by purpose.
  const groups: TileGroup[] = [
    {
      title: 'Grow',
      tiles: [
        ...(isFreelancer ? [{ label: 'Get verified', path: '/expert-verification', icon: Award, tint: 'bg-primary/10 text-primary' }] : []),
        { label: 'Insights', path: '/dashboard', icon: BarChart3, tint: 'bg-blue-500/10 text-blue-600' },
        ...(isClient ? [{ label: 'Hiring hub', path: '/client-dashboard', icon: Target, tint: 'bg-indigo-500/10 text-indigo-600' }] : []),
        { label: 'Referrals', path: '/referrals', icon: Users, tint: 'bg-emerald-500/10 text-emerald-600' },
        { label: 'Leaderboard', path: '/leaderboard', icon: Trophy, tint: 'bg-amber-500/10 text-amber-600' },
      ],
    },
    {
      title: 'Learn',
      tiles: [
        { label: 'Courses', path: '/courses', icon: GraduationCap, tint: 'bg-orange-500/10 text-orange-600' },
        { label: 'Learn hub', path: '/learn', icon: BookOpen, tint: 'bg-teal-500/10 text-teal-600' },
        { label: 'Expert classes', path: '/expert-class', icon: Video, tint: 'bg-purple-500/10 text-purple-600' },
        { label: 'Blog', path: '/blog', icon: BookOpen, tint: 'bg-sky-500/10 text-sky-600' },
      ],
    },
    {
      title: 'Tools & apps',
      tiles: [
        { label: 'Mini apps', path: '/mini-apps', icon: LayoutGrid, tint: 'bg-fuchsia-500/10 text-fuchsia-600' },
        { label: 'Digital products', path: '/digital-products', icon: ShoppingBag, tint: 'bg-green-500/10 text-green-600' },
        { label: 'AI assistant', path: '/ai-hire', icon: Bot, tint: 'bg-primary/10 text-primary' },
        ...(isFreelancer ? [{ label: 'Work diary', path: '/work-diary', icon: Timer, tint: 'bg-cyan-500/10 text-cyan-600' }] : []),
      ],
    },
    {
      title: 'Your network',
      tiles: [
        { label: 'Connections', path: '/connections', icon: Link2, tint: 'bg-indigo-500/10 text-indigo-600' },
        { label: 'Saved', path: '/bookmarks', icon: Bookmark, tint: 'bg-amber-500/10 text-amber-600' },
      ],
    },
  ]

  const rows: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }[] = [
    { label: 'Settings', icon: Settings, onClick: () => navigate('/settings') },
    { label: 'Help center', icon: HelpCircle, onClick: () => navigate('/help') },
    { label: 'Report a bug', icon: Bug, onClick: () => setShowBugReport(true) },
    ...(isAdmin ? [{ label: 'Admin panel', icon: ShieldAlert, onClick: () => navigate('/admin/dashboard') }] : []),
  ]

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <h1 className="text-lg font-bold">Me</h1>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-5">
        {/* Profile card */}
        <Card>
          <CardContent className="flex items-center gap-4 p-4">
            <Avatar className="h-14 w-14">
              <AvatarImage src={data?.avatarUrl ?? undefined} alt="" />
              <AvatarFallback>{(data?.fullName ?? 'U').slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">{data?.fullName ?? 'Your profile'}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              <Badge variant="secondary" className="mt-1.5 text-[10px]">
                {modeLabel}
              </Badge>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate('/profile')}>
              <User className="mr-1.5 h-4 w-4" /> Profile
            </Button>
          </CardContent>
        </Card>

        {/* Premium */}
        <button
          type="button"
          onClick={() => navigate('/premium')}
          className="flex w-full items-center gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-transparent p-4 text-left"
        >
          <span className="rounded-xl bg-amber-500/15 p-2 text-amber-600">
            <Crown className="h-5 w-5" />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-semibold">Go Premium</span>
            <span className="block text-xs text-muted-foreground">Boost your reach and unlock every feature</span>
          </span>
        </button>

        {/* Explore grid */}
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 px-1 text-sm font-semibold tracking-tight">{group.title}</h2>
            <div className="grid grid-cols-4 gap-2">
              {group.tiles.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => navigate(tile.path)}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-1 py-3 text-center transition-colors hover:bg-accent"
                >
                  <span className={`rounded-xl p-2 ${tile.tint}`}>
                    <tile.icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-medium leading-tight">{tile.label}</span>
                </button>
              ))}
            </div>
          </section>
        ))}

        {/* Account rows */}
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {rows.map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.onClick}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/60"
              >
                <row.icon className="h-5 w-5 text-muted-foreground" />
                <span className="text-sm font-medium">{row.label}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </main>

      <BugReportDialog isOpen={showBugReport} onOpenChange={setShowBugReport} />
      <BottomNavBar />
    </div>
  )
}

export default Me
