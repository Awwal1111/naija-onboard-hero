import { useState, useEffect, lazy, Suspense, useMemo } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Search, Plus, Sparkles, Receipt, Building2, Wallet, Shield, RefreshCw, Trophy, Heart, GraduationCap, Users, RotateCw, Gift, Banknote, ShoppingBag, PiggyBank, Flame, FileText, Send, ScanLine, Crown, Briefcase, Hammer, FolderKanban, ClipboardList, NotebookPen, Image as ImageIcon, Presentation } from 'lucide-react'
import { useUserCountry } from '@/hooks/useUserCountry'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { SubmitMiniAppForm } from '@/components/miniapps/SubmitMiniAppForm'
import { MiniAppViewer } from '@/components/miniapps/MiniAppViewer'
import { MiniAppWebhookSettings } from '@/components/miniapps/MiniAppWebhookSettings'
import { BottomNavBar } from '@/components/BottomNavBar'
import { motion } from 'framer-motion'

const DepositDialog = lazy(() => import('@/components/DepositDialog').then(m => ({ default: m.DepositDialog })))
const EscrowSearchDialog = lazy(() => import('@/components/EscrowSearchDialog').then(m => ({ default: m.EscrowSearchDialog })))
const NCConverterDialog = lazy(() => import('@/components/miniapps/NCConverterDialog').then(m => ({ default: m.NCConverterDialog })))
const TransferDialog = lazy(() => import('@/components/TransferDialog').then(m => ({ default: m.TransferDialog })))
const EscrowHubsDialog = lazy(() => import('@/components/miniapps/EscrowHubsDialog').then(m => ({ default: m.EscrowHubsDialog })))

interface MiniApp {
  id: string
  app_name: string
  app_description: string
  app_icon_url: string | null
  app_url: string
  category: string
  rating: number
  review_count: number
  sdk_app_id: string
  support_email?: string | null
  support_phone?: string | null
  admin_notes?: string | null
  developer_id: string
  status: string
  is_featured: boolean | null
}

interface UnifiedApp {
  id: string
  name: string
  description: string
  icon?: typeof Trophy
  iconUrl?: string | null
  path?: string
  category: string
  color?: string
  isInternal?: boolean
  miniApp?: MiniApp
  internalAction?: string
}

// All built-in apps (platform features + internal mini apps)
const BUILT_IN_APPS: UnifiedApp[] = [
  // Work
  { id: 'pa-jobs', name: 'Find Jobs', description: 'Browse open jobs and apply', icon: Briefcase, path: '/jobs', category: 'work', color: 'from-blue-500/20 to-indigo-500/20', isInternal: true },
  { id: 'pa-post-job', name: 'Post a Job', description: 'Hire freelancers for your project', icon: ClipboardList, path: '/post-job', category: 'work', color: 'from-indigo-500/20 to-violet-500/20', isInternal: true },
  { id: 'pa-gigs', name: 'Find Gigs', description: 'Discover freelance services', icon: Hammer, path: '/p/gigs', category: 'work', color: 'from-cyan-500/20 to-blue-500/20', isInternal: true },
  { id: 'pa-my-gigs', name: 'My Gigs', description: 'Manage your gig listings', icon: FolderKanban, path: '/my-gigs', category: 'work', color: 'from-teal-500/20 to-cyan-500/20', isInternal: true },
  { id: 'pa-post-gig', name: 'Post a Gig', description: 'Sell your services as a freelancer', icon: NotebookPen, path: '/post-gig', category: 'work', color: 'from-emerald-500/20 to-teal-500/20', isInternal: true },
  { id: 'pa-orders', name: 'Orders', description: 'Track gig orders and deliveries', icon: ShoppingBag, path: '/orders', category: 'work', color: 'from-violet-500/20 to-purple-500/20', isInternal: true },
  { id: 'pa-workrooms', name: 'Workrooms', description: 'Collaborate with clients in rooms', icon: Presentation, path: '/workrooms', category: 'work', color: 'from-purple-500/20 to-fuchsia-500/20', isInternal: true },
  { id: 'pa-diary', name: 'Work Diary', description: 'Log your weekly work activity', icon: NotebookPen, path: '/work-diary', category: 'work', color: 'from-sky-500/20 to-blue-500/20', isInternal: true },
  { id: 'pa-expert-class', name: 'Expert Classes', description: 'Host or join live expert classes', icon: GraduationCap, path: '/expert-class', category: 'work', color: 'from-amber-500/20 to-orange-500/20', isInternal: true },
  { id: 'pa-portfolio', name: 'Portfolio', description: 'Showcase your work on your profile', icon: ImageIcon, path: '/profile', category: 'work', color: 'from-rose-500/20 to-pink-500/20', isInternal: true },
  { id: 'pa-contests', name: 'Contests', description: 'Compete for prizes or run design contests', icon: Trophy, path: '/contests', category: 'work', color: 'from-amber-500/20 to-yellow-500/20', isInternal: true },
  { id: 'pa-products', name: 'Sell Products', description: 'Sell digital products and templates', icon: ShoppingBag, path: '/digital-products', category: 'work', color: 'from-green-500/20 to-emerald-500/20', isInternal: true },
  // Finance
  { id: 'pa-donations', name: 'Donations', description: 'Support the platform with donations', icon: Gift, path: '/donations', category: 'finance', color: 'from-pink-500/20 to-rose-500/20', isInternal: true },
  { id: 'int-bills', name: 'Bills & Airtime', description: 'Pay bills, buy airtime & data', icon: Receipt, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'bills' },
  { id: 'int-bank', name: 'Deposit', description: 'Deposit via bank or Naira', icon: Building2, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'bank_deposit' },
  { id: 'int-bank-withdraw', name: 'Withdraw', description: 'Withdraw to your bank with Quidax', icon: Banknote, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'bank_withdrawal' },
  { id: 'int-crypto', name: 'Crypto Deposit', description: 'Deposit via crypto wallet', icon: Wallet, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'crypto_deposit' },
  { id: 'int-metamask', name: 'MetaMask Deposit', description: 'Deposit cUSD or USDT from MetaMask', icon: Wallet, category: 'finance', color: 'from-orange-500/20 to-amber-500/20', isInternal: true, internalAction: 'metamask_deposit' },
  { id: 'int-escrow', name: 'Escrow', description: 'Secure escrow payments', icon: Shield, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'escrow' },
  { id: 'int-payments-hub', name: 'Payments & Escrow', description: 'Manage payment links, pending requests and all your escrow activity', icon: Shield, path: '/payments', category: 'finance', color: 'from-emerald-500/20 to-teal-500/20', isInternal: true },
  { id: 'int-escrowhubs', name: 'EscrowHubs (On-chain)', description: 'Non-custodial cUSD escrow on Celo with AI arbitration', icon: Shield, category: 'finance', color: 'from-emerald-500/20 to-teal-500/20', isInternal: true, internalAction: 'escrowhubs' },
  { id: 'int-converter', name: 'NC Converter', description: 'Convert non-withdrawable to withdrawable NC', icon: RefreshCw, category: 'finance', color: 'from-primary/20 to-accent/20', isInternal: true, internalAction: 'nc_converter' },
  { id: 'int-send-money', name: 'Send Money', description: 'Send NC to any NaijaLancers user instantly', icon: Send, category: 'finance', color: 'from-emerald-500/20 to-green-500/20', isInternal: true, internalAction: 'send_money' },
  { id: 'int-scan', name: 'Scan Code', description: 'Scan QR codes for pay links, gigs, and profiles', icon: ScanLine, path: '/scan', category: 'finance', color: 'from-sky-500/20 to-blue-500/20', isInternal: true },
  { id: 'int-premium', name: 'Premium Upgrade', description: 'Unlock the Crown badge and pro perks', icon: Crown, path: '/premium', category: 'finance', color: 'from-amber-500/20 to-yellow-500/20', isInternal: true },
  // Learning
  { id: 'pa-courses', name: 'Courses', description: 'Buy or sell professional courses', icon: GraduationCap, path: '/courses', category: 'learning', color: 'from-blue-500/20 to-cyan-500/20', isInternal: true },
  // Earn
  { id: 'pa-streak', name: 'Daily Streak', description: 'Claim your streak bonus every day', icon: Flame, path: '/earn', category: 'earn', color: 'from-orange-500/20 to-amber-500/20', isInternal: true },
  { id: 'pa-referrals', name: 'Referrals', description: 'Invite friends and earn ₦50 each', icon: Users, path: '/referrals', category: 'earn', color: 'from-purple-500/20 to-violet-500/20', isInternal: true },
  // Games
  { id: 'pa-spin', name: 'Spin Wheel', description: 'Spin the wheel for prizes', icon: RotateCw, path: '/earn/spin-wheel', category: 'games', color: 'from-indigo-500/20 to-blue-500/20', isInternal: true },
]

const CATEGORY_FILTERS = ['all', 'work', 'finance', 'games', 'learning', 'earn'] as const

const MiniAppsMarketplace = () => {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selectedApp, setSelectedApp] = useState<MiniApp | null>(null)
  const [showSubmit, setShowSubmit] = useState(false)
  const [tab, setTab] = useState<'explore' | 'my-apps'>('explore')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [showDepositDialog, setShowDepositDialog] = useState(false)
  const [depositMethod, setDepositMethod] = useState<'metamask' | undefined>(undefined)
  const [showEscrowSearch, setShowEscrowSearch] = useState(false)
  const [showNCConverter, setShowNCConverter] = useState(false)
  const [showTransferDialog, setShowTransferDialog] = useState(false)
  const [webhookApp, setWebhookApp] = useState<{ id: string; name: string } | null>(null)
  const [editingApp, setEditingApp] = useState<MiniApp | null>(null)
  const [showEscrowHubs, setShowEscrowHubs] = useState(false)
  const { user } = useAuth()
  const { isNigerian } = useUserCountry()
  const navigate = useNavigate()
  const location = useLocation()

  const PUBLIC_MINI_APP_COLS = 'id, app_name, app_description, app_icon_url, app_url, category, rating, review_count, sdk_app_id, status, is_featured, support_email, support_phone, created_at'
  const MINI_APP_COLS = 'id, app_name, app_description, app_icon_url, app_url, category, rating, review_count, sdk_app_id, developer_id, status, is_featured, support_email, support_phone, admin_notes'

  // Approved external apps — cached aggressively (rarely changes)
  const { data: externalAppsData, error: externalAppsError, refetch: refetchExternalApps } = useQuery({
    queryKey: ['mini-apps', 'approved'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_mini_apps' as any)
        .select(PUBLIC_MINI_APP_COLS)
        .eq('status', 'approved')
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return (data || []).filter((a: any) => !a.app_url?.startsWith('internal://')) as MiniApp[]
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const externalApps = externalAppsData || []

  // Open a requested approved mini-app directly when arriving from the Jobs page.
  useEffect(() => {
    const requestedAppId = new URLSearchParams(location.search).get('open')
    if (!requestedAppId || !externalApps.length) return
    const requestedApp = externalApps.find(app => app.id === requestedAppId)
    if (requestedApp) {
      setSelectedApp(requestedApp)
      navigate('/mini-apps', { replace: true })
    }
  }, [externalApps, location.search, navigate])

  const { data: myAppsData } = useQuery({
    queryKey: ['mini-apps', 'mine', user?.id],
    queryFn: async () => {
      if (!user) return [] as MiniApp[]
      const { data } = await supabase
        .from('mini_apps')
        .select(MINI_APP_COLS)
        .eq('developer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)
      return (data || []) as MiniApp[]
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const myApps = myAppsData || []


  // Prefer an admin-pinned app. Otherwise rotate the weekly recommendation
  // deterministically so every visitor sees the same app during a given week.
  const topApp: UnifiedApp | null = (() => {
    if (externalApps.length > 0) {
      const pinned = externalApps.find(app => app.is_featured)
      const weekNumber = Math.floor((Date.now() - Date.UTC(2020, 0, 6)) / (7 * 24 * 60 * 60 * 1000))
      const selected = pinned || externalApps[((weekNumber % externalApps.length) + externalApps.length) % externalApps.length]
      return {
        id: selected.id,
        name: selected.app_name,
        description: selected.app_description,
        iconUrl: selected.app_icon_url,
        category: selected.category,
        color: 'from-primary/20 to-accent/20',
        isInternal: false,
        miniApp: selected,
      }
    }
    return BUILT_IN_APPS.find(a => a.id === 'pa-contests') || null
  })()

  // Convert external apps to unified format
  const externalUnified: UnifiedApp[] = externalApps.map(app => ({
    id: app.id,
    name: app.app_name,
    description: app.app_description,
    iconUrl: app.app_icon_url,
    category: app.category,
    color: 'from-primary/20 to-accent/20',
    isInternal: false,
    miniApp: app,
  }))

  // Combine all apps, filtering out Quidax-dependent apps for non-Nigerian users
  const NIGERIA_ONLY_IDS = new Set(['int-bank', 'int-bank-withdraw'])
  const filteredBuiltIn = BUILT_IN_APPS.filter(a => isNigerian || !NIGERIA_ONLY_IDS.has(a.id))
  // Rank by this device's own app opens; server-side install_count is not a verified install metric
  const usage: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem('nl-app-usage') || '{}') } catch { return {} } })()
  const score = (a: UnifiedApp) => (usage[a.id] || 0) * 10
  const allApps: UnifiedApp[] = [...filteredBuiltIn, ...externalUnified]
    .map((a, i) => ({ a, i }))
    .sort((x, y) =>
      Number(!!y.a.miniApp?.is_featured) - Number(!!x.a.miniApp?.is_featured) ||
      score(y.a) - score(x.a) ||
      x.i - y.i
    )
    .map(x => x.a)

  // Filter apps
  const filteredApps = allApps.filter(a => {
    const matchesSearch = !search || a.name.toLowerCase().includes(search.toLowerCase()) || a.description.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || a.category === categoryFilter
    return matchesSearch && matchesCategory
  })

  const statusColor = (s: string) => {
    if (s === 'approved') return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
    if (s === 'pending') return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
    if (s === 'rejected') return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
    return 'bg-muted text-muted-foreground'
  }

  const handleInternalAction = (action: string) => {
    switch (action) {
      case 'bills':
        navigate('/earn?tab=bills')
        break
      case 'bank_deposit':
      case 'deposit_naira':
        window.dispatchEvent(new CustomEvent('open-quidax-widget', { detail: { mode: 'buy' } }))
        break
      case 'bank_withdrawal':
        window.dispatchEvent(new CustomEvent('open-quidax-widget', { detail: { mode: 'sell' } }))
        break
      case 'crypto_deposit':
        setDepositMethod(undefined)
        setShowDepositDialog(true)
        break
      case 'metamask_deposit':
        setDepositMethod('metamask')
        setShowDepositDialog(true)
        break
      case 'escrow':
        setShowEscrowSearch(true)
        break
      case 'escrowhubs':
        setShowEscrowHubs(true)
        break
      case 'nc_converter':
        setShowNCConverter(true)
        break
      case 'send_money':
        setShowTransferDialog(true)
        break
    }
  }

  const handleAppClick = (app: UnifiedApp) => {
    try {
      const u = JSON.parse(localStorage.getItem('nl-app-usage') || '{}')
      u[app.id] = (u[app.id] || 0) + 1
      localStorage.setItem('nl-app-usage', JSON.stringify(u))
    } catch { /* ignore */ }
    if (app.internalAction) {
      handleInternalAction(app.internalAction)
    } else if (app.path) {
      navigate(app.path)
    } else if (app.miniApp) {
      setSelectedApp(app.miniApp)
    }
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-card/95 backdrop-blur border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Apps
            </h1>
          </div>
          <Dialog open={showSubmit} onOpenChange={v => { setShowSubmit(v); if (!v) setEditingApp(null) }}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1">
                <Plus className="h-4 w-4" /> Submit
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingApp ? `Edit ${editingApp.app_name}` : 'Submit Your Mini App'}</DialogTitle>
                <DialogDescription>
                  {editingApp ? 'Correct your details and resubmit the app for review.' : 'Share your app details for review and publication in the marketplace.'}
                </DialogDescription>
              </DialogHeader>
              <SubmitMiniAppForm key={editingApp?.id || 'new-mini-app'} initialApp={editingApp} onSuccess={() => { setShowSubmit(false); setEditingApp(null); queryClient.invalidateQueries({ queryKey: ['mini-apps'] }) }} />
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setTab('explore')}
          className={`flex-1 py-3 text-sm font-medium border-b-2 transition ${
            tab === 'explore' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
          }`}
        >
          Explore
        </button>
        <button
          onClick={() => setTab('my-apps')}
          className={`flex-1 py-3 text-sm font-medium border-b-2 transition ${
            tab === 'my-apps' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
          }`}
        >
          My Apps
        </button>
      </div>

      {tab === 'explore' ? (
        <div className="p-4 space-y-4">
          {/* App of the Week */}
          {topApp && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/20 via-accent/10 to-primary/5 border border-primary/30 p-4"
            >
              <div className="flex items-center gap-1 mb-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-primary uppercase tracking-wider">{topApp.miniApp?.is_featured ? 'Pinned App' : 'App of the Week'}</span>
              </div>
              <button
                onClick={() => handleAppClick(topApp)}
                className="flex items-center gap-3 w-full text-left"
              >
                <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${topApp.color || 'from-primary/20 to-accent/20'} flex items-center justify-center shrink-0 overflow-hidden`}>
                  {topApp.icon ? (
                    <topApp.icon className="h-7 w-7 text-foreground" />
                  ) : topApp.iconUrl ? (
                    <img src={topApp.iconUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    <span className="text-xl font-bold text-primary">{topApp.name.charAt(0)}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-foreground text-sm">{topApp.name}</h3>
                  <p className="text-xs text-muted-foreground line-clamp-2">{topApp.description}</p>
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 mt-1">{topApp.category}</Badge>
                </div>
              </button>
            </motion.div>
          )}

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search apps..."
              className="pl-10"
            />
          </div>

          {/* Category Filters */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {CATEGORY_FILTERS.map(cat => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  categoryFilter === cat
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-accent'
                }`}
              >
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </button>
            ))}
          </div>

          {/* Unified Apps Grid */}
          {externalAppsError && (
            <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <span>Community mini apps are temporarily unavailable. Platform apps are still available below.</span>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => refetchExternalApps()}>
                <RefreshCw className="mr-1 h-3 w-3" /> Retry
              </Button>
            </div>
          )}
          {filteredApps.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredApps.map((app, i) => (
                <motion.button
                  key={app.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => handleAppClick(app)}
                  className="bg-card border border-border rounded-xl p-4 flex flex-col items-center gap-2 text-center hover:border-primary/50 hover:shadow-sm transition-all"
                >
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${app.color || 'from-primary/20 to-accent/20'} flex items-center justify-center overflow-hidden`}>
                    {app.icon ? (
                      <app.icon className="h-6 w-6 text-foreground" />
                    ) : app.iconUrl ? (
                      <img src={app.iconUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      <span className="text-lg font-bold text-primary">{app.name.charAt(0)}</span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{app.name}</h3>
                    <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">{app.description}</p>
                  </div>
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    {app.category}
                  </Badge>
                </motion.button>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <Sparkles className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No apps found</p>
              <p className="text-sm text-muted-foreground mt-1">Try a different search or category</p>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {myApps.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground">You haven't submitted any apps yet</p>
              <Button className="mt-4" onClick={() => { setEditingApp(null); setShowSubmit(true) }}>
                Submit Your First App
              </Button>
            </div>
          ) : (
            myApps.map(app => (
              <div key={app.id} className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                    {app.app_icon_url ? (
                      <img src={app.app_icon_url} alt="" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      <span className="font-bold text-primary">{app.app_name.charAt(0)}</span>
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm text-foreground">{app.app_name}</h3>
                    <p className="text-xs text-muted-foreground">{app.app_description}</p>
                    <p className="text-xs text-muted-foreground mt-1">Support: {[app.support_email, app.support_phone].filter(Boolean).join(' · ') || 'Not provided'}</p>
                  </div>
                  <Badge className={statusColor(app.status)}>{app.status}</Badge>
                </div>
                {app.admin_notes && app.status === 'rejected' && (
                  <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-foreground">
                    <strong>Review feedback:</strong> {app.admin_notes}
                  </p>
                )}
                <div className="mt-3 flex justify-end gap-2">
                  {(app.status === 'pending' || app.status === 'rejected') && (
                    <Button size="sm" variant="outline" onClick={() => { setEditingApp(app); setShowSubmit(true) }}>
                      Edit {app.status === 'rejected' ? '& Resubmit' : 'Submission'}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setWebhookApp({ id: app.id, name: app.app_name })}>
                    Webhook & Secret
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {selectedApp && (
        <MiniAppViewer app={selectedApp} onClose={() => setSelectedApp(null)} />
      )}

      {webhookApp && (
        <MiniAppWebhookSettings
          appId={webhookApp.id}
          appName={webhookApp.name}
          open={!!webhookApp}
          onOpenChange={(v) => !v && setWebhookApp(null)}
        />
      )}

      <Suspense fallback={null}>
        <DepositDialog open={showDepositDialog} onOpenChange={setShowDepositDialog} defaultMethod={depositMethod} />
        <EscrowSearchDialog open={showEscrowSearch} onOpenChange={setShowEscrowSearch} />
        <NCConverterDialog open={showNCConverter} onClose={() => setShowNCConverter(false)} />
        <TransferDialog open={showTransferDialog} onOpenChange={setShowTransferDialog} />
        <EscrowHubsDialog open={showEscrowHubs} onOpenChange={setShowEscrowHubs} />
      </Suspense>

      <BottomNavBar />
    </div>
  )
}

export default MiniAppsMarketplace
