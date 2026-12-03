import React from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { Briefcase, Package } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useWorkThreads, markThreadSeen, type ThreadKind, type WorkThread } from '@/hooks/useWorkThreads'

interface Props {
  /** Limit to one kind; omit for both. */
  kind?: ThreadKind
  unreadOnly?: boolean
  /** Show only the newest N (used on the "All" view). */
  limit?: number
  onSeeAll?: () => void
}

const EMPTY: Record<ThreadKind | 'all', string> = {
  order: 'No orders yet. When you buy or sell a gig, the chat with that person shows up here.',
  hire: 'No hiring contracts yet. When you hire or get hired, they show up here.',
  all: '',
}

export const WorkThreadList: React.FC<Props> = ({ kind, unreadOnly, limit, onSeeAll }) => {
  const navigate = useNavigate()
  const { data, isLoading } = useWorkThreads()

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  let threads = (data ?? []).filter((t) => (!kind || t.kind === kind) && (!unreadOnly || t.unread))
  const total = threads.length
  if (limit) threads = threads.slice(0, limit)

  if (threads.length === 0) {
    if (!kind) return null
    return <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{unreadOnly ? 'Nothing unread.' : EMPTY[kind]}</p>
  }

  const open = (t: WorkThread) => {
    if (t.kind === 'order') markThreadSeen(t.id)
    navigate(t.path)
  }

  return (
    <section className="mb-4">
      {!kind && (
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">Orders and hiring</h2>
          {onSeeAll && total > threads.length && (
            <button type="button" onClick={onSeeAll} className="text-xs font-medium text-primary hover:underline">
              See all {total}
            </button>
          )}
        </div>
      )}
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {threads.map((t) => (
          <button key={`${t.kind}-${t.id}`} type="button" onClick={() => open(t)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-accent">
            <Avatar className="h-11 w-11 shrink-0">
              <AvatarImage src={t.otherAvatar ?? undefined} alt="" />
              <AvatarFallback>{t.otherName.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate text-sm ${t.unread ? 'font-semibold' : 'font-medium'}`}>{t.otherName}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{formatDistanceToNow(new Date(t.lastAt), { addSuffix: true })}</span>
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                {t.kind === 'order' ? <Package className="h-3 w-3 shrink-0" /> : <Briefcase className="h-3 w-3 shrink-0" />}
                <span className="truncate">{t.kind === 'order' ? 'Order' : 'Hire'} · {t.title}</span>
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2">
                <span className={`truncate text-xs ${t.unread ? 'text-foreground' : 'text-muted-foreground'}`}>{t.lastMessage}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${t.unread ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>{t.statusLabel}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default WorkThreadList
