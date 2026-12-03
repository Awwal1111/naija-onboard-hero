import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import MessagesTab from '@/components/MessagesTab'
import GroupMessagesTab from '@/components/GroupMessagesTab'
import CreateGroupDialog from '@/components/CreateGroupDialog'
import { BottomNavBar } from '@/components/BottomNavBar'
import Notifications from '@/pages/Notifications'
import InboxNeedsReply from '@/components/InboxNeedsReply'
import WorkThreadList from '@/components/WorkThreadList'
import { useInboxBadges } from '@/hooks/useInboxBadges'

/**
 * Chat and alerts in one place. Reuses the existing chat tabs so nothing is rebuilt;
 * notifications live in the Alerts tab (the /notifications page still works).
 */
const Inbox: React.FC = () => {
  const [params, setParams] = useSearchParams()
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const { unreadMessages, unreadNotifications } = useInboxBadges()

  const rawTab = params.get('tab')
  const tab = rawTab === 'groups' || rawTab === 'alerts' ? rawTab : 'messages'
  type Chip = 'all' | 'unread' | 'orders' | 'hiring'
  const [chip, setChip] = useState<Chip>('all')
  const unreadOnly = chip === 'unread'

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">Inbox</h1>
            <p className="text-xs text-muted-foreground">
              {unreadMessages > 0 ? `${unreadMessages} unread ${unreadMessages === 1 ? 'message' : 'messages'}` : 'Chats, orders, hiring and alerts'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {tab === 'groups' && (
              <Button size="sm" onClick={() => setShowCreateGroup(true)}>
                <Plus className="mr-1 h-4 w-4" /> Group
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-4">
        <Tabs value={tab} onValueChange={(value) => setParams(value === 'messages' ? {} : { tab: value }, { replace: true })}>
          <TabsList className="mb-4 grid w-full grid-cols-3">
            <TabsTrigger value="messages">
              Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
            </TabsTrigger>
            <TabsTrigger value="groups">Groups</TabsTrigger>
            <TabsTrigger value="alerts">
              Alerts{unreadNotifications > 0 ? ` (${unreadNotifications > 9 ? '9+' : unreadNotifications})` : ''}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="messages" className="mt-0">
            <InboxNeedsReply />
            <div className="mb-3 flex gap-2">
              {([['all', 'All'], ['unread', 'Unread'], ['orders', 'Orders'], ['hiring', 'Hiring']] as [Chip, string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setChip(value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    chip === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {chip === 'orders' && <WorkThreadList kind="order" />}
            {chip === 'hiring' && <WorkThreadList kind="hire" />}
            {chip === 'all' && <WorkThreadList limit={4} onSeeAll={() => setChip('orders')} />}
            {chip === 'unread' && <WorkThreadList unreadOnly />}
            {(chip === 'all' || chip === 'unread') && (
              <MessagesTab unreadOnly={unreadOnly} />
            )}
          </TabsContent>
          <TabsContent value="groups" className="mt-0">
            <GroupMessagesTab />
          </TabsContent>
          <TabsContent value="alerts" className="mt-0">
            <Notifications embedded />
          </TabsContent>
        </Tabs>
      </main>

      <CreateGroupDialog open={showCreateGroup} onOpenChange={setShowCreateGroup} />
      <BottomNavBar />
    </div>
  )
}

export default Inbox
