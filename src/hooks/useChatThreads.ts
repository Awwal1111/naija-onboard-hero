import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'

export interface ChatThread {
  id: string
  otherUserId: string
  name: string
  avatar: string | null
  lastMessage: string
  at: string
  unreadCount: number
}

/** Direct 1:1 chats for the Inbox list (same data MessagesTab shows, as a shared query). */
export const useChatThreads = () => {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['chat-threads', user?.id],
    enabled: !!user,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<ChatThread[]> => {
      const uid = user!.id
      const { data: chatRows, error } = await supabase
        .from('chats')
        .select('id, user1_id, user2_id, updated_at')
        .or(`user1_id.eq.${uid},user2_id.eq.${uid}`)
        .order('updated_at', { ascending: false })
        .limit(100)
      if (error) throw error
      if (!chatRows?.length) return []

      const chatIds = chatRows.map((c) => c.id)
      const otherIds = Array.from(new Set(chatRows.map((c) => (c.user1_id === uid ? c.user2_id : c.user1_id))))

      const [profilesRes, messagesRes, unreadRes] = await Promise.all([
        supabase.from('profiles').select('user_id, full_name, username, profile_picture_url').in('user_id', otherIds),
        supabase
          .from('messages')
          .select('chat_id, content, created_at')
          .in('chat_id', chatIds)
          .order('created_at', { ascending: false })
          .limit(chatIds.length * 4),
        supabase.from('messages').select('chat_id').in('chat_id', chatIds).neq('sender_id', uid).is('read_at', null).limit(500),
      ])

      const profiles = new Map<string, any>((profilesRes.data || []).map((p: any) => [p.user_id, p]))
      const last = new Map<string, string>()
      ;(messagesRes.data || []).forEach((m: any) => {
        if (!last.has(m.chat_id)) last.set(m.chat_id, m.content)
      })
      const unread = new Map<string, number>()
      ;(unreadRes.data || []).forEach((m: any) => unread.set(m.chat_id, (unread.get(m.chat_id) || 0) + 1))

      return chatRows
        .filter((c) => last.has(c.id))
        .map((c) => {
          const otherId = c.user1_id === uid ? c.user2_id : c.user1_id
          const p = profiles.get(otherId)
          return {
            id: c.id,
            otherUserId: otherId,
            name: p?.full_name?.trim() || p?.username?.trim() || 'NaijaLancers Member',
            avatar: p?.profile_picture_url ?? null,
            lastMessage: last.get(c.id) ?? '',
            at: c.updated_at,
            unreadCount: unread.get(c.id) || 0,
          }
        })
    },
  })

  // New messages refresh the list (throttled so a burst causes one refetch).
  useEffect(() => {
    if (!user) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const channel = supabase
      .channel(`inbox-chats-${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        if (timer) return
        timer = setTimeout(() => {
          timer = null
          void queryClient.invalidateQueries({ queryKey: ['chat-threads', user.id] })
          void queryClient.invalidateQueries({ queryKey: ['inbox-badges'] })
        }, 3000)
      })
      .subscribe()
    return () => {
      if (timer) clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [user, queryClient])

  return query
}
