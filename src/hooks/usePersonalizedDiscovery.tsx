import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { matchesGigSellerLocation } from '@/lib/gigLocationFilters'

// Personalized Connection Suggestions
export interface PersonalizedConnection {
  user_id: string
  full_name: string
  profession: string | null
  profile_picture_url: string | null
  state_name: string | null
  lga_name: string | null
  is_expert: boolean
  average_rating: number | null
  relevance_score: number
}

export const usePersonalizedConnections = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-connections', user?.id, limit, offset],
    queryFn: async () => {
      if (!user) return []

      const { data: connections, error } = await supabase.rpc('get_personalized_connections', {
        p_user_id: user.id,
        p_limit: limit,
        p_offset: offset
      })

      if (error) {
        console.error('[Discovery] Personalized connections error:', error)
        const { data: fallback } = await supabase
          .from('profiles')
          .select('user_id, full_name, profession, profile_picture_url, state_name, lga_name, is_expert, average_rating')
          .neq('user_id', user.id)
          .limit(limit)
        return (fallback || []).map(c => ({ ...c, relevance_score: 0 }))
      }

      return connections || []
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  })

  return { connections: data || [], loading: isLoading, refetch }
}

// Personalized Job Posts (for JobsEnhanced)
export interface PersonalizedJobPost {
  id: string
  title: string
  description: string
  company_name: string | null
  location: string | null
  budget_min: number | null
  budget_max: number | null
  job_type: string | null
  experience_level: string | null
  required_skills: string[] | null
  is_remote: boolean
  application_deadline: string | null
  applications_count: number
  views_count: number
  created_at: string
  user_id: string
  poster_name: string | null
  poster_picture: string | null
  poster_profession: string | null
  relevance_score: number
  source?: 'internal' | 'external'
  application_url?: string | null
  match_reasons?: string[]
  matched_skills?: string[]
}

export const usePersonalizedJobPosts = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-job-posts', user?.id, limit, offset],
    queryFn: async () => {
      if (user?.id) {
        const { data: jobPosts, error } = await supabase.rpc('get_my_job_matches', {
          p_limit: limit,
          p_offset: offset
        })

        if (error) {
          console.error('[Discovery] Personalized job posts error:', error)
        } else {
          return jobPosts || []
        }
      }

      // Fallback
      const { data: fallback } = await supabase
        .from('job_posts')
        .select('*, profiles!job_posts_user_id_fkey(full_name, profile_picture_url, profession)')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(limit)

      return (fallback || []).map((j: any) => ({
        ...j,
        poster_name: j.profiles?.full_name,
        poster_picture: j.profiles?.profile_picture_url,
        poster_profession: j.profiles?.profession,
        relevance_score: 0
      }))
    },
    staleTime: 5 * 60 * 1000,
  })

  return { jobPosts: data || [], loading: isLoading, refetch }
}

// Personalized Experts Discovery
export interface PersonalizedExpert {
  user_id: string
  full_name: string
  profession?: string | null
  bio?: string | null
  profile_picture_url?: string | null
  state_name?: string | null
  lga_name?: string | null
  area?: string | null
  average_rating: number
  rating_count: number
  connections_count: number
  is_expert: boolean
  expert_verified_at?: string | null
  is_verified_expert?: boolean
  is_boosted: boolean
  boost_expires_at?: string | null
  is_premium: boolean
  premium_expires_at?: string | null
  skill_category?: string | null
  years_experience?: number | null
  relevance_score: number
}

export const usePersonalizedExperts = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-experts', user?.id, limit, offset],
    queryFn: async () => {
      // For logged-in users, try personalized algorithm
      if (user) {
        const { data: experts, error } = await supabase
          .rpc('get_personalized_experts', {
            p_user_id: user.id,
            p_limit: limit,
            p_offset: offset
          })

        if (!error && experts) {
          console.log('[Experts] Personalized results:', experts.length)
          return experts
        }
        console.error('[Experts] Personalized fetch error:', error)
      }

      // Fallback for guests OR on RPC error - show all approved experts
      const { data: fallback } = await supabase
        .from('expert_applications')
        .select('*, profiles!inner(full_name, bio, profession, profile_picture_url, average_rating, rating_count, is_expert, verification_status)')
        .eq('status', 'approved')
        .order('submitted_at', { ascending: false })
        .limit(limit)
      
      return (fallback || []).map((e: any) => ({
        ...e,
        profile_picture_url: e.profiles?.profile_picture_url,
        bio: e.profiles?.bio,
        profession: e.profiles?.profession,
        average_rating: e.profiles?.average_rating || 0,
        rating_count: e.profiles?.rating_count || 0,
        is_expert: e.profiles?.is_expert || false,
        is_verified_expert: e.profiles?.verification_status === 'verified',
        relevance_score: 0
      }))
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    experts: data || [],
    loading: isLoading,
    refetch
  }
}

// Personalized Courses Discovery
export interface PersonalizedCourse {
  id: string
  title: string
  description: string
  price: number
  course_category?: string
  instructor_name?: string
  thumbnail_url?: string
  average_rating: number
  review_count: number
  enrollment_count: number
  duration_hours?: number
  level?: string
  is_demo: boolean
  created_at: string
  relevance_score: number
}

export const usePersonalizedCourses = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-courses', user?.id, limit, offset],
    queryFn: async () => {
      if (!user) {
        // Non-authenticated users get basic ordering
        const { data: basic } = await supabase
          .from('courses')
          .select('*')
          .eq('status', 'active')
          .order('average_rating', { ascending: false })
          .limit(limit)
        return basic || []
      }

      const { data: courses, error } = await supabase
        .rpc('get_personalized_courses', {
          p_user_id: user.id,
          p_limit: limit,
          p_offset: offset
        })

      if (error) {
        console.error('[Courses] Personalized fetch error:', error)
        const { data: fallback } = await supabase
          .from('courses')
          .select('*')
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(limit)
        return fallback || []
      }

      console.log('[Courses] Personalized results:', courses?.length || 0)
      return courses || []
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    courses: data || [],
    loading: isLoading,
    refetch
  }
}

// Personalized Digital Products Discovery
export interface PersonalizedProduct {
  id: string
  title: string
  description: string
  price: number
  category: string
  preview_url?: string
  average_rating: number
  review_count: number
  download_count: number
  is_verified: boolean
  is_demo: boolean
  seller_name?: string
  seller_username?: string
  seller_picture?: string
  relevance_score: number
}

export const usePersonalizedProducts = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-products', user?.id, limit, offset],
    queryFn: async () => {
      if (!user) {
        const { data: basic } = await supabase
          .from('digital_products')
          .select('id, user_id, title, description, category, price, preview_url, download_count, average_rating, review_count, is_verified, is_demo')
          .eq('status', 'active')
          .order('average_rating', { ascending: false })
          .limit(limit)
        return basic || []
      }

      const { data: products, error } = await supabase
        .rpc('get_personalized_products', {
          p_user_id: user.id,
          p_limit: limit,
          p_offset: offset
        })

      if (error) {
        console.error('[Products] Personalized fetch error:', error)
        const { data: fallback } = await supabase
          .from('digital_products')
          .select('id, user_id, title, description, category, price, preview_url, download_count, average_rating, review_count, is_verified, is_demo')
          .eq('status', 'active')
          .order('average_rating', { ascending: false })
          .limit(limit)
        return fallback || []
      }

      console.log('[Products] Personalized results:', products?.length || 0)
      return products || []
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    products: data || [],
    loading: isLoading,
    refetch
  }
}

// Personalized Jobs Discovery (for jobs table)
export interface PersonalizedJob {
  id: string
  title: string
  description: string
  budget_min?: number | null
  budget_max?: number | null
  location?: string | null
  job_type?: string | null
  required_skills?: string[] | null
  status: string
  created_at: string
  user_id?: string
  poster_id: string
  poster_name?: string | null
  poster_picture?: string | null
  poster_profession?: string | null
  relevance_score: number
}

export const usePersonalizedJobs = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-jobs', user?.id, limit, offset],
    queryFn: async () => {
      if (!user) {
        const { data: basic } = await supabase
          .from('jobs')
          .select('*')
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(limit)
        return basic || []
      }

      const { data: jobs, error } = await supabase
        .rpc('get_personalized_jobs', {
          p_user_id: user.id,
          p_limit: limit,
          p_offset: offset
        })

      if (error) {
        console.error('[Jobs] Personalized fetch error:', error)
        const { data: fallback } = await supabase
          .from('jobs')
          .select('*, profiles!jobs_user_id_fkey(full_name, profile_picture_url, profession)')
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(limit)
        return (fallback || []).map((j: any) => ({
          ...j,
          poster_id: j.user_id,
          poster_name: j.profiles?.full_name,
          poster_picture: j.profiles?.profile_picture_url,
          poster_profession: j.profiles?.profession,
          relevance_score: 0
        }))
      }

      console.log('[Jobs] Personalized results:', jobs?.length || 0)
      return jobs || []
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    jobs: data || [],
    loading: isLoading,
    refetch
  }
}

// Personalized Gigs Discovery
export interface PersonalizedGig {
  id: string
  title: string
  description: string
  price: number
  category: string
  photo_urls?: string[]
  status: string
  created_at: string
  boost_amount: number
  seller_id: string
  seller_name?: string
  seller_picture?: string
  seller_rating: number
  seller_is_expert: boolean
  seller_state?: string
  seller_lga?: string | null
  seller_area?: string | null
  location?: string | null
  location_country_code?: string | null
  location_country?: string | null
  location_region?: string | null
  location_city?: string | null
  location_locality?: string | null
  location_latitude?: number | null
  location_longitude?: number | null
  average_rating: number
  review_count: number
  relevance_score: number
}

export const usePersonalizedGigs = (limit = 20, offset = 0, stateFilter = 'all', communityFilter = '') => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-gigs', user?.id, limit, offset, stateFilter, communityFilter.trim()],
    queryFn: async () => {
      const attachSellerLocations = async (rows: any[]) => {
        if (!rows.length) return rows
        const sellerIds = [...new Set(rows.map(gig => gig.seller_id || gig.user_id).filter(Boolean))]
        if (!sellerIds.length) return rows
        // Public profile table reads are restricted by the privacy policy. Resolve
        // seller identity through the explicit public RPC instead of silently losing names.
        const { data: publicGigs, error: publicGigsError } = await supabase.rpc('get_public_gigs' as any)
        const publicGigById = new Map(
          ((publicGigs || []) as any[]).map(publicGig => [publicGig.id, publicGig])
        )
        if (publicGigsError) {
          console.warn('[Gigs] Public seller identity lookup unavailable:', publicGigsError)
        }

        const profileRows = await Promise.all(sellerIds.map(async (sellerId: string) => {
          const { data, error } = await supabase.rpc('get_public_profile_by_id' as any, { _user_id: sellerId })
          if (error) {
            console.warn('[Gigs] Public seller profile lookup failed:', error)
            return null
          }
          return Array.isArray(data) ? data[0] : data
        }))
        const profileByUserId = new Map(profileRows.filter(Boolean).map((profile: any) => [profile.user_id, profile]))
        const sellerEnriched = rows.map(gig => {
          const sellerId = gig.seller_id || gig.user_id
          const seller = profileByUserId.get(sellerId) as any
          const publicGig = publicGigById.get(gig.id) as any
          return {
            ...gig,
            seller_id: sellerId,
            seller_name: gig.seller_name || publicGig?.seller_name || seller?.full_name || publicGig?.seller_username || seller?.username || 'NaijaLancers Member',
            seller_username: gig.seller_username || publicGig?.seller_username || seller?.username,
            seller_picture: gig.seller_picture || publicGig?.seller_picture || seller?.profile_picture_url,
            seller_state: gig.seller_state || seller?.state_name,
            seller_lga: gig.seller_lga || seller?.lga_name,
            seller_area: gig.seller_area || seller?.area,
            seller_rating: gig.seller_rating ?? seller?.average_rating ?? 0,
            seller_is_expert: gig.seller_is_expert ?? seller?.is_expert ?? false,
          }
        })
        const gigIds = sellerEnriched.map(gig => gig.id).filter(Boolean)
        if (!gigIds.length) return sellerEnriched
        const { data: listingLocations, error: listingLocationError } = await supabase
          .from('jobs_services')
          .select('id, location, location_country_code, location_country, location_region, location_city, location_locality, location_latitude, location_longitude')
          .in('id', gigIds)
        if (listingLocationError) {
          console.warn('[Gigs] Could not load listing locations:', listingLocationError)
          return sellerEnriched
        }
        const listingById = new Map((listingLocations || []).map(item => [item.id, item]))
        return sellerEnriched.map(gig => ({ ...gig, ...(listingById.get(gig.id) || {}) }))
      }
      const hasLocationFilter = stateFilter !== 'all' || communityFilter.trim().length > 0
      const fetchLimit = hasLocationFilter ? Math.max(limit * 4, 100) : limit
      const filterByLocation = async (rows: any[]) => {
        const enriched = await attachSellerLocations(rows)
        return enriched.filter(gig =>
          matchesGigSellerLocation(gig, stateFilter, communityFilter)
        ).slice(0, limit)
      }

      if (!user) {
        const { data: basic, error } = await supabase.rpc('get_public_gigs' as any)
        if (error) throw error
        const page = ((basic || []) as any[]).slice(offset, offset + fetchLimit)
        return filterByLocation(page)
      }

      const { data: gigs, error } = await supabase
        .rpc('get_personalized_gigs', {
          p_user_id: user.id,
          p_limit: fetchLimit,
          p_offset: offset,
          // Filter after enriching both listing and seller locations. This prevents
          // the seller's home profile from hiding a gig offered in another town.
          p_state: null,
          p_community: null
        })

      if (error) {
        console.error('[Gigs] Personalized fetch error:', error)
        const { data: fallback, error: fallbackError } = await supabase.rpc('get_public_gigs' as any)
        if (fallbackError) throw fallbackError
        const page = ((fallback || []) as any[]).slice(offset, offset + fetchLimit)
        return filterByLocation(page)
      }

      const filteredGigs = await filterByLocation(gigs || [])
      console.log('[Gigs] Personalized results:', filteredGigs.length)
      return filteredGigs
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    gigs: data || [],
    loading: isLoading,
    refetch
  }
}

// Personalized Groups Discovery
export interface PersonalizedGroup {
  id: string
  name: string
  description: string | null
  category: string
  state_name: string
  lga_name: string
  area: string
  member_count: number
  group_lead_id: string
  group_lead_name: string | null
  relevance_score: number
}

export const usePersonalizedGroups = (limit = 20, offset = 0) => {
  const { user } = useAuth()

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['personalized-groups', user?.id, limit, offset],
    queryFn: async () => {
      if (!user) {
        const { data: basic } = await supabase
          .from('groups')
          .select('*')
          .eq('is_active', true)
          .order('member_count', { ascending: false })
          .limit(limit)
        return basic || []
      }

      const { data: groups, error } = await supabase
        .rpc('get_personalized_groups', {
          p_user_id: user.id,
          p_limit: limit,
          p_offset: offset
        })

      if (error) {
        console.error('[Groups] Personalized fetch error:', error)
        const { data: fallback } = await supabase
          .from('groups')
          .select('*')
          .eq('is_active', true)
          .order('member_count', { ascending: false })
          .limit(limit)
        return fallback || []
      }

      console.log('[Groups] Personalized results:', groups?.length || 0)
      return groups || []
    },
    staleTime: 5 * 60 * 1000,
  })

  return {
    groups: data || [],
    loading: isLoading,
    refetch
  }
}
