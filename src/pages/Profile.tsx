import React, { useState, useEffect, useCallback } from 'react'
import { Camera, Wallet, MoreVertical, Edit, Share, Settings, LogOut, Plus, ArrowLeft, Users, Phone, Mail, Award, Star, MapPin, Briefcase, UserPlus, Crown, Sparkles, MessageCircle } from 'lucide-react'
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom'
import { BottomNavBar } from '@/components/BottomNavBar'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { useProfile } from '@/hooks/useProfile'
import { useAuth } from '@/hooks/useAuth'
import { useFileUpload } from '@/hooks/useFileUpload'
import { useConnections } from '@/hooks/useConnections'
import { useProfileCompletion } from '@/hooks/useProfileCompletion'
import { useExpertRatings } from '@/hooks/useExpertRatings'
import { supabase } from '@/integrations/supabase/client'
import ImageViewer from '@/components/ImageViewer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { BrandInput } from '@/components/ui/brand-input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import PortfolioSection from '@/components/PortfolioSection'
import SkillsSection from '@/components/SkillsSection'
import { CertificatesEditor } from '@/components/profile/CertificatesEditor'
import { SavedPostsSection } from '@/components/SavedPostsSection'
import { StarRating } from '@/components/ui/star-rating'
import { RatingDialog } from '@/components/ui/rating-dialog'
import { RatingBreakdown } from '@/components/ui/rating-breakdown'
import TelegramConnectCard from '@/components/TelegramConnectCard'
import { UserBadges } from '@/components/UserBadges'
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner'
import { TrustScoreCard } from '@/components/TrustScoreDisplay'
import { useDynamicTrustScore } from '@/hooks/useDynamicTrustScore'
import { PremiumSubscriptionDialog } from '@/components/PremiumSubscriptionDialog'
import { ContactButtons } from '@/components/ContactButtons'
import { ProfileVideoIntro } from '@/components/premium/ProfileVideoIntro'
import { PortfolioVideos } from '@/components/premium/PortfolioVideos'
import { PremiumFeatureGate } from '@/components/premium/PremiumFeatureGate'
import { ProfileVisitorsCard } from '@/components/dashboard/ProfileVisitorsCard'
import { trackProfileView } from '@/lib/profileViewTracker'
import { AIWritingAssistant } from '@/components/AIWritingAssistant'
import { ProfileActivityFeed } from '@/components/ProfileActivityFeed'
import { WorkedWithSection } from '@/components/WorkedWithSection'

const Profile = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { userId } = useParams() // Get userId from URL params
  const { profile: currentUserProfile, loading: currentUserLoading, updateProfile, refetch: refetchProfile } = useProfile()
  const { user } = useAuth()
  const { signOut } = useAuth()
  const { toast } = useToast()
  const { uploadFile, uploadProgress } = useFileUpload()
  const location = useLocation()
  const { connectionRequests, respondToConnectionRequest, fetchConnectionRequests, sendConnectionRequest, checkConnection } = useConnections()
  const { isComplete, missingFields } = useProfileCompletion()
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  
  const [viewedUserProfile, setViewedUserProfile] = useState<any>(null)
  const [viewedUserContacts, setViewedUserContacts] = useState<any>(null)
  const [viewedUserLoading, setViewedUserLoading] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false)
  const [postsCount, setPostsCount] = useState(0)
  const [premiumDialogOpen, setPremiumDialogOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    full_name: '',
    bio: '',
    profession: '',
    phone_number: '',
    whatsapp_number: '',
    facebook_url: '',
    google_meet_link: '',
    sms_job_alerts: false
  })

  // Determine which profile to show
  const isOwnProfile = !userId || userId === user?.id
  const profile = isOwnProfile ? currentUserProfile : viewedUserProfile
  const loading = isOwnProfile ? currentUserLoading : viewedUserLoading
  const dynamicTrustScore = useDynamicTrustScore(profile as any)
  const isViewerPremium = Boolean(
    currentUserProfile?.is_premium &&
      (!currentUserProfile?.premium_expires_at ||
        new Date(currentUserProfile.premium_expires_at).getTime() > Date.now())
  )
  const visiblePhoneNumber = isOwnProfile ? currentUserProfile?.phone_number : viewedUserContacts?.phone_number
  const visibleWhatsAppNumber = isOwnProfile ? currentUserProfile?.whatsapp_number : viewedUserContacts?.whatsapp_number
  const visibleGoogleMeetLink = isOwnProfile ? currentUserProfile?.google_meet_link : viewedUserContacts?.google_meet_link
  const visibleFacebookUrl = isOwnProfile ? currentUserProfile?.facebook_url : viewedUserContacts?.facebook_url
  const visibleEmail = isOwnProfile ? userEmail : null

  // Expert ratings hook
  const { ratings, loading: ratingsLoading, hasRated, submitRating, updateRating, deleteRating, refetch: refetchRatings } = useExpertRatings(userId || user?.id)

  // Fetch user email for own profile
  useEffect(() => {
    const fetchUserEmail = async () => {
      if (isOwnProfile && user) {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        setUserEmail(authUser?.email || null)
      }
    }
    fetchUserEmail()
  }, [isOwnProfile, user])

  // Fetch posts count (head-only, cheap)
  useEffect(() => {
    if (!profile?.user_id) return
    let cancelled = false
    const fetchPostsCount = async () => {
      const { count } = await supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.user_id)
      if (!cancelled) setPostsCount(count || 0)
    }
    fetchPostsCount()
    return () => { cancelled = true }
  }, [profile?.user_id])


  // Public profile data and private contact data use separate, permission-checked RPCs.
  useEffect(() => {
    let cancelled = false
    const fetchOtherUserProfile = async () => {
      if (!userId || userId === user?.id) {
        setViewedUserProfile(null)
        setViewedUserContacts(null)
        setIsConnected(false)
        setViewedUserLoading(false)
        return
      }

      setViewedUserLoading(true)
      setViewedUserProfile(null)
      setIsConnected(false)
      setViewedUserContacts(null)
      try {
        const { data: publicRows, error } = await supabase.rpc('get_public_profile_by_id', {
          _user_id: userId,
        })
        if (error) throw error
        const publicProfile = Array.isArray(publicRows) ? publicRows[0] : null
        if (!publicProfile) throw new Error('Profile not found')
        if (cancelled) return
        setViewedUserProfile(publicProfile)

        const connected = await checkConnection(userId)
        if (cancelled) return
        setIsConnected(connected)

        // The RPC independently verifies the caller's active Premium status and
        // connection relationship before returning any contact fields.
        if (connected && isViewerPremium) {
          const { data: contactRows, error: contactError } = await supabase.rpc('get_profile_contact_details', {
            _target_user_id: userId,
          })
          if (contactError) {
            console.warn('Could not load authorized profile contact details:', contactError.message)
          } else if (!cancelled) {
            setViewedUserContacts(Array.isArray(contactRows) ? contactRows[0] ?? null : null)
          }
        }

        trackProfileView(userId)
      } catch (error: any) {
        if (!cancelled) {
          console.error('Error fetching profile:', error)
          toast({
            title: "Error",
            description: "Failed to load profile",
            variant: "destructive"
          })
        }
      } finally {
        if (!cancelled) setViewedUserLoading(false)
      }
    }

    void fetchOtherUserProfile()
    return () => { cancelled = true }
  }, [userId, user?.id, isViewerPremium])

  // Connection requests are only relevant on the signed-in user's own profile.
  useEffect(() => {
    if (isOwnProfile) fetchConnectionRequests()
  }, [isOwnProfile, user?.id])

  // Auto-open the editor once, then consume ?edit=true so profile refreshes
  // after saving cannot unexpectedly reopen the dialog.
  useEffect(() => {
    if (searchParams.get('edit') === 'true' && profile && !isEditDialogOpen) {
      handleEditProfile()
      const nextSearchParams = new URLSearchParams(searchParams)
      nextSearchParams.delete('edit')
      setSearchParams(nextSearchParams, { replace: true })
    }
  }, [searchParams, profile, isEditDialogOpen, setSearchParams])

  // Realtime: only react to connections involving THIS user, debounced
  useEffect(() => {
    if (!user?.id || !isOwnProfile) return

    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const channel = supabase
      .channel(`profile-connections-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'connections',
          filter: `user1_id=eq.${user.id}`,
        },
        () => {
          if (debounceTimer) clearTimeout(debounceTimer)
          debounceTimer = setTimeout(async () => {
            // Refresh the canonical own-profile state/cache, not the public-profile state.
            await refetchProfile()
          }, 1500)
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'connections',
          filter: `user2_id=eq.${user.id}`,
        },
        () => {
          if (debounceTimer) clearTimeout(debounceTimer)
          debounceTimer = setTimeout(async () => {
            // Refresh the canonical own-profile state/cache, not the public-profile state.
            await refetchProfile()
          }, 1500)
        }
      )
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [user?.id, isOwnProfile])


  const handleConnectUser = async () => {
    if (userId) {
      await sendConnectionRequest(userId)
      const connected = await checkConnection(userId)
      setIsConnected(connected)
      // Refresh the curated public profile and, when authorized, its contact details.
      const { data: publicRows, error } = await supabase.rpc('get_public_profile_by_id', {
        _user_id: userId,
      })
      if (!error && Array.isArray(publicRows) && publicRows[0]) {
        setViewedUserProfile(publicRows[0])
      }
      if (connected && isViewerPremium) {
        const { data: contactRows, error: contactError } = await supabase.rpc('get_profile_contact_details', {
          _target_user_id: userId,
        })
        if (!contactError) setViewedUserContacts(Array.isArray(contactRows) ? contactRows[0] ?? null : null)
      } else {
        setViewedUserContacts(null)
      }
    }
  }


  const handleEditProfile = () => {
    if (profile) {
      setEditForm({
        full_name: profile.full_name || '',
        bio: profile.bio || '',
        profession: profile.profession || '',
        phone_number: profile.phone_number || '',
        whatsapp_number: (profile as any).whatsapp_number || '',
        facebook_url: (profile as any).facebook_url || '',
        google_meet_link: (profile as any).google_meet_link || '',
        sms_job_alerts: (profile as any).sms_job_alerts || false
      })
    }
    setIsEditDialogOpen(true)
  }

  const handleSaveProfile = async () => {
    const result = await updateProfile(editForm)
    if (result?.success) {
      setIsEditDialogOpen(false)
      const returnTo = (location.state as { returnTo?: unknown } | null)?.returnTo
      if (typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
        navigate(returnTo, { replace: true })
      }
    }
  }

  const handleShare = async () => {
    const profileUrl = profile?.username
      ? `${window.location.origin}/u/${profile.username}`
      : `${window.location.origin}/profile/${profile?.user_id}`
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${profile?.full_name || 'User'}'s NaijaLancers Profile`,
          text: `Check out my profile on NaijaLancers`,
          url: profileUrl
        })
      } catch (error) {
        // Share cancelled by user
      }
    } else {
      // Fallback - copy to clipboard
      await navigator.clipboard.writeText(profileUrl)
      toast({
        title: "Link Copied",
        description: "Profile link copied to clipboard"
      })
    }
  }

  const handleProfilePictureUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `avatar.${fileExt}`
      
      const { url, error } = await uploadFile(file, 'profiles', fileName, { upsert: true })
      
      if (error || !url) {
        throw new Error(error || 'Upload failed')
      }

      // Update profile with new picture URL
      await updateProfile({ profile_picture_url: url })
    } catch (error: any) {
      toast({
        title: "Upload Failed",
        description: error.message || "Failed to upload profile picture",
        variant: "destructive"
      })
    }
  }

  const handleLogout = async () => {
    await signOut()
  }

  const handleContactPhone = () => {
    const phoneNumber = "08167140857"
    const whatsappUrl = `https://wa.me/234${phoneNumber.slice(1)}` // Convert to international format
    window.open(whatsappUrl, '_blank')
  }

  const handleContactEmail = () => {
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=support@naijalancers.name.ng&su=Contact%20NaijaLancers&body=Hello%20NaijaLancers%20Team,%0D%0A%0D%0A`
    window.open(gmailUrl, '_blank')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-text-secondary">Loading profile...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      
      {/* Header */}
      <header className="bg-background border-b border-border px-6 py-5 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm bg-background/95">
        <button onClick={() => navigate('/feed')} className="p-2 hover:bg-accent rounded-full transition-colors">
          <ArrowLeft className="h-6 w-6 text-muted-foreground" />
        </button>
        <Logo />
        <div className="w-10" /> {/* Spacer */}
      </header>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Email Verification Banner for own profile */}
        {isOwnProfile && !(profile as any)?.email_verified && (
          <EmailVerificationBanner 
            email={userEmail || undefined}
            isVerified={(profile as any)?.email_verified}
            className="mb-4"
          />
        )}
        
        {/* Professional Profile Card - LinkedIn Style */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden mb-6 shadow-sm">
          {/* Cover/Banner Area */}
          <div className="h-24 bg-gradient-to-r from-primary/20 via-primary/10 to-primary/5" />
          
          {/* Profile Info Section */}
          <div className="px-6 pb-6">
            {/* Avatar - Overlapping the banner */}
            <div className="flex items-end justify-between -mt-12 mb-4">
              <div className="relative">
                <button
                  onClick={() => profile?.profile_picture_url && setIsImageViewerOpen(true)}
                  className={`w-24 h-24 rounded-full p-1 transition-all ${
                    profile?.profile_picture_url 
                      ? 'bg-gradient-to-r from-primary via-primary/80 to-primary hover:scale-105' 
                      : 'bg-muted'
                  }`}
                >
                  <Avatar className="w-full h-full border-4 border-card">
                    <AvatarImage 
                      src={profile?.profile_picture_url} 
                      alt={profile?.full_name || 'Profile'}
                      className="object-cover"
                    />
                    <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                      {profile?.full_name?.charAt(0) || 'U'}
                    </AvatarFallback>
                  </Avatar>
                </button>
                
                {isOwnProfile && (
                  <label className="absolute bottom-0 right-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center text-primary-foreground cursor-pointer hover:bg-primary/90 transition-colors shadow-md border-2 border-card z-10">
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleProfilePictureUpload}
                    />
                    <Camera className="h-4 w-4" />
                  </label>
                )}
              </div>
              
              {/* Action Buttons */}
              <div className="flex gap-2 mt-14">
                {isOwnProfile ? (
                  <>
                    <Button variant="outline" size="sm" onClick={handleEditProfile}>
                      <Edit className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-9 w-9">
                          <MoreVertical className="h-5 w-5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem onClick={() => navigate('/earn')} className="py-2.5">
                          <Wallet className="mr-2 h-4 w-4" />
                          Wallet & Transactions
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleShare} className="py-2.5">
                          <Share className="mr-2 h-4 w-4" />
                          Share Profile
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate('/settings')} className="py-2.5">
                          <Settings className="mr-2 h-4 w-4" />
                          Settings
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive py-2.5">
                          <LogOut className="mr-2 h-4 w-4" />
                          Log Out
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                ) : (
                  <>
                    {!isConnected ? (
                      <Button onClick={handleConnectUser} size="sm">
                        <UserPlus className="h-4 w-4 mr-1" />
                        Connect
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" disabled>
                        <Users className="h-4 w-4 mr-1" />
                        Connected
                      </Button>
                    )}
                    <Button onClick={() => navigate(`/chat/${userId}`)} size="sm" variant="outline">
                      <MessageCircle className="h-4 w-4 mr-1" />
                      Message
                    </Button>
                  </>
                )}
              </div>
            </div>
            
            {/* Name & Title */}
            <div className="mb-4">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h1 className="text-xl font-bold text-foreground">
                  {profile?.full_name || 'Add your name'}
                </h1>
                <UserBadges 
                  badges={{
                    isExpert: profile?.is_expert,
                    emailVerified: (profile as any)?.email_verified,
                    phoneVerified: (profile as any)?.phone_verified,
                    faceVerified: (profile as any)?.face_verified,
                    averageRating: profile?.average_rating,
                    ratingCount: profile?.rating_count,
                    avgResponseTimeSeconds: (profile as any)?.avg_response_time_seconds
                  }}
                  size="sm"
                />
              </div>
              
              <p className="text-muted-foreground text-base">
                {profile?.profession || 'Add your profession'}
              </p>
              
              {/* Location & Status Badges */}
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                {(profile?.state_name || profile?.lga_name) && (
                  <span className="text-sm text-muted-foreground flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {profile.lga_name}{profile.state_name && `, ${profile.state_name}`}
                  </span>
                )}
                {profile?.is_expert && (
                  <Badge variant="secondary" className="text-xs">
                    <Award className="h-3 w-3 mr-1" />
                    Expert
                  </Badge>
                )}
                {profile?.is_premium && (
                  <Badge className="bg-gradient-to-r from-yellow-500/20 to-amber-500/20 text-yellow-600 dark:text-yellow-400 border-yellow-500/30 text-xs">
                    <Crown className="h-3 w-3 mr-1" />
                    Premium
                  </Badge>
                )}
              </div>
            </div>
            
            {/* Bio */}
            {profile?.bio && (
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                {profile.bio}
              </p>
            )}
            
            {/* Stats Row */}
            <div className="flex items-center gap-6 pt-4 border-t border-border">
              <button 
                onClick={() => navigate('/connections')}
                className="text-center hover:text-primary transition-colors"
              >
                <span className="text-lg font-bold text-foreground">{profile?.connections_count || 0}</span>
                <span className="text-sm text-muted-foreground ml-1">connections</span>
              </button>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground flex items-center gap-1">
                  <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                  {profile?.average_rating ? profile.average_rating.toFixed(1) : '0.0'}
                </span>
                <span className="text-sm text-muted-foreground">({profile?.rating_count || 0})</span>
              </div>
              {isOwnProfile && (
                <>
                  <div className="text-center">
                    <span className="text-lg font-bold text-primary">NC {profile?.wallet_balance?.toFixed(0) || '0'}</span>
                    <span className="text-sm text-muted-foreground ml-1">balance</span>
                  </div>
                  <div className="text-center">
                    <span className="text-lg font-bold text-foreground">{postsCount}</span>
                    <span className="text-sm text-muted-foreground ml-1">posts</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Tabs Section */}
        <Tabs defaultValue="activity" className="w-full">
          <TabsList className="grid w-full grid-cols-5 h-12 p-1 bg-card border border-border rounded-xl mb-4">
            <TabsTrigger value="activity" className="text-sm">Activity</TabsTrigger>
            <TabsTrigger value="overview" className="text-sm">Overview</TabsTrigger>
            {isOwnProfile && <TabsTrigger value="saved" className="text-sm">Saved</TabsTrigger>}
            <TabsTrigger value="skills" className="text-sm">Skills</TabsTrigger>
            <TabsTrigger value="portfolio" className="text-sm">Portfolio</TabsTrigger>
            {!isOwnProfile && <TabsTrigger value="reviews" className="text-sm">Reviews</TabsTrigger>}
          </TabsList>
          
          <TabsContent value="activity" className="space-y-4">
            {/* Worked With shown on default tab so reputation is visible without tab switching */}
            {profile?.user_id && (
              <WorkedWithSection userId={profile.user_id} isOwnProfile={isOwnProfile} />
            )}
            <ProfileActivityFeed 
              userId={profile?.user_id || ''}
              fullName={profile?.full_name || 'User'}
              profilePicture={profile?.profile_picture_url}
              profession={profile?.profession}
            />
          </TabsContent>
          
          <TabsContent value="overview" className="space-y-6">
            {/* Trust Score Card - dynamic score includes identity verification + risk */}
            {profile && (
              <TrustScoreCard
                trustScore={dynamicTrustScore}
                showBreakdown={isOwnProfile}
              />
            )}

            {/* Worked With - completed collaborations */}
            {profile?.user_id && (
              <WorkedWithSection userId={profile.user_id} isOwnProfile={isOwnProfile} />
            )}
            
            {/* Connection Requests Section - Only show on own profile */}
            {isOwnProfile && connectionRequests.filter(req => req.requested_id === profile?.user_id && req.status === 'pending').length > 0 && (
              <Card className="border-border">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-3 text-xl">
                    <UserPlus className="h-6 w-6 text-primary" />
                    Connection Requests
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {connectionRequests
                    .filter(req => req.requested_id === profile?.user_id && req.status === 'pending')
                    .map(request => (
                      <div key={request.id} className="flex items-center justify-between p-4 bg-muted/50 rounded-xl hover:bg-muted transition-colors">
                        <div className="flex items-center gap-4">
                          <Avatar className="h-12 w-12">
                            <AvatarImage src={request.requester_profile?.profile_picture_url} />
                            <AvatarFallback className="text-base">
                              {request.requester_profile?.full_name?.charAt(0) || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-base font-semibold text-foreground">
                              {request.requester_profile?.full_name || 'User'}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {request.requester_profile?.profession || 'Professional'}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-3">
                          <Button
                            size="default"
                            onClick={async () => {
                              await respondToConnectionRequest(request.id, true)
                              fetchConnectionRequests()
                            }}
                          >
                            Accept
                          </Button>
                          <Button
                            size="default"
                            variant="outline"
                            onClick={async () => {
                              await respondToConnectionRequest(request.id, false)
                              fetchConnectionRequests()
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                </CardContent>
              </Card>
            )}

            {/* Expert Verification Section moved to /experts page */}

            {/* Premium Subscription Card - Only for own profile */}
            {isOwnProfile && (
              <Card className="mb-4 border-yellow-500/30 bg-gradient-to-r from-yellow-500/5 to-amber-500/5">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Crown className="h-5 w-5 text-yellow-500" />
                    Premium Profile
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {profile?.is_premium && profile?.premium_expires_at ? (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        Your premium is active until{' '}
                        <span className="font-medium text-foreground">
                          {new Date(profile.premium_expires_at).toLocaleDateString()}
                        </span>
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPremiumDialogOpen(true)}
                        className="border-yellow-500/30 text-yellow-600 hover:bg-yellow-500/10"
                      >
                        Extend Subscription
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">
                        Get SMS & email notifications when clients message you. Only ₦2,000/month.
                      </p>
                      <Button
                        onClick={() => setPremiumDialogOpen(true)}
                        className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-black"
                      >
                        <Crown className="h-4 w-4 mr-2" />
                        Go Premium
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Contact Buttons - Free for all users, tracked for analytics */}
            {(visiblePhoneNumber || visibleWhatsAppNumber || visibleGoogleMeetLink || visibleFacebookUrl || visibleEmail) && (
              <Card className="mb-4">
                <CardContent className="pt-4">
                  <ContactButtons
                    userId={profile?.user_id || ''}
                    phoneNumber={visiblePhoneNumber}
                    email={visibleEmail}
                    whatsappNumber={visibleWhatsAppNumber}
                    googleMeetLink={visibleGoogleMeetLink}
                    facebookUrl={visibleFacebookUrl}
                    sourceContext="profile"
                  />
                </CardContent>
              </Card>
            )}

            {/* Premium Video Features */}
            {profile?.is_expert && (
              <div className="space-y-6">
                <ProfileVideoIntro
                  userId={profile.user_id}
                  videoUrl={(profile as any)?.intro_video_url}
                  thumbnailUrl={(profile as any)?.intro_video_thumbnail}
                  isOwner={isOwnProfile}
                  isPremium={!!profile?.is_premium}
                  onUpdate={refetchProfile}
                />
                
                <PortfolioVideos
                  userId={profile.user_id}
                  videos={((profile as any)?.portfolio_videos as any[]) || []}
                  isOwner={isOwnProfile}
                  isPremium={!!profile?.is_premium}
                  onUpdate={refetchProfile}
                />
              </div>
            )}

            {/* Professional Action Buttons - Only for own profile */}
            {isOwnProfile && (
              <>
                {/* Telegram Connection Card */}
                <TelegramConnectCard />
                
                <div className="grid grid-cols-2 gap-3 mb-6">
                  <BrandButton 
                    className="flex items-center justify-center gap-2" 
                    size="lg"
                    onClick={() => navigate(profile?.is_expert ? '/admin/dashboard' : '/expert-application')}
                  >
                    <Award className="h-4 w-4" />
                    {profile?.is_expert ? 'Admin Dashboard' : 'Apply Expert'}
                  </BrandButton>
                  
                  <BrandButton 
                    variant="outline"
                    className="flex items-center justify-center gap-2" 
                    size="lg"
                    onClick={() => navigate('/post-job')}
                  >
                    <Plus className="h-4 w-4" />
                    Post Job
                  </BrandButton>
                </div>
              </>
            )}

            {/* Contact Information - Owner sees their own; viewers must be premium AND connected to see another user's contact details */}
            {(isOwnProfile || (isConnected && isViewerPremium)) && (visiblePhoneNumber || visibleEmail) && (
              <Card className="mb-4">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Phone className="h-5 w-5" />
                    Contact Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {visiblePhoneNumber && (
                    <div className="flex items-center gap-3 p-3 bg-muted rounded-xl">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                        <Phone className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs text-text-secondary">Phone</p>
                        <p className="text-sm text-text-primary font-medium">{visiblePhoneNumber}</p>
                      </div>
                    </div>
                  )}
                  {visibleEmail && (
                    <div className="flex items-center gap-3 p-3 bg-muted rounded-xl">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                        <Mail className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs text-text-secondary">Email</p>
                        <p className="text-sm text-text-primary font-medium">
                          {visibleEmail}
                        </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Premium contact access requires both an active subscription and a connection. */}
            {!isOwnProfile && !currentUserLoading && !isViewerPremium && (
              <Card className="mb-4 border-dashed">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Phone className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-text-primary">Premium contact access</p>
                    <p className="text-xs text-text-secondary">Upgrade to Premium and connect with this member to unlock any contact details they have added.</p>
                  </div>
                  <Button size="sm" onClick={() => navigate('/premium')}>Upgrade</Button>
                </CardContent>
              </Card>
            )}
            {!isOwnProfile && !currentUserLoading && isViewerPremium && !isConnected && (
              <Card className="mb-4 border-dashed">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Users className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-text-primary">Connect to unlock contact options</p>
                    <p className="text-xs text-text-secondary">Your Premium membership includes contact access after you connect with this member.</p>
                  </div>
                </CardContent>
              </Card>
            )}

          </TabsContent>

          {isOwnProfile && (
            <TabsContent value="saved" className="mt-6 space-y-6">
              <SavedPostsSection />
            </TabsContent>
          )}

          <TabsContent value="skills" className="mt-6 space-y-4">
            <SkillsSection userId={profile?.user_id} isOwnProfile={isOwnProfile} />
            <CertificatesEditor userId={profile?.user_id} isOwnProfile={isOwnProfile} />
          </TabsContent>

          <TabsContent value="portfolio" className="mt-6">
            <PortfolioSection userId={profile?.user_id} isOwnProfile={isOwnProfile} />
          </TabsContent>

          <TabsContent value="reviews" className="mt-6 space-y-4">
            {/* Add Rating Button for others */}
            {!isOwnProfile && user && (
              <RatingDialog
                onSubmit={async (rating, comment) => {
                  const result = await submitRating(rating, comment)
                  if (result?.success) {
                    await refetchRatings()
                  }
                }}
                trigger={
                  <Button className="w-full" disabled={hasRated} size="lg">
                    <Star className="h-5 w-5 mr-2" />
                    {hasRated ? 'Already Rated' : 'Rate This Expert'}
                  </Button>
                }
                disabled={hasRated}
              />
            )}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-yellow-500 text-yellow-500" />
                  Expert Ratings & Reviews
                </CardTitle>
              </CardHeader>
              <CardContent>
                {ratingsLoading ? (
                  <div className="text-center py-8">
                    <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
                    <p className="text-text-secondary">Loading ratings...</p>
                  </div>
                ) : ratings.length === 0 ? (
                  <div className="text-center py-8">
                    <Star className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="font-semibold text-text-primary mb-2">No ratings yet</h3>
                    <p className="text-text-secondary text-sm">
                      {isOwnProfile 
                        ? 'You haven\'t received any ratings yet' 
                        : 'Be the first to rate this expert!'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Rating Breakdown */}
                    <RatingBreakdown
                      ratings={[1, 2, 3, 4, 5].map(star => ({
                        rating: star,
                        count: ratings.filter((r: any) => r.rating === star).length
                      }))}
                      totalRatings={ratings.length}
                      averageRating={profile?.average_rating || 0}
                    />

                    {/* Individual Ratings */}
                    <div className="space-y-4 pt-4 border-t">
                      <h4 className="font-semibold text-text-primary">Recent Reviews</h4>
                      {ratings.map((rating: any) => {
                        const isOwnRating = rating.user_id === user?.id
                        const createdAt = new Date(rating.created_at)
                        const canEdit = isOwnRating && (Date.now() - createdAt.getTime()) < 24 * 60 * 60 * 1000
                        
                        return (
                          <div key={rating.id} className="p-4 bg-muted rounded-xl space-y-2">
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-3">
                                <Avatar className="h-10 w-10">
                                  <AvatarFallback className="bg-primary text-white">
                                    {rating.profiles?.full_name?.charAt(0) || 'U'}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="font-medium text-text-primary">
                                    {rating.profiles?.full_name || 'Anonymous'}
                                    {isOwnRating && <span className="text-xs text-primary ml-2">(You)</span>}
                                  </p>
                                  <StarRating rating={rating.rating} readonly size="sm" />
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-text-secondary">
                                  {createdAt.toLocaleDateString()}
                                </span>
                                {canEdit && (
                                  <div className="flex gap-1">
                                    <RatingDialog
                                      onSubmit={async (newRating, newComment) => {
                                        const result = await updateRating(rating.id, newRating, newComment)
                                        if (result?.success) {
                                          await refetchRatings()
                                        }
                                      }}
                                      trigger={
                                        <Button variant="ghost" size="sm" className="h-7 text-xs">
                                          Edit
                                        </Button>
                                      }
                                      initialRating={rating.rating}
                                      initialComment={rating.comment}
                                    />
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      className="h-7 text-xs text-destructive hover:text-destructive"
                                      onClick={async () => {
                                        if (confirm('Are you sure you want to delete this rating?')) {
                                          const result = await deleteRating(rating.id)
                                          if (result?.success) {
                                            await refetchRatings()
                                          }
                                        }
                                      }}
                                    >
                                      Delete
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                            {rating.comment && (
                              <div className="mt-3 p-3 bg-background/50 rounded-lg border border-border/50">
                                <p className="text-sm text-foreground leading-relaxed">
                                  {rating.comment}
                                </p>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <BrandInput
              label="Full Name"
              value={editForm.full_name}
              onChange={(e) => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
              placeholder="Enter your full name"
            />
            <BrandInput
              label="Phone Number"
              value={editForm.phone_number}
              onChange={(e) => setEditForm(prev => ({ ...prev, phone_number: e.target.value }))}
              placeholder="Enter your phone number"
            />
            <BrandInput
              label="Profession"
              value={editForm.profession}
              onChange={(e) => setEditForm(prev => ({ ...prev, profession: e.target.value }))}
              placeholder="e.g., Freelance Designer"
            />
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-text-primary">Bio</label>
                <AIWritingAssistant
                  text={editForm.bio}
                  onApply={(text) => setEditForm(prev => ({ ...prev, bio: text }))}
                  context="profile"
                  contextData={{ profession: editForm.profession }}
                  variant="button"
                />
              </div>
              <textarea
                value={editForm.bio}
                onChange={(e) => setEditForm(prev => ({ ...prev, bio: e.target.value }))}
                placeholder="Tell us about yourself..."
                className="flex min-h-[80px] w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>

            {/* Communication Links - FREE for all users */}
            <div className="border-t pt-4 space-y-3">
              <h4 className="font-medium text-sm flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-primary" />
                Communication Links (Free)
              </h4>
              <p className="text-xs text-muted-foreground">
                Add your contact links so clients can reach you directly
              </p>
              
              <BrandInput
                label="WhatsApp Number"
                value={editForm.whatsapp_number}
                onChange={(e) => setEditForm(prev => ({ ...prev, whatsapp_number: e.target.value }))}
                placeholder="08012345678"
              />
              <BrandInput
                label="Google Meet Link"
                value={editForm.google_meet_link}
                onChange={(e) => setEditForm(prev => ({ ...prev, google_meet_link: e.target.value }))}
                placeholder="https://meet.google.com/..."
              />
              <BrandInput
                label="Facebook Profile URL"
                value={editForm.facebook_url}
                onChange={(e) => setEditForm(prev => ({ ...prev, facebook_url: e.target.value }))}
                placeholder="https://facebook.com/yourprofile"
              />
            </div>

            {/* SMS Job Alerts - PAID feature */}
            <div className="border-t pt-4 space-y-3">
              <h4 className="font-medium text-sm flex items-center gap-2">
                <Phone className="h-4 w-4 text-orange-500" />
                SMS Job Alerts (Paid)
              </h4>
              <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="sms_job_alerts"
                    checked={editForm.sms_job_alerts}
                    onChange={(e) => {
                      if (e.target.checked) {
                        // Show warning
                        const confirmed = window.confirm(
                          `⚠️ SMS Job Alerts Charges:\n\n` +
                          `🇳🇬 Nigeria: 10 NC per SMS\n` +
                          `🌍 International: 25 NC per SMS\n\n` +
                          `The cost will be deducted from your withdrawable balance.\n\n` +
                          `Do you want to enable SMS alerts?`
                        )
                        if (confirmed) {
                          setEditForm(prev => ({ ...prev, sms_job_alerts: true }))
                        }
                      } else {
                        setEditForm(prev => ({ ...prev, sms_job_alerts: false }))
                      }
                    }}
                    className="mt-1 h-4 w-4 rounded border-border"
                  />
                  <div className="flex-1">
                    <label htmlFor="sms_job_alerts" className="font-medium text-sm cursor-pointer">
                      Enable SMS Job Alerts
                    </label>
                    <p className="text-xs text-muted-foreground mt-1">
                      Get SMS when new jobs match your skills
                    </p>
                    <div className="flex gap-3 mt-2 text-xs">
                      <span className="bg-background px-2 py-1 rounded">🇳🇬 10 NC/SMS</span>
                      <span className="bg-background px-2 py-1 rounded">🌍 25 NC/SMS</span>
                    </div>
                    <p className="text-xs text-orange-600 mt-2 font-medium">
                      ⚠️ Charged from your withdrawable balance
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <BrandButton variant="outline" className="flex-1" onClick={() => setIsEditDialogOpen(false)}>
                Cancel
              </BrandButton>
              <BrandButton className="flex-1" onClick={handleSaveProfile}>
                Save Changes
              </BrandButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Image Viewer for Profile Picture */}
      {profile?.profile_picture_url && (
        <ImageViewer
          images={[profile.profile_picture_url]}
          isOpen={isImageViewerOpen}
          onClose={() => setIsImageViewerOpen(false)}
          initialIndex={0}
        />
      )}

      <BottomNavBar />

      {/* Premium Subscription Dialog */}
      <PremiumSubscriptionDialog
        open={premiumDialogOpen}
        onOpenChange={setPremiumDialogOpen}
        currentBalance={currentUserProfile?.balance_withdrawable || currentUserProfile?.wallet_balance || 0}
        isPremium={currentUserProfile?.is_premium || false}
        premiumExpiresAt={currentUserProfile?.premium_expires_at}
        onSuccess={() => refetchProfile()}
      />
    </div>
  )
}

export default Profile