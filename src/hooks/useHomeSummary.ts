import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'

export type AttentionKind = 'order_work' | 'order_review' | 'contract_sign'

export interface AttentionItem {
  id: string
  kind: AttentionKind
  title: string
  subtitle: string
  path: string
  urgent: boolean
  createdAt: string
}

export interface ActivityItem {
  id: string
  kind: 'notification' | 'wallet'
  title: string
  subtitle: string
  at: string
  unread: boolean
  amount?: number
  path: string
}

export interface DiscoverJob {
  id: string
  title: string
  company: string | null
  location: string | null
  isRemote: boolean
  budgetMin: number | null
  budgetMax: number | null
  createdAt: string
}

export interface HomeSummary {
  fullName: string | null
  avatarUrl: string | null
  balance: number
  attention: AttentionItem[]
  activity: ActivityItem[]
  jobs: DiscoverJob[]
}

const SELLER_ACTIVE = ['pending', 'accepted', 'in_progress', 'revision_requested']

const orderWorkSubtitle = (status: string): string => {
  switch (status) {
    case 'pending':
      return 'New order: accept it to get started'
    case 'revision_requested':
      return 'The client asked for a revision'
    default:
      return 'In progress: deliver before the deadline'
  }
}

/** Runs one query and returns a fallback if it fails, so one bad table never blanks the Home screen. */
async function safe<T>(run: () => PromiseLike<{ data: T | null; error: unknown }>, fallback: T): Promise<T> {
  try {
    const { data, error } = await run()
    if (error) return fallback
    return data ?? fallback
  } catch {
    return fallback
  }
}

export const useHomeSummary = () => {
  const { user } = useAuth()

  return useQuery({
    queryKey: ['home-summary', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<HomeSummary> => {
      const uid = user!.id

      const [profile, financial, sellerOrders, buyerOrders, contracts, notifications, transactions, jobs] =
        await Promise.all([
          safe(
            () => supabase.from('profiles').select('full_name, profile_picture_url').eq('user_id', uid).maybeSingle(),
            null,
          ),
          // Own balance comes from the owner-only RPC (not a direct read of other users' columns).
          safe(() => supabase.rpc('get_my_financial_profile'), [] as { wallet_balance: number }[]),
          safe(
            () =>
              supabase
                .from('gig_orders')
                .select('id, title, status, created_at')
                .eq('seller_id', uid)
                .in('status', SELLER_ACTIVE)
                .order('created_at', { ascending: false })
                .limit(5),
            [] as { id: string; title: string; status: string; created_at: string }[],
          ),
          safe(
            () =>
              supabase
                .from('gig_orders')
                .select('id, title, status, created_at')
                .eq('buyer_id', uid)
                .eq('status', 'delivered')
                .order('created_at', { ascending: false })
                .limit(5),
            [] as { id: string; title: string; status: string; created_at: string }[],
          ),
          safe(
            () =>
              supabase
                .from('hire_contracts')
                .select('id, title, status, client_id, expert_id, created_at')
                .or(
                  `and(expert_id.eq.${uid},status.eq.pending_expert_signature),and(client_id.eq.${uid},status.eq.pending_client_signature)`,
                )
                .order('created_at', { ascending: false })
                .limit(5),
            [] as { id: string; title: string; status: string; created_at: string }[],
          ),
          safe(
            () =>
              supabase
                .from('notifications')
                .select('id, title, message, read_at, created_at')
                .eq('user_id', uid)
                .order('created_at', { ascending: false })
                .limit(6),
            [] as { id: string; title: string; message: string; read_at: string | null; created_at: string }[],
          ),
          safe(
            () =>
              supabase
                .from('wallet_transactions')
                .select('id, amount, kind, status, created_at')
                .eq('user_id', uid)
                .order('created_at', { ascending: false })
                .limit(4),
            [] as { id: string; amount: number; kind: string; status: string; created_at: string }[],
          ),
          safe(
            () =>
              supabase
                .from('job_posts')
                .select('id, title, company_name, location, is_remote, budget_min, budget_max, created_at')
                .eq('status', 'open')
                .order('created_at', { ascending: false })
                .limit(5),
            [] as {
              id: string
              title: string
              company_name: string | null
              location: string | null
              is_remote: boolean | null
              budget_min: number | null
              budget_max: number | null
              created_at: string
            }[],
          ),
        ])

      const attention: AttentionItem[] = [
        ...contracts.map((c): AttentionItem => ({
          id: `contract-${c.id}`,
          kind: 'contract_sign',
          title: c.title,
          subtitle: 'Contract waiting for your signature',
          path: `/contracts/${c.id}`,
          urgent: true,
          createdAt: c.created_at,
        })),
        ...buyerOrders.map((o): AttentionItem => ({
          id: `review-${o.id}`,
          kind: 'order_review',
          title: o.title,
          subtitle: 'Delivered: review the work and release payment',
          path: `/orders/${o.id}`,
          urgent: true,
          createdAt: o.created_at,
        })),
        ...sellerOrders.map((o): AttentionItem => ({
          id: `work-${o.id}`,
          kind: 'order_work',
          title: o.title,
          subtitle: orderWorkSubtitle(o.status),
          path: `/orders/${o.id}`,
          urgent: o.status === 'pending' || o.status === 'revision_requested',
          createdAt: o.created_at,
        })),
      ]
        .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6)

      const activity: ActivityItem[] = [
        ...notifications.map((n): ActivityItem => ({
          id: `n-${n.id}`,
          kind: 'notification',
          title: n.title,
          subtitle: n.message,
          at: n.created_at,
          unread: !n.read_at,
          path: '/notifications',
        })),
        ...transactions.map((t): ActivityItem => ({
          id: `t-${t.id}`,
          kind: 'wallet',
          title: t.amount >= 0 ? 'Money received' : 'Money sent',
          subtitle: `${t.kind.replace(/_/g, ' ')}${t.status && t.status !== 'completed' ? ` · ${t.status}` : ''}`,
          at: t.created_at,
          unread: false,
          amount: t.amount,
          path: '/earn',
        })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 7)

      return {
        fullName: profile?.full_name ?? null,
        avatarUrl: profile?.profile_picture_url ?? null,
        balance: Number(financial?.[0]?.wallet_balance ?? 0),
        attention,
        activity,
        jobs: jobs.map((j) => ({
          id: j.id,
          title: j.title,
          company: j.company_name,
          location: j.location,
          isRemote: !!j.is_remote,
          budgetMin: j.budget_min,
          budgetMax: j.budget_max,
          createdAt: j.created_at,
        })),
      }
    },
  })
}
