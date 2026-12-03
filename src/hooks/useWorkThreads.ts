import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'

export type ThreadKind = 'order' | 'hire'

export interface WorkThread {
  id: string
  kind: ThreadKind
  title: string
  otherName: string
  otherAvatar: string | null
  /** Plain-language state, e.g. "In progress" or "Needs your signature". */
  statusLabel: string
  lastMessage: string
  lastAt: string
  /** The last order message came from the other person after the user last opened the thread. */
  unread: boolean
  path: string
}

const ORDER_STATUS: Record<string, string> = {
  pending: 'New order',
  accepted: 'Accepted',
  in_progress: 'In progress',
  revision_requested: 'Revision asked',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const HIRE_STATUS: Record<string, string> = {
  pending_expert_signature: 'Waiting for expert to sign',
  pending_client_signature: 'Waiting for client to sign',
  active: 'Active',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const SEEN_KEY = 'nl-thread-seen'

const readSeen = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}')
  } catch {
    return {}
  }
}

/** Call when the user opens an order thread so it stops showing as unread. */
export const markThreadSeen = (id: string) => {
  try {
    const seen = readSeen()
    seen[id] = new Date().toISOString()
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
  } catch {
    /* storage can be unavailable; unread dot just stays */
  }
}

async function safe<T>(run: () => PromiseLike<{ data: T | null; error: unknown }>, fallback: T): Promise<T> {
  try {
    const { data, error } = await run()
    return error ? fallback : (data ?? fallback)
  } catch {
    return fallback
  }
}

/** Order and hiring conversations, so they show up in the Inbox beside normal chats. */
export const useWorkThreads = () => {
  const { user } = useAuth()

  return useQuery({
    queryKey: ['work-threads', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<WorkThread[]> => {
      const uid = user!.id

      const [orders, contracts] = await Promise.all([
        safe(
          () =>
            supabase
              .from('gig_orders')
              .select('id, title, status, buyer_id, seller_id, created_at, updated_at')
              .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`)
              .order('updated_at', { ascending: false })
              .limit(40),
          [] as any[],
        ),
        safe(
          () =>
            supabase
              .from('hire_contracts')
              .select('id, title, status, client_id, expert_id, created_at, updated_at')
              .or(`client_id.eq.${uid},expert_id.eq.${uid}`)
              .order('updated_at', { ascending: false })
              .limit(40),
          [] as any[],
        ),
      ])

      const orderIds = orders.map((o: any) => o.id)
      const messages = orderIds.length
        ? await safe(
            () =>
              supabase
                .from('gig_order_messages')
                .select('order_id, sender_id, message, created_at')
                .in('order_id', orderIds)
                .order('created_at', { ascending: false })
                .limit(300),
            [] as any[],
          )
        : []
      const lastByOrder = new Map<string, any>()
      for (const m of messages) if (!lastByOrder.has(m.order_id)) lastByOrder.set(m.order_id, m)

      const otherIds = Array.from(
        new Set([
          ...orders.map((o: any) => (o.buyer_id === uid ? o.seller_id : o.buyer_id)),
          ...contracts.map((c: any) => (c.client_id === uid ? c.expert_id : c.client_id)),
        ]),
      ).filter(Boolean)
      const profiles = otherIds.length
        ? await safe(
            () => supabase.from('profiles').select('user_id, full_name, profile_picture_url').in('user_id', otherIds),
            [] as any[],
          )
        : []
      const profileMap = new Map(profiles.map((p: any) => [p.user_id, p]))
      const seen = readSeen()

      const orderThreads: WorkThread[] = orders.map((o: any) => {
        const otherId = o.buyer_id === uid ? o.seller_id : o.buyer_id
        const other = profileMap.get(otherId)
        const last = lastByOrder.get(o.id)
        const fromOther = !!last && last.sender_id !== uid
        return {
          id: o.id,
          kind: 'order',
          title: o.title,
          otherName: other?.full_name ?? 'NaijaLancers user',
          otherAvatar: other?.profile_picture_url ?? null,
          statusLabel: ORDER_STATUS[o.status] ?? o.status,
          lastMessage: last ? `${last.sender_id === uid ? 'You: ' : ''}${last.message}` : 'No messages yet. Say hello.',
          lastAt: last?.created_at ?? o.updated_at ?? o.created_at,
          unread: fromOther && (!seen[o.id] || new Date(last.created_at) > new Date(seen[o.id])),
          path: `/orders/${o.id}`,
        }
      })

      const hireThreads: WorkThread[] = contracts.map((c: any) => {
        const otherId = c.client_id === uid ? c.expert_id : c.client_id
        const other = profileMap.get(otherId)
        const needsMe =
          (c.status === 'pending_expert_signature' && c.expert_id === uid) ||
          (c.status === 'pending_client_signature' && c.client_id === uid)
        return {
          id: c.id,
          kind: 'hire',
          title: c.title,
          otherName: other?.full_name ?? 'NaijaLancers user',
          otherAvatar: other?.profile_picture_url ?? null,
          statusLabel: needsMe ? 'Needs your signature' : (HIRE_STATUS[c.status] ?? c.status),
          lastMessage: needsMe ? 'Open the contract to review and sign' : 'Open the contract for details',
          lastAt: c.updated_at ?? c.created_at,
          unread: needsMe,
          path: `/contracts/${c.id}`,
        }
      })

      return [...orderThreads, ...hireThreads].sort(
        (a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime(),
      )
    },
  })
}
