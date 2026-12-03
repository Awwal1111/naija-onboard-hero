import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'

export interface InboxBadges {
  unreadNotifications: number
  unreadMessages: number
}

const EMPTY: InboxBadges = { unreadNotifications: 0, unreadMessages: 0 }

/**
 * Lightweight unread counters for the bottom navigation.
 * Uses head-only count queries so it is cheap to run on every screen
 * that shows the nav bar. Failures degrade to zero instead of breaking the UI.
 */
export const useInboxBadges = () => {
  const { user } = useAuth()

  const query = useQuery({
    queryKey: ['inbox-badges', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<InboxBadges> => {
      const uid = user!.id

      const [notificationsRes, chatsRes] = await Promise.all([
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid)
          .is('read_at', null),
        supabase
          .from('chats')
          .select('id')
          .or(`user1_id.eq.${uid},user2_id.eq.${uid}`)
          .limit(200),
      ])

      const chatIds = (chatsRes.data ?? []).map((chat) => chat.id)
      let unreadMessages = 0
      if (chatIds.length > 0) {
        const { count } = await supabase
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .in('chat_id', chatIds)
          .neq('sender_id', uid)
          .is('read_at', null)
        unreadMessages = count ?? 0
      }

      return {
        unreadNotifications: notificationsRes.count ?? 0,
        unreadMessages,
      }
    },
  })

  const data = query.data ?? EMPTY
  return {
    ...data,
    totalUnread: data.unreadNotifications + data.unreadMessages,
    refetch: query.refetch,
  }
}
