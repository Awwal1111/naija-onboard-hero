import React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bot,
  Briefcase,
  ChevronRight,
  FileText,
  FolderKanban,
  PlusCircle,
  Search,
  ShoppingBag,
  Download,
  Sparkles,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { BottomNavBar } from '@/components/BottomNavBar'
import { useRoleFeatures } from '@/hooks/useRoleFeatures'

interface WorkLink {
  label: string
  description: string
  path: string
  icon: LucideIcon
}

const Group: React.FC<{ title: string; links: WorkLink[] }> = ({ title, links }) => {
  const navigate = useNavigate()
  if (links.length === 0) return null
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-semibold tracking-tight">{title}</h2>
      <Card>
        <CardContent className="divide-y divide-border p-0">
          {links.map((link) => (
            <button
              key={link.path + link.label}
              type="button"
              onClick={() => navigate(link.path)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/60"
            >
              <span className="rounded-lg bg-primary/10 p-2 text-primary">
                <link.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{link.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{link.description}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </CardContent>
      </Card>
    </section>
  )
}

/** One place for everything about getting work done: finding it, offering it and tracking it. */
const Work: React.FC = () => {
  const { isFreelancer, isClient } = useRoleFeatures()

  const find: WorkLink[] = [
    { label: 'Browse jobs', description: 'Open roles and projects', path: '/jobs?tab=jobs', icon: Search },
    { label: 'Local Daily Jobs', description: 'Verified vacancies from external employers', path: '/daily-jobs', icon: Search },
    { label: 'Browse gigs', description: 'Ready-to-buy services', path: '/gigs', icon: Briefcase },
    { label: 'Find experts', description: 'Verified professionals', path: '/experts', icon: Users },
    { label: 'Marketplace', description: 'Browse physical goods and seller listings', path: '/marketplace', icon: ShoppingBag },
    { label: 'Digital products', description: 'Browse ebooks, templates and downloads', path: '/digital-products', icon: Download },
  ]

  const hire: WorkLink[] = [
    { label: 'My job posts', description: 'Review applicants and manage your job listings', path: '/jobs?tab=my-posts', icon: Briefcase },
    { label: 'Post a job', description: 'Get proposals from freelancers', path: '/post-job', icon: PlusCircle },
    { label: 'Hiring hub', description: 'Manage your hires and proposals', path: '/client-dashboard', icon: Target },
  ]

  const sell: WorkLink[] = [
    { label: 'Post a gig', description: 'Offer a service people can order', path: '/post-gig', icon: Sparkles },
    { label: 'My gigs', description: 'Edit and track your services', path: '/my-gigs', icon: Briefcase },
  ]

  const track: WorkLink[] = [
    { label: 'Orders', description: 'Deliveries, revisions and payments', path: '/orders', icon: FileText },
    { label: 'Workrooms', description: 'Collaborate with your team', path: '/workrooms', icon: FolderKanban },
  ]

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <h1 className="text-lg font-bold">Work</h1>
          <p className="text-xs text-muted-foreground">Find work, hire talent and keep projects moving</p>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-5">
        <Group title="Track" links={track} />
        <Group title="Find" links={find} />
        {isClient && <Group title="Hire" links={hire} />}
        {isFreelancer && <Group title="Sell your skills" links={sell} />}
      </main>

      <BottomNavBar />
    </div>
  )
}

export default Work
