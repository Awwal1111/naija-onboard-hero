import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { useRoleFeatures } from '@/hooks/useRoleFeatures'

export interface StartItem {
  id: string
  label: string
  hint: string
  path: string
  done: boolean
}

const has = async (run: () => PromiseLike<{ count: number | null; error: unknown }>): Promise<boolean> => {
  try {
    const { count, error } = await run()
    return !error && (count ?? 0) > 0
  } catch {
    return false
  }
}

/** "Get started" steps for a new user, worked out from existing data (no new tables). */
export const useGetStarted = () => {
  const { user } = useAuth()
  const { isFreelancer, isClient } = useRoleFeatures()

  return useQuery({
    queryKey: ['get-started', user?.id, isFreelancer, isClient],
    enabled: !!user,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<StartItem[]> => {
      const uid = user!.id
      const head = { count: 'exact' as const, head: true }

      const [profile, gigs, applied, jobs, deposits, hired] = await Promise.all([
        supabase.from('profiles').select('profile_picture_url, bio, identity_verified').eq('user_id', uid).maybeSingle(),
        has(() => supabase.from('jobs_services').select('id', head).eq('user_id', uid)),
        has(() => supabase.from('job_post_applications').select('id', head).eq('applicant_id', uid)),
        has(() => supabase.from('job_posts').select('id', head).eq('user_id', uid)),
        has(() => supabase.from('wallet_transactions').select('id', head).eq('user_id', uid).gt('amount', 0)),
        Promise.all([
          has(() => supabase.from('hire_contracts').select('id', head).eq('client_id', uid)),
          has(() => supabase.from('gig_orders').select('id', head).eq('buyer_id', uid)),
        ]).then(([a, b]) => a || b),
      ])
      const p: any = profile.data ?? {}

      const items: StartItem[] = [
        { id: 'photo', label: 'Add a profile photo', hint: 'People trust faces', path: '/profile?edit=true', done: !!p.profile_picture_url },
      ]
      if (isFreelancer) {
        items.push(
          { id: 'bio', label: 'Write your bio', hint: 'Say what you do best', path: '/profile?edit=true', done: !!(p.bio && String(p.bio).trim().length > 10) },
          { id: 'gig', label: 'Post your first gig', hint: 'Show what you sell', path: '/post-gig', done: gigs },
          { id: 'apply', label: 'Apply to a job', hint: 'Browse open jobs', path: '/jobs?tab=jobs', done: applied },
          { id: 'verify', label: 'Verify your identity', hint: 'Win more clients', path: '/verify-identity', done: !!p.identity_verified },
        )
      }
      if (isClient) {
        items.push(
          { id: 'job', label: 'Post your first job', hint: 'Or let AI match you', path: '/post-job', done: jobs },
          { id: 'fund', label: 'Add money to your wallet', hint: 'Pay safely with SafePay', path: '/wallet?action=deposit', done: deposits },
          { id: 'hire', label: 'Hire your first expert', hint: 'Browse verified experts', path: '/experts', done: hired },
        )
      }
      return items
    },
  })
}
