import React from 'react'
import { Camera, FileText, Briefcase, Calendar } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

interface CreatePostBarProps {
  profilePictureUrl?: string
  fullName?: string
  onCreatePost: () => void
}

const quickActions = [
  { icon: Camera, label: 'Photo', color: 'text-emerald-600', surface: 'hover:bg-emerald-500/10' },
  { icon: FileText, label: 'Article', color: 'text-blue-600', surface: 'hover:bg-blue-500/10' },
  { icon: Briefcase, label: 'Job', color: 'text-amber-600', surface: 'hover:bg-amber-500/10' },
  { icon: Calendar, label: 'Event', color: 'text-rose-500', surface: 'hover:bg-rose-500/10' },
]

const CreatePostBar: React.FC<CreatePostBarProps> = ({ profilePictureUrl, fullName, onCreatePost }) => {
  return (
    <section className="mx-4 mb-5 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
      <div className="flex items-center gap-3 p-4 sm:p-5">
        <Avatar className="h-11 w-11 shrink-0 ring-2 ring-primary/10">
          <AvatarImage src={profilePictureUrl} />
          <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
            {fullName?.charAt(0) || 'U'}
          </AvatarFallback>
        </Avatar>
        <button
          type="button"
          onClick={onCreatePost}
          className="flex min-h-11 min-w-0 flex-1 items-center rounded-xl border border-border/70 bg-muted/40 px-4 text-left text-sm text-muted-foreground transition hover:border-primary/40 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Share an update with the community…
        </button>
      </div>
      <div className="mx-4 border-t border-border/60" />
      <div className="grid grid-cols-4 gap-1 px-2 py-2 sm:px-4">
        {quickActions.map(({ icon: Icon, label, color, surface }) => (
          <button
            key={label}
            type="button"
            onClick={onCreatePost}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-xl px-2 py-2 text-xs font-medium text-muted-foreground transition ${surface}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${color}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default CreatePostBar
