import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react'
import { Plus, Home, MessageCircle, Users, DollarSign, User, FileText, Briefcase, Award, Calendar, Vote, Hash, RefreshCw, MoreVertical, Settings, Wallet, Camera } from 'lucide-react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { useRoleFeatures } from '@/hooks/useRoleFeatures'
import { BottomNavBar } from '@/components/BottomNavBar'
import LinkedInPostCard from '@/components/LinkedInPostCard'
import StoriesSection from '@/components/StoriesSection'
import { AIHireBanner } from '@/components/AIHireBanner'
import { usePersonalizedFeed } from '@/hooks/usePersonalizedFeed'
import EnhancedCreatePostDialog from '@/components/EnhancedCreatePostDialog'
import CreateStoryDialog from '@/components/CreateStoryDialog'
import ResponsiveLayout from '@/components/ResponsiveLayout'
import NotificationBell from '@/components/NotificationBell'
import ProfileCompletionDialog from '@/components/ProfileCompletionDialog'
import { useProfileCompletion } from '@/hooks/useProfileCompletion'

import { UnifiedSearchBar } from '@/components/UnifiedSearchBar'
import { NCConverter } from '@/components/NCConverter'
import { BannerAd } from '@/components/ads/BannerAd'
import { FeedAd } from '@/components/ads/FeedAd'
import { supabase } from '@/integrations/supabase/client'
import { FeedSkeleton } from '@/components/FeedSkeleton'
import CreatePostBar from '@/components/CreatePostBar'
import { FeedJobCard, useFeedJobs } from '@/components/FeedJobCard'

// Lazy-load heavy below-fold components
const TrendingSection = lazy(() => import('@/components/TrendingSection'))
const SuggestionsTab = lazy(() => import('@/components/SuggestionsTab'))
const JobApplicationDialog = lazy(() => import('@/components/JobApplicationDialog'))
const ProfilePreview = lazy(() => import('@/components/ProfilePreview'))
const SmartJobRecommendations = lazy(() => import('@/components/SmartJobRecommendations'))
const UserModePrompt = lazy(() => import('@/components/UserModePrompt'))

const DepositDialog = lazy(() => import('@/components/DepositDialog').then(m => ({ default: m.DepositDialog })))
const EscrowSearchDialog = lazy(() => import('@/components/EscrowSearchDialog').then(m => ({ default: m.EscrowSearchDialog })))
const NCConverterDialog = lazy(() => import('@/components/miniapps/NCConverterDialog').then(m => ({ default: m.NCConverterDialog })))
const PlatformRatingDialog = lazy(() => import('@/components/PlatformRatingDialog').then(m => ({ default: m.PlatformRatingDialog })))
const QuickOnboarding = lazy(() => import('@/components/QuickOnboarding').then(m => ({ default: m.QuickOnboarding })))

const MainFeed = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, loading: authLoading } = useAuth()
  const { profile } = useProfile()
  const { bottomNavItems: roleBasedNavItems, isFreelancer, isClient } = useRoleFeatures()
  const { isComplete, missingFields, shouldShowDialog } = useProfileCompletion()
  
  const { 
    posts, 
    stories,
    loading, 
    createPost, 
    toggleLike,
    addComment,
    viewStory,
    savePost,
    refreshFeed
  } = usePersonalizedFeed()
  const { data: feedJobs = [] } = useFeedJobs()
  const [searchQuery, setSearchQuery] = useState('')
  
  const [showCreatePost, setShowCreatePost] = useState(false)
  const [showCreateStory, setShowCreateStory] = useState(false)
  const [feedType, setFeedType] = useState<'for-you' | 'following'>('for-you')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'trending' | 'popular'>('recent')
  const [showFilters, setShowFilters] = useState(false)
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false)
  const [jobApplicationDialog, setJobApplicationDialog] = useState<{ isOpen: boolean; jobPost: any | null }>({ isOpen: false, jobPost: null })
  const [profilePreview, setProfilePreview] = useState<{ isOpen: boolean; userId: string | null }>({ isOpen: false, userId: null })
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [feedLoadTimedOut, setFeedLoadTimedOut] = useState(false)
  const [pullStartY, setPullStartY] = useState(0)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [showDepositDialog, setShowDepositDialog] = useState(false)
  const [showEscrowSearch, setShowEscrowSearch] = useState(false)
  const [showNCConverter, setShowNCConverter] = useState(false)
  const [showRatingDialog, setShowRatingDialog] = useState(false)

  // Keep a slow or stalled feed request from trapping the entire page on a
  // skeleton. The feed can continue resolving in the background.
  useEffect(() => {
    if (!user || !loading) {
      setFeedLoadTimedOut(false)
      return
    }
    const timer = window.setTimeout(() => setFeedLoadTimedOut(true), 12_000)
    return () => window.clearTimeout(timer)
  }, [user?.id, loading])

  // Check if user should see the platform rating prompt
  useEffect(() => {
    if (!user || !profile) return
    const p = profile as any

    // Quick localStorage gate — avoids any async work if already rated/skipped
    if (localStorage.getItem('platform_rated') === 'true') return

    const localSkip = localStorage.getItem('rating_skipped_at')
    if (localSkip) {
      const skippedAt = new Date(localSkip).getTime()
      if (Date.now() - skippedAt < 30 * 24 * 60 * 60 * 1000) return
    }

    // Check DB to see if user already submitted a rating
    const checkRating = async () => {
      try {
        const { data } = await supabase
          .from('platform_ratings' as any)
          .select('id')
          .eq('user_id', user.id)
          .limit(1) as any
        if (data && data.length > 0) {
          localStorage.setItem('platform_rated', 'true')
          return
        }
      } catch {
        // If table doesn't exist or query fails, skip silently
      }

      // Show if user has some activity
      const hasActivity = (p.completed_jobs_count > 0) || (p.total_earnings > 0) || (p.wallet_balance > 0)
      if (hasActivity) {
        const timer = setTimeout(() => setShowRatingDialog(true), 3000)
        return () => clearTimeout(timer)
      }
    }
    checkRating()
  }, [user, profile])


  // Check for onboarding
  useEffect(() => {
    if (profile && user) {
      const p = profile as any
      // Show guided setup to recent signups even when auth metadata supplied a name.
      // Legacy accounts get a non-blocking completion prompt instead of a surprise modal.
      const createdAt = p.created_at ? new Date(p.created_at).getTime() : 0
      const isRecentSignup = createdAt > 0 && Date.now() - createdAt < 14 * 24 * 60 * 60 * 1000
      if (p.onboarding_completed === false && isRecentSignup) setShowOnboarding(true)
    }
  }, [profile, user])

  const handleOnboardingComplete = () => {
    setShowOnboarding(false)
    refreshFeed()
  }

  const handleOnboardingSkip = async () => {
    if (user) {
      await supabase
        .from('profiles')
        .update({ onboarding_completed: true })
        .eq('user_id', user.id)
    }
    setShowOnboarding(false)
  }

  const feedSuggestions = [
    "How do I create an engaging post?",
    "What type of content gets more likes?",
    "How can I use hashtags effectively?",
    "How do I connect with other professionals?",
    "What are the best practices for job posts?"
  ]

  const handleAskAI = (question: string) => {
    // This would trigger the main AI assistant with the specific question
    setAiAssistantOpen(true)
  }


  const postCategories = [
    { id: 'all', label: 'All Posts', icon: FileText },
    { id: 'job', label: 'Jobs', icon: Briefcase },
    { id: 'achievement', label: 'Achievements', icon: Award },
    { id: 'event', label: 'Events', icon: Calendar },
    { id: 'poll', label: 'Polls', icon: Vote },
    { id: 'status', label: 'Updates', icon: MessageCircle }
  ]

  const trendingHashtags = ['#NaijaLancers', '#Freelance', '#Jobs', '#Tech', '#Design', '#Remote']

  const filteredAndSortedPosts = React.useMemo(() => {
    let filtered = posts

    // Apply hashtag / keyword filters selected from the trending sidebar.
    const query = searchQuery.trim().toLowerCase()
    if (query) {
      const normalizedQuery = query.startsWith('#') ? query : query
      filtered = filtered.filter(post => {
        const content = (post.content || '').toLowerCase()
        const title = (post.title || '').toLowerCase()
        return content.includes(normalizedQuery) || title.includes(normalizedQuery)
      })
    }

    // Filter by category
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(post => post.content_type === selectedCategory)
    }
    
    // Sort posts
    switch (sortBy) {
      case 'trending':
        filtered = [...filtered].sort((a, b) => {
          const aEngagement = (a.likes_count + a.comments_count + a.shares_count)
          const bEngagement = (b.likes_count + b.comments_count + b.shares_count)
          return bEngagement - aEngagement
        })
        break
      case 'popular':
        filtered = [...filtered].sort((a, b) => (b.views_count || 0) - (a.views_count || 0))
        break
      default: // recent
        filtered = [...filtered].sort((a, b) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
    }
    
    return filtered
  }, [posts, selectedCategory, sortBy, searchQuery])

  const handleCreateStory = () => {
    setShowCreateStory(true)
  }

  const handleStoryCreated = () => {
    // Refresh feed when a new story is created
    refreshFeed()
  }

  const handleJobApply = (jobPost: any) => {
    setJobApplicationDialog({ isOpen: true, jobPost })
  }

  const handleProfileClick = (userId: string) => {
    setProfilePreview({ isOpen: true, userId })
  }

  // Pull to refresh handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    setPullStartY(e.touches[0].clientY)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    const currentY = e.touches[0].clientY
    const pullDistance = currentY - pullStartY
    
    if (pullDistance > 100 && window.scrollY === 0 && !isRefreshing) {
      handleRefresh()
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await refreshFeed()
    setTimeout(() => setIsRefreshing(false), 500)
  }

  const handleReact = (postId: string, reactionType: string) => {
    toggleLike(postId)
  }

  const handleRemoveReaction = (postId: string) => {
    toggleLike(postId)
  }

  // ✅ NEW: MiniPay users see content IMMEDIATELY - no blocking at all
  // Wallet connection happens in background, protected actions trigger auth when needed
  // This eliminates the "Setting up your account..." infinite loop

  // Show skeleton only when auth is ready AND feed is actually fetching
  // Never show skeleton indefinitely when auth hasn't resolved
  if (authLoading || (loading && user && !feedLoadTimedOut)) {
    return <FeedSkeleton />
  }

  return (
    <>
    <ResponsiveLayout className="pb-20 pt-12">
      {/* Pull to Refresh Indicator */}
      {isRefreshing && (
        <div className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50 bg-primary text-primary-foreground px-6 py-3 rounded-full shadow-lg flex items-center gap-2 animate-in slide-in-from-top">
          <RefreshCw className="h-5 w-5 animate-spin" />
          <span className="text-base font-medium">Refreshing...</span>
        </div>
      )}
      
      <div 
        className="flex"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
      >
      {/* Main Content */}
        <div className="mx-auto w-full max-w-6xl flex-1">
          {/* Header - Fixed at Top */}
          <header className="sticky top-0 z-20 border-b border-border/60 bg-background/90 px-4 py-3 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <Logo />
              <div className="flex-1 max-w-md hidden sm:block">
                <UnifiedSearchBar />
              </div>
              <div className="flex items-center gap-1">
                <NCConverter />
                <NotificationBell />
                
                {/* Profile Menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-10 w-10">
                      <MoreVertical className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    {!isComplete && (
                      <DropdownMenuItem onClick={() => navigate('/profile')} className="bg-orange-50 dark:bg-orange-950 py-3">
                        <User className="mr-3 h-5 w-5 text-orange-600" />
                        <div className="flex-1">
                          <div className="font-medium text-orange-600">Complete Profile</div>
                          <div className="text-sm text-orange-600/70">{missingFields.length} fields missing</div>
                        </div>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => navigate('/profile')} className="py-3">
                      <User className="mr-3 h-5 w-5" />
                      <span className="text-base">My Profile</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/settings')} className="py-3">
                      <Settings className="mr-3 h-5 w-5" />
                      <span className="text-base">Settings</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/earn')} className="py-3">
                      <Wallet className="mr-3 h-5 w-5" />
                      <span className="text-base">Wallet & Earnings</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            {/* Mobile Search */}
            <div className="mt-3 sm:hidden">
              <UnifiedSearchBar />
            </div>
          </header>


          {/* Stories Section */}
          <StoriesSection
            stories={stories}
            onCreateStory={handleCreateStory}
            onViewStory={viewStory}
            currentUserId={user?.id}
          />

          {/* Welcome panel: the Feed now opens as a workspace, not a stack of unrelated cards. */}
          <section className="mx-4 mt-5 mb-4 overflow-hidden rounded-[26px] bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-700 p-5 text-white shadow-lg sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-50">Your NaijaLancers workspace</span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Welcome back, {profile?.full_name?.split(' ')[0] || 'there'}.</h1>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-emerald-50/85 sm:text-base">
                  {isClient && isFreelancer
                    ? 'Discover opportunities, find trusted experts and keep your work moving.'
                    : isClient
                      ? 'Find skilled professionals, manage your hiring and keep every project moving.'
                      : 'Discover new work, showcase your skills and grow your professional network.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {isFreelancer && <button onClick={() => navigate('/jobs?tab=jobs')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 shadow-sm transition hover:bg-emerald-50"><Briefcase className="h-4 w-4" /> Find work</button>}
                {isClient && <button onClick={() => navigate('/experts')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 shadow-sm transition hover:bg-emerald-50"><Users className="h-4 w-4" /> Find experts</button>}
                {!isClient && <button onClick={() => navigate('/post-gig')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"><Plus className="h-4 w-4" /> Create a gig</button>}
              </div>
            </div>
          </section>

          {/* Frequently used destinations stay visible without crowding the Feed. */}
          <section aria-label="Quick actions" className="mx-4 mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button onClick={() => navigate('/wallet')} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><Wallet className="h-5 w-5" /></span>
              <span className="min-w-0"><span className="block text-sm font-semibold">My Wallet</span><span className="block text-[11px] text-muted-foreground">Balance & payments</span></span>
            </button>
            {isFreelancer && <button onClick={() => navigate('/post-gig')} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><Plus className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-sm font-semibold">Create a Gig</span><span className="block text-[11px] text-muted-foreground">Offer a service</span></span></button>}
            {isClient && <button onClick={() => navigate('/post-job')} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><Plus className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-sm font-semibold">Post a Job</span><span className="block text-[11px] text-muted-foreground">Start hiring</span></span></button>}
            {isClient && <button onClick={() => navigate('/payments')} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600"><Award className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-sm font-semibold">SafePay</span><span className="block text-[11px] text-muted-foreground">Protected payments</span></span></button>}
            {!isClient && <button onClick={() => navigate('/experts')} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><Users className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-sm font-semibold">Explore Experts</span><span className="block text-[11px] text-muted-foreground">Meet the community</span></span></button>}
          </section>

          {/* Create Post Bar */}
          <CreatePostBar
            profilePictureUrl={profile?.profile_picture_url}
            fullName={profile?.full_name}
            onCreatePost={() => setShowCreatePost(true)}
          />

          {!isComplete && (
            <div className="mx-4 mt-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-foreground">
                    {isClient ? 'Finish setting up your hiring profile' : 'Help clients trust and find you'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add the missing details so clients can contact you and understand what you offer.
                  </p>
                  <p className="mt-2 text-xs font-medium text-primary">{missingFields.length} profile details still needed</p>
                </div>
                <BrandButton size="sm" onClick={() => navigate('/profile?edit=true')} className="shrink-0">
                  Finish profile
                </BrandButton>
              </div>
            </div>
          )}

          {/* AI freelancer finder entry point */}
          <AIHireBanner />

          {searchQuery.trim() && (
            <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
              <span className="min-w-0 truncate text-sm">Showing posts matching <strong>{searchQuery}</strong></span>
              <Button variant="ghost" size="sm" onClick={() => setSearchQuery('')} className="shrink-0">Clear filter</Button>
            </div>
          )}

          {/* Feed Toggle */}
          <div className="bg-card border-b border-border">
            <div className="flex">
              <button
                onClick={() => setFeedType('for-you')}
                className={`flex-1 py-3 text-sm font-medium transition-all border-b-2 ${
                  feedType === 'for-you' 
                    ? 'border-primary text-primary' 
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                For You
              </button>
              <button
                onClick={() => setFeedType('following')}
                className={`flex-1 py-3 text-sm font-medium transition-all border-b-2 ${
                  feedType === 'following' 
                    ? 'border-primary text-primary' 
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                Discover
              </button>
            </div>
          </div>

          <Suspense fallback={null}>
            <div className="px-4 py-3">
              <SmartJobRecommendations maxItems={5} showGigs={true} />
            </div>
          </Suspense>

          {/* Banner Ad - Top of Feed */}
          <div className="px-4 py-3">
            <BannerAd />
          </div>

          {/* Main Feed */}
          {feedType === 'for-you' ? (
            <div className="divide-y divide-border">
              {filteredAndSortedPosts.length === 0 ? (
                <div className="py-20 text-center px-6">
                  <div className="w-20 h-20 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center">
                    <FileText className="h-10 w-10 text-primary/60" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2">
                    {feedLoadTimedOut ? 'Your feed is taking longer than expected' : 'No posts to show'}
                  </h3>
                  <p className="text-muted-foreground text-sm mb-6 max-w-[260px] mx-auto">
                    {feedLoadTimedOut
                      ? 'Your account is still active. You can retry while the feed finishes loading.'
                      : selectedCategory !== 'all'
                        ? `No ${selectedCategory} posts found. Try a different filter.`
                        : 'Your feed is empty. Start by sharing something or connecting with others!'}
                  </p>
                  {feedLoadTimedOut ? (
                    <BrandButton onClick={handleRefresh} className="px-6">
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Retry Feed
                    </BrandButton>
                  ) : (
                    <BrandButton onClick={() => setShowCreatePost(true)} className="px-6">
                      <Plus className="h-4 w-4 mr-2" />
                      Create a Post
                    </BrandButton>
                  )}
                </div>
              ) : (
                <>
                  {filteredAndSortedPosts.map((post, index) => (
                    <React.Fragment key={post.id}>
                      <LinkedInPostCard
                        post={post as any}
                        onReact={handleReact}
                        onRemoveReaction={handleRemoveReaction}
                        onComment={addComment}
                        onJobApply={handleJobApply}
                        onProfileClick={handleProfileClick}
                        currentUserId={user?.id}
                      />
                      {(index + 1) % 4 === 0 && feedJobs[Math.floor(index / 4) % Math.max(feedJobs.length, 1)] && (
                        <FeedJobCard job={feedJobs[Math.floor(index / 4) % feedJobs.length]} />
                      )}
                      {/* Show in-feed ad after every 5 posts */}
                      {(index + 1) % 5 === 0 && (
                        <div className="p-4 bg-muted/20">
                          <FeedAd index={Math.floor(index / 5)} />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                  <div className="py-10 text-center bg-gradient-to-b from-transparent to-muted/20">
                    <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-primary/10 flex items-center justify-center">
                      <RefreshCw className="h-5 w-5 text-primary/50" />
                    </div>
                    <span className="text-sm font-medium text-muted-foreground">You're all caught up! ✨</span>
                    <p className="text-xs text-muted-foreground/60 mt-1">Check back later for new posts</p>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Suspense fallback={<div className="p-8 text-center text-muted-foreground">Loading suggestions...</div>}>
              <div className="p-4">
                <SuggestionsTab />
              </div>
            </Suspense>
          )}
        </div>

        {/* Trending Sidebar - Hidden on smaller screens */}
        <div className="hidden xl:block xl:w-80 xl:ml-6">
          <div className="sticky top-24 px-6">
            <Suspense fallback={null}>
              <TrendingSection 
                onHashtagClick={(hashtag) => {
                  setSearchQuery(hashtag)
                  setSelectedCategory('all')
                  setFeedType('for-you')
                }}
                onCategoryFilter={(category) => {
                  setSelectedCategory(category)
                  setSearchQuery('')
                  setFeedType('for-you')
                }}
              />
            </Suspense>
          </div>
        </div>
      </div>

      {/* Create Post Dialog */}
      <EnhancedCreatePostDialog
        isOpen={showCreatePost}
        onClose={() => setShowCreatePost(false)}
        onCreatePost={(content, contentType, visibility, title, mediaUrls) => {
          return createPost(content, contentType, visibility, title, mediaUrls)
        }}
        userProfile={profile}
      />

      {/* Create Story Dialog */}
      <CreateStoryDialog
        isOpen={showCreateStory}
        onClose={() => setShowCreateStory(false)}
        onStoryCreated={handleStoryCreated}
      />

      <Suspense fallback={null}>
        {/* Job Application Dialog */}
        <JobApplicationDialog
          isOpen={jobApplicationDialog.isOpen}
          onClose={() => setJobApplicationDialog({ isOpen: false, jobPost: null })}
          jobPost={jobApplicationDialog.jobPost}
        />

        {/* Profile Preview Dialog */}
        <ProfilePreview
          isOpen={profilePreview.isOpen}
          onClose={() => setProfilePreview({ isOpen: false, userId: null })}
          profileId={profilePreview.userId || ''}
        />

        {/* Crypto Deposit Dialog */}
        <DepositDialog open={showDepositDialog} onOpenChange={setShowDepositDialog} />
        <EscrowSearchDialog open={showEscrowSearch} onOpenChange={setShowEscrowSearch} />
        <NCConverterDialog open={showNCConverter} onClose={() => setShowNCConverter(false)} />
      </Suspense>

      <BottomNavBar />
    </ResponsiveLayout>
      
      {/* Profile Completion Dialog */}
      <ProfileCompletionDialog 
        isOpen={shouldShowDialog}
        missingFields={missingFields}
        onDismiss={() => {}}
      />

      <Suspense fallback={null}>
        {/* Quick Onboarding for new users */}
        <QuickOnboarding
          open={showOnboarding}
          onOpenChange={setShowOnboarding}
          onComplete={handleOnboardingComplete}
        />

        {/* User Mode Prompt for existing users without mode set */}
        <UserModePrompt />

        {/* Platform Rating Dialog */}
        <PlatformRatingDialog 
          open={showRatingDialog} 
          onOpenChange={setShowRatingDialog} 
        />
      </Suspense>

    </>
  )
}

export default MainFeed