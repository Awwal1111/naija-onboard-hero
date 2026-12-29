import React, { useState } from 'react'
import { User, Briefcase, MapPin, Eye, MessageCircle, UserPlus, CheckCircle, Star } from 'lucide-react'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/integrations/supabase/client'
import { useNavigate } from 'react-router-dom'
import { useExpertRatings } from '@/hooks/useExpertRatings'
import { calculateTrustScore } from '@/hooks/useTrustScore'
import { TrustScoreBadge } from '@/components/TrustScoreDisplay'

interface ProfileInfo {
  id: string
  user_id: string
  full_name: string
  username?: string | null
  profession?: string
  bio?: string
  profile_picture_url?: string
  connections_count?: number
  is_expert?: boolean
  expert_verified_at?: string
  location?: string
  state_name?: string
  lga_name?: string
  email_verified?: boolean
  phone_verified?: boolean
  face_verified?: boolean
  average_rating?: number
  rating_count?: number
  created_at?: string
  avg_response_time_seconds?: number
}

interface ProfilePreviewProps {
  isOpen: boolean
  onClose: () => void
  profileId: string
  onConnect?: (userId: string) => void
}

const ProfilePreview: React.FC<ProfilePreviewProps> = ({
  isOpen,
  onClose,
  profileId,
  onConnect
}) => {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<ProfileInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const { ratings, loading: ratingsLoading } = useExpertRatings(profileId)

  React.useEffect(() => {
    if (isOpen && profileId) {
      fetchProfile()
    }
  }, [isOpen, profileId])

  const fetchProfile = async () => {
    setLoading(true)
    try {
      // Fetch basic profile info (available to all authenticated users)
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('id, user_id, full_name, username, profession, bio, profile_picture_url, connections_count, is_expert, expert_verified_at, state_name, lga_name, email_verified, phone_verified, face_verified, average_rating, rating_count, created_at, avg_response_time_seconds')
        .eq('user_id', profileId)
        .maybeSingle()

      if (profileError) throw profileError
      if (!profileData) throw new Error('Profile not found')

      setProfile(profileData)

      // Check connection status if not own profile
      if (user?.id !== profileId && user?.id) {
        const { data: connectionData } = await supabase
          .from('connections')
          .select('id')
          .or(`and(user1_id.eq.${user.id},user2_id.eq.${profileId}),and(user1_id.eq.${profileId},user2_id.eq.${user.id})`)
          .maybeSingle()

        setIsConnected(!!connectionData)
      }

    } catch (error: any) {
      console.error('Error fetching profile:', error)
      toast({
        title: "Error loading profile",
        description: "Please try again later",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleConnect = async () => {
    if (!user || !profile || connecting) return

    setConnecting(true)
    try {
      const { error } = await supabase
        .from('connection_requests')
        .insert({
          requester_id: user.id,
          requested_id: profile.user_id
        })

      if (error) throw error

      toast({
        title: "Connection request sent!",
        description: `Your request has been sent to ${profile.full_name?.trim() || profile.username?.trim() || 'NaijaLancers Member'}`,
      })

      if (onConnect) {
        onConnect(profile.user_id)
      }

    } catch (error: any) {
      console.error('Connection error:', error)
      toast({
        title: "Connection failed",
        description: error.message || "Please try again later",
        variant: "destructive",
      })
    } finally {
      setConnecting(false)
    }
  }

  const handleMessage = () => {
    // Navigate to chat with this user
    navigate(`/chat/${profileId}`)
  }

  const handleViewFullProfile = () => {
    onClose()
    navigate(`/profile/${profileId}`)
  }

  if (!isOpen) return null

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        {loading ? (
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : profile ? (
          <>
            <DialogHeader className="pb-4">
              <div className="flex items-center gap-4">
                <Avatar className="w-16 h-16">
                  <AvatarImage src={profile.profile_picture_url} />
                  <AvatarFallback className="bg-primary text-white text-lg font-bold">
                    {(profile.full_name?.trim() || profile.username?.trim() || 'N').charAt(0)}
                  </AvatarFallback>
                </Avatar>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <DialogTitle className="text-lg font-bold text-text-primary truncate">
                      {profile.full_name?.trim() || profile.username?.trim() || 'NaijaLancers Member'}
                    </DialogTitle>
                    {profile.is_expert && (
                      <Badge variant="secondary" className="bg-blue-100 text-blue-800 text-xs">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Expert
                      </Badge>
                    )}
                    {(() => {
                      const trustScore = calculateTrustScore({
                        emailVerified: profile.email_verified,
                        phoneVerified: profile.phone_verified,
                        faceVerified: profile.face_verified,
                        averageRating: profile.average_rating,
                        ratingCount: profile.rating_count,
                        createdAt: profile.created_at,
                        avgResponseTimeSeconds: profile.avg_response_time_seconds,
                        connectionsCount: profile.connections_count,
                        isExpert: profile.is_expert,
                      });
                      return (
                        <TrustScoreBadge
                          score={trustScore.score}
                          level={trustScore.level}
                          size="sm"
                        />
                      );
                    })()}
                  </div>
                  
                  {profile.profession && (
                    <p className="text-sm text-text-secondary truncate">
                      {profile.profession}
                    </p>
                  )}
                  
                  <div className="flex items-center gap-4 mt-2 text-xs text-text-secondary">
                    {profile.connections_count !== undefined && (
                      <span>{profile.connections_count} connections</span>
                    )}
                    
                    {(profile.state_name || profile.lga_name) && (
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        <span>{profile.lga_name || profile.state_name}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </DialogHeader>

            <CardContent className="px-0">
              {/* Bio */}
              {profile.bio && (
                <div className="mb-4">
                  <p className="text-sm text-text-primary leading-relaxed">
                    {profile.bio}
                  </p>
                </div>
              )}

              {/* Expert Ratings */}
              {profile.is_expert && ratings.length > 0 && (
                <div className="mb-4 p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                    <span className="text-sm font-semibold">
                      {(ratings.reduce((acc, r) => acc + r.rating, 0) / ratings.length).toFixed(1)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({ratings.length} {ratings.length === 1 ? 'review' : 'reviews'})
                    </span>
                  </div>
                  
                  {/* Show first 2 ratings */}
                  <div className="space-y-2">
                    {ratings.slice(0, 2).map((rating: any) => (
                      <div key={rating.id} className="border-l-2 border-primary/30 pl-2">
                        <div className="flex items-center gap-1 mb-1">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`h-3 w-3 ${
                                i < rating.rating
                                  ? 'text-yellow-500 fill-yellow-500'
                                  : 'text-gray-300'
                              }`}
                            />
                          ))}
                        </div>
                        {rating.comment && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {rating.comment}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                          - {rating.profiles?.full_name || 'Anonymous'}
                        </p>
                      </div>
                    ))}
                  </div>
                  
                  {ratings.length > 2 && (
                    <p className="text-xs text-primary mt-2">
                      +{ratings.length - 2} more reviews
                    </p>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              {user?.id !== profile.user_id && (
                <div className="flex gap-2 mb-4">
                  {!isConnected ? (
                    <Button
                      onClick={handleConnect}
                      disabled={connecting}
                      className="flex-1 bg-brand-green hover:bg-brand-green-hover"
                      size="sm"
                    >
                      {connecting ? (
                        <>
                          <div className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full mr-2" />
                          Connecting...
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-4 w-4 mr-2" />
                          Connect
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      className="flex-1"
                      size="sm"
                      disabled
                    >
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Connected
                    </Button>
                  )}
                  
                  <Button
                    variant="outline"
                    onClick={handleMessage}
                    size="sm"
                  >
                    <MessageCircle className="h-4 w-4 mr-2" />
                    Message
                  </Button>
                </div>
              )}

              {/* View Full Profile Button */}
              <Button
                variant="outline"
                onClick={handleViewFullProfile}
                className="w-full"
                size="sm"
              >
                <User className="h-4 w-4 mr-2" />
                View Full Profile
              </Button>
            </CardContent>
          </>
        ) : (
          <div className="text-center p-8">
            <p className="text-text-secondary">Profile not found</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default ProfilePreview