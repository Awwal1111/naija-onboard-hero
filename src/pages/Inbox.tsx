import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import GroupMessagesTab from '@/components/GroupMessagesTab'
import CreateGroupDialog from '@/components/CreateGroupDialog'
import InboxList, { type InboxFilter } from '@/components/InboxList'
import { BottomNavBar } from '@/components/BottomNavBar'
import Notifications from '@/pages/Notifications'
import { useInboxBadges } from '@/hooks/useInboxBadges'

type TabId = InboxFilter | 'groups' | 'alerts'

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'chat', label: 'Chats' },
  { id: 'order', label: 'Orders' },
  { id: 'hire', label: 'Hiring' },
  { id: 'groups', label: 'Groups' },
  { id: 'alerts', label: 'Alerts' },
]

/** Chats, orders, hiring, groups and alerts in one place: one tab row, one merged list. */
const Inbox: React.FC = () => {
  const [params, setParams] = useSearchParams()
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const { unreadMessages, unreadNotifications } = useInboxBadges()

  const raw = params.get('tab')
  // Old links used ?tab=groups and the Messages tab; both still land somewhere sensible.
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'all'

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold">Inbox</h1>
              <p className="text-xs text-muted-foreground">
                {unreadMessages > 0 ? `${unreadMessages} unread ${unreadMessages === 1 ? 'message' : 'messages'}` : 'Chats, orders, hiring and alerts'}
              </p>
            </div>
          </div>
          <div role="tablist" aria-label="Inbox sections" className="-mx-4 mt-2 flex gap-5 overflow-x-auto px-4 [scrollbar-width:none]">
            {TABS.map((t) => {
              const active = tab === t.id
              const badge = t.id === 'alerts' && unreadNotifications > 0 ? (unreadNotifications > 9 ? '9+' : unreadNotifications) : null
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setParams(t.id === 'all' ? {} : { tab: t.id }, { replace: true })}
                  className={`flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                    active ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t.label}
                  {badge && <span className="rounded-full bg-destructive px-1.5 text-[10px] font-semibold leading-4 text-destructive-foreground">{badge}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-4">
        {tab === 'groups' ? (
          <GroupMessagesTab />
        ) : tab === 'alerts' ? (
          <Notifications embedded />
        ) : (
          <InboxList filter={tab} />
        )}
      </main>

      {/* New group / new message */}
      <button
        type="button"
        onClick={() => setShowCreateGroup(true)}
        aria-label="New group"
        className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 lg:right-8"
      >
        <Plus className="h-6 w-6" />
      </button>

      <CreateGroupDialog open={showCreateGroup} onOpenChange={setShowCreateGroup} />
      <BottomNavBar />
    </div>
  )
}

export default Inbox
