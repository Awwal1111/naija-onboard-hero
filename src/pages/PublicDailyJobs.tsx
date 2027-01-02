import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Helmet } from 'react-helmet-async'
import { formatDistanceToNow, format } from 'date-fns'
import { ArrowLeft, BriefcaseBusiness, CalendarDays, ExternalLink, Globe2, MapPin, Search, Wifi } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { BottomNavBar } from '@/components/BottomNavBar'

type Eligibility = 'nigeria' | 'worldwide' | 'selected_countries' | 'unknown'
type WorkArrangement = 'onsite' | 'hybrid' | 'remote'

interface ExternalJob {
  id: string
  title: string
  company_name: string
  description: string
  location: string | null
  country_code: string | null
  work_arrangement: WorkArrangement
  employment_type: string | null
  experience_level: string | null
  required_skills: string[] | null
  source_name: string
  source_url: string
  application_url: string
  eligibility: Eligibility
  selected_countries: string[] | null
  salary_text: string | null
  posted_at: string | null
  deadline_at: string | null
  last_verified_at: string | null
  expires_at: string | null
  boost_amount: number | null
  boost_expires_at: string | null
}

type Filter = 'all' | 'nigeria' | 'remote'

const eligibilityLabel: Record<Eligibility, string> = {
  nigeria: 'Nigeria eligible',
  worldwide: 'Worldwide applicants',
  selected_countries: 'Selected countries',
  unknown: 'Eligibility not confirmed',
}

const ExternalJobCard: React.FC<{ job: ExternalJob }> = ({ job }) => (
  <Card className="overflow-hidden">
    <CardContent className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {job.boost_expires_at && new Date(job.boost_expires_at) > new Date() && <Badge>Promoted</Badge>}
            <Badge variant="secondary">External opportunity</Badge>
            <Badge variant={job.eligibility === 'unknown' ? 'outline' : 'default'}>
              {eligibilityLabel[job.eligibility]}
            </Badge>
            {job.eligibility === 'selected_countries' && job.selected_countries?.length ? (
              <span className="text-xs text-muted-foreground">Eligible countries: {job.selected_countries.join(', ')}</span>
            ) : null}
          </div>
          <h2 className="text-lg font-semibold leading-snug">{job.title}</h2>
          <p className="mt-1 text-sm font-medium text-muted-foreground">{job.company_name}</p>
        </div>
        <Badge variant="outline" className="shrink-0 capitalize">{job.work_arrangement}</Badge>
      </div>

      <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted-foreground line-clamp-4">
        {job.description}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {job.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location}</span>}
        {job.employment_type && <span className="inline-flex items-center gap-1"><BriefcaseBusiness className="h-3.5 w-3.5" />{job.employment_type}</span>}
        {job.salary_text && <span className="font-medium text-foreground">{job.salary_text}</span>}
      </div>

      {job.required_skills?.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {job.required_skills.slice(0, 6).map(skill => <Badge key={skill} variant="outline" className="text-xs">{skill}</Badge>)}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>Source: {job.source_name}</p>
          {job.posted_at && <p>Posted {formatDistanceToNow(new Date(job.posted_at), { addSuffix: true })}</p>}
          {job.deadline_at && <p className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Deadline {format(new Date(job.deadline_at), 'd MMM yyyy')}</p>}
          {job.last_verified_at && <p>Last checked {format(new Date(job.last_verified_at), 'd MMM yyyy')}</p>}
        </div>
        <Button asChild>
          <a href={job.application_url} target="_blank" rel="noopener noreferrer">
            Apply on employer site <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        This vacancy is provided by an external source. Applications go directly to the original employer, not through NaijaLancers.
      </p>
    </CardContent>
  </Card>
)

const PublicDailyJobs: React.FC = () => {
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')

  const { data: jobs = [], isLoading, isError } = useQuery({
    queryKey: ['external-job-listings'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('external_job_listings')
        .select('*')
        .eq('status', 'published')
        .order('boost_expires_at', { ascending: false, nullsFirst: false })
        .order('boost_amount', { ascending: false })
        .order('posted_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return (data ?? []) as ExternalJob[]
    },
    staleTime: 1000 * 60 * 5,
  })

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase()
    return jobs.filter(job => {
      const eligibleInNigeria =
        job.eligibility === 'nigeria' ||
        job.eligibility === 'worldwide' ||
        (job.eligibility === 'selected_countries' && (job.selected_countries ?? []).includes('NG'))
      const matchesFilter =
        filter === 'all' ||
        (filter === 'nigeria' && eligibleInNigeria) ||
        (filter === 'remote' && job.work_arrangement === 'remote')
      const matchesSearch = !query || [
        job.title, job.company_name, job.description, job.location ?? '', ...(job.required_skills ?? []),
      ].join(' ').toLowerCase().includes(query)
      return matchesFilter && matchesSearch
    })
  }, [jobs, filter, search])

  return (
    <>
      <Helmet>
        <title>Local Daily Jobs & Remote Vacancies | NaijaLancers</title>
        <meta name="description" content="Discover verified Nigerian vacancies and international remote jobs. Apply directly with the original employer." />
        <link rel="canonical" href="https://naijalancers.name.ng/daily-jobs" />
      </Helmet>
      <div className="min-h-screen bg-background pb-24">
        <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" asChild><Link to="/work" aria-label="Back to Work"><ArrowLeft className="h-5 w-5" /></Link></Button>
            <div>
              <h1 className="text-lg font-bold">Local Daily Jobs</h1>
              <p className="text-xs text-muted-foreground">External vacancies from employers and trusted job sources</p>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl space-y-5 px-4 py-5">
          <section className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2 font-semibold"><Globe2 className="h-5 w-5 text-primary" />Find work beyond the marketplace</div>
            <p className="mt-2 text-sm text-muted-foreground">
              Explore opportunities across Nigeria and remote roles. Every listing is separate from client-posted jobs and freelance gigs. Applications open on the original employer's website.
            </p>
          </section>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search job title, company or skill" className="pl-9" />
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter external jobs">
            {([
              ['all', 'All vacancies'],
              ['nigeria', 'Nigeria eligible'],
              ['remote', 'Remote jobs'],
            ] as const).map(([value, label]) => (
              <Button key={value} size="sm" variant={filter === value ? 'default' : 'outline'} onClick={() => setFilter(value)}>{label}</Button>
            ))}
          </div>

          {isLoading ? (
            <div className="space-y-3">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-48 rounded-xl" />)}</div>
          ) : isError ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">Daily jobs are temporarily unavailable. Please try again later.</CardContent></Card>
          ) : filteredJobs.length ? (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">{filteredJobs.length} {filteredJobs.length === 1 ? 'vacancy' : 'vacancies'} found</p>
              {filteredJobs.map(job => <ExternalJobCard key={job.id} job={job} />)}
            </div>
          ) : (
            <Card><CardContent className="p-8 text-center">
              <Wifi className="mx-auto h-8 w-8 text-muted-foreground" />
              <h2 className="mt-3 font-semibold">No published vacancies yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">New verified opportunities will appear here. Check back soon.</p>
            </CardContent></Card>
          )}
        </main>
        <BottomNavBar />
      </div>
    </>
  )
}

export default PublicDailyJobs
