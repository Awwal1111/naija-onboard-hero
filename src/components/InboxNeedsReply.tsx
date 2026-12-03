import React from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSignature, Package, CheckCircle2, ChevronRight, type LucideIcon } from 'lucide-react'
import { useHomeSummary, type AttentionKind } from '@/hooks/useHomeSummary'

const ICON: Record<AttentionKind, LucideIcon> = {
  order_work: Package,
  order_review: CheckCircle2,
  contract_sign: FileSignature,
}

/** Things waiting on the user (contracts to sign, orders to deliver or review), above the chat list. */
export const InboxNeedsReply: React.FC = () => {
  const navigate = useNavigate()
  const { data } = useHomeSummary()
  const items = (data?.attention ?? []).slice(0, 3)
  if (items.length === 0) return null

  return (
    <section aria-label="Needs your reply" className="mb-4">
      <h2 className="mb-2 px-1 text-sm font-semibold">Needs your reply</h2>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-primary/20 bg-primary/5">
        {items.map((item) => {
          const Icon = ICON[item.kind]
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-primary/10"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default InboxNeedsReply
