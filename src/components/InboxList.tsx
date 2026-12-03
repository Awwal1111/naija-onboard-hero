import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { Briefcase, MessageCircle, Package, Search, Sparkles } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import IntroRequestsList from '@/components/IntroRequestsList'
import InboxNeedsReply from '@/components/InboxNeedsReply'
import { useChatThreads } from '@/hooks/useChatThreads'
import { useWorkThreads, markThreadSeen } from '@/hooks/useWorkThreads'
import { useHomeSummary } from '@/hooks/useHomeSummary'
import { useUserPresence } from '@/hooks/useUserPresence'

export type InboxFilter = 'all' | 'chat' | 'order' | 'hire'

interface Row {
  key: string
  kind: 'chat' | 'order' | 'hire'
  name: string
  avatar: string | null
  context: string | null
  preview: string
  status: string | null
  at: string
  unreadCount: number
  unread: boolean
  path: string
  userId?: string
  seenId?: string
}

const EMPTY: Record<InboxFilter, string> = {
  all: 'Nothing here yet. Start a chat from someone’s profile, or place an order.',
  chat: 'No chats yet. Start connecting with professionals to begin chatting.',
  order: 'No orders yet. When you buy or sell a gig, the chat with that person shows up here.',
  hire: 'No hiring contracts yet. When you hire or get hired, they show up here.',
}

/** One merged list of chats, orders and hiring contracts, newest first. */
export const InboxList: React.FC<{ filter: InboxFilter }> = ({ filter }) => {
  const navigate = useNavigate()
  const { isUserOnline } = useUserPresence()
  const chats = useChatThreads()
  const work = useWorkThreads()
  const home = useHomeSummary()
  const [query, setQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  const loading = chats.isLoading || work.isLoading

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    for (const c of chats.data ?? []) {
      out.push({
        key: `chat-${c.id}`,
        kind: 'chat',
        name: c.name,
        avatar: c.avatar,
        context: null,
        preview: c.lastMessage,
        status: null,
        at: c.at,
        unreadCount: c.unreadCount,
        unread: c.unreadCount > 0,
        path: `/chat/${c.otherUserId}`,
        userId: c.otherUserId,
      })
    }
    for (const t of work.data ?? []) {
      out.push({
        key: `${t.kind}-${t.id}`,
        kind: t.kind,
        name: t.otherName,
        avatar: t.otherAvatar,
        context: `${t.kind === 'order' ? 'Order' : 'Hire'} · ${t.title}`,
        preview: t.lastMessage,
        status: t.statusLabel,
        at: t.lastAt,
        unreadCount: t.unread ? 1 : 0,
        unread: t.unread,
        path: t.path,
        seenId: t.kind === 'order' ? t.id : undefined,
      })
    }
    return out.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  }, [chats.data, work.data])

  const needsReplyPaths = useMemo(() => new Set((home.data?.attention ?? []).map((a) => a.path)), [home.data])

  const q = query.trim().toLowerCase()
  const visible = rows.filter((r) => {
    if (filter !== 'all' && r.kind !== filter) return false
    if (unreadOnly && !r.unread) return false
    // Items already pinned in "Needs your reply" are not repeated on the main list.
    if (filter === 'all' && !q && needsReplyPaths.has(r.path)) return false
    if (q && !`${r.name} ${r.context ?? ''} ${r.preview}`.toLowerCase().includes(q)) return false
    return true
  })

  const open = (r: Row) => {
    if (r.seenId) markThreadSeen(r.seenId)
    navigate(r.path)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, orders, contracts…"
            className="h-10 rounded-full pl-9"
          />
        </div>
        <button
          type="button"
          aria-pressed={unreadOnly}
          onClick={() => setUnreadOnly((v) => !v)}
          className={`h-10 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors ${
            unreadOnly ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-accent'
          }`}
        >
          Unread
        </button>
      </div>

      {filter === 'all' && !q && !unreadOnly && <InboxNeedsReply limit={2} />}
      {(filter === 'all' || filter === 'chat') && !q && (
        <>
          <button
            type="button"
            onClick={() => navigate('/chat/copilot')}
            className="flex w-full items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-left hover:bg-primary/10"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">NaijaLancers Copilot</span>
              <span className="block text-xs text-muted-foreground">Your AI freelancing partner</span>
            </span>
          </button>
          <IntroRequestsList />
        </>
      )}

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[68px] w-full rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {q || unreadOnly ? 'Nothing matches.' : EMPTY[filter]}
        </p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {visible.map((r) => {
            const Icon = r.kind === 'chat' ? MessageCircle : r.kind === 'order' ? Package : Briefcase
            return (
              <button key={r.key} type="button" onClick={() => open(r)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent">
                <span className="relative shrink-0">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={r.avatar ?? undefined} alt="" />
                    <AvatarFallback>{r.name.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {r.userId && isUserOnline(r.userId) && (
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-green-500" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${r.unread ? 'font-semibold' : 'font-medium'}`}>{r.name}</span>
                    <span className={`shrink-0 text-[11px] ${r.unread ? 'font-medium text-primary' : 'text-muted-foreground'}`}>
                      {formatDistanceToNow(new Date(r.at), { addSuffix: false })}
                    </span>
                  </span>
                  {r.context && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Icon className="h-3 w-3 shrink-0" />
                      <span className="truncate">{r.context}</span>
                    </span>
                  )}
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${r.unread ? 'text-foreground' : 'text-muted-foreground'}`}>{r.preview}</span>
                    {r.unreadCount > 0 && r.kind === 'chat' ? (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
                        {r.unreadCount > 9 ? '9+' : r.unreadCount}
                      </span>
                    ) : r.status ? (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${r.unread ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                        {r.status}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default InboxList
