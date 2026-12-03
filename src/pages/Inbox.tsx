import React, { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bell, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import MessagesTab from '@/components/MessagesTab'
import GroupMessagesTab from '@/components/GroupMessagesTab'
import CreateGroupDialog from '@/components/CreateGroupDialog'
import { BottomNavBar } from '@/components/BottomNavBar'
import { useInboxBadges } from '@/hooks/useInboxBadges'

/**
 * Chat and alerts in one place. Reuses the existing chat tabs so nothing is rebuilt;
 * the full notification list stays on /notifications, linked from here.
 */
const Inbox: React.FC = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const { unreadMessages, unreadNotifications } = useInboxBadges()

  const tab = params.get('tab') === 'groups' ? 'groups' : 'messages'

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-bold">Inbox</h1>
            <p className="text-xs text-muted-foreground">
              {unreadMessages > 0 ? `${unreadMessages} unread ${unreadMessages === 1 ? 'message' : 'messages'}` : 'Messages and groups'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {tab === 'groups' && (
              <Button size="sm" onClick={() => setShowCreateGroup(true)}>
                <Plus className="mr-1 h-4 w-4" /> Group
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => navigate('/notifications')}
              aria-label={unreadNotifications > 0 ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
            >
              <Bell className="h-5 w-5" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-4">
        <Tabs value={tab} onValueChange={(value) => setParams(value === 'groups' ? { tab: 'groups' } : {}, { replace: true })}>
          <TabsList className="mb-4 grid w-full grid-cols-2">
            <TabsTrigger value="messages">
              Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
            </TabsTrigger>
            <TabsTrigger value="groups">Groups</TabsTrigger>
          </TabsList>
          <TabsContent value="messages" className="mt-0">
            <MessagesTab />
          </TabsContent>
          <TabsContent value="groups" className="mt-0">
            <GroupMessagesTab />
          </TabsContent>
        </Tabs>
      </main>

      <CreateGroupDialog open={showCreateGroup} onOpenChange={setShowCreateGroup} />
      <BottomNavBar />
    </div>
  )
}

export default Inbox
