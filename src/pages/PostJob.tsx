import React from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CreateJobPostDialog } from '@/components/CreateJobPostDialog'
import { BlogTip } from '@/components/BlogTip'

/**
 * Full-page wrapper for posting a real Job (job_posts table).
 * Distinct from PostGig (jobs_services) which is a service listing.
 */
const PostJob = () => {
  const navigate = useNavigate()
  const [open, setOpen] = React.useState(true)

  const returnToJobs = () => navigate('/jobs?tab=jobs')

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) returnToJobs()
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-background border-b border-border px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2">
          <ArrowLeft className="h-5 w-5 text-muted-foreground" />
        </button>
        <h1 className="font-semibold">Post a Job</h1>
        <div className="w-5" />
      </header>

      <div className="px-4 sm:px-6 py-8 max-w-2xl mx-auto">
        <div className="text-center mb-6">
          <h2 className="text-lg font-semibold mb-2">Hire talent on NaijaLancers</h2>
          <p className="text-sm text-muted-foreground">
            Describe what you need. Freelancers will apply and you'll review them in your Job dashboard.
          </p>
        </div>
        <div className="space-y-2">
          <BlogTip
            slug="how-to-post-a-good-job-hire-fast-nigeria"
            title="How to post a job that attracts top freelancers (not spam)"
            subtitle="Budget signals, required fields, and screening filters that work."
          />
          <BlogTip
            slug="client-guide-choose-right-freelancer-nigeria"
            title="A client's guide to choosing the right freelancer"
            subtitle="10 signals that separate a freelancer who delivers from one who disappears."
          />
        </div>
      </div>

      <CreateJobPostDialog
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={returnToJobs}
      />
    </div>
  )
}

export default PostJob
