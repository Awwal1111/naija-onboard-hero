import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { Resend } from 'npm:resend@4.0.0'

const resend = new Resend(Deno.env.get('RESEND_API_KEY') ?? '')
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-internal-function-token',
}
const MAX_RECIPIENTS_PER_RUN = 150
const JOB_LOOKBACK_DAYS = 30
const MAX_JOBS_PER_EMAIL = 5

type Profile = {
  user_id: string
  full_name: string | null
  profession: string | null
  state_name: string | null
  lga_name: string | null
  user_mode: string | null
  email_notifications: boolean | null
  last_login_at: string | null
  last_login: string | null
  last_signin_date: string | null
  created_at: string
}
type Job = {
  id: string
  title: string
  description: string
  company_name: string | null
  location: string | null
  required_skills: string[] | null
  is_remote: boolean | null
  job_type: string | null
  budget_min: number | null
  budget_max: number | null
  currency: string | null
  created_at: string
  application_deadline?: string | null
}
type SkillRow = { user_id: string; skill_category: string | null }

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!)
}
function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim()
}
const STOP_WORDS = new Set(['and', 'the', 'for', 'with', 'from', 'you', 'your', 'work', 'job', 'jobs', 'role', 'roles', 'need', 'needed', 'looking', 'experience', 'years', 'skills', 'skill'])

function tokenize(values: string[]): string[] {
  return values.flatMap((value) => normalize(value).split(/\\s+/))
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
}

function getMatchScore(profile: Profile, skills: string[], job: Job): number {
  const profileTokens = new Set(tokenize([profile.profession ?? '', ...skills]))
  const jobTokens = new Set(tokenize([job.title, job.description, job.company_name ?? '', ...(job.required_skills ?? [])]))
  const requiredTokens = new Set(tokenize(job.required_skills ?? []))
  const matchedTokens = [...profileTokens].filter((token) => jobTokens.has(token))
  const requiredSkillMatches = matchedTokens.filter((token) => requiredTokens.has(token)).length
  let score = Math.min(70, matchedTokens.length * 25) + Math.min(20, requiredSkillMatches * 10)
  if (profile.state_name && job.location && normalize(job.location).includes(normalize(profile.state_name))) score += 12
  if (profile.lga_name && job.location && normalize(job.location).includes(normalize(profile.lga_name))) score += 8
  if (job.is_remote) score += 5
  return Math.min(score, 100)
}
function formatBudget(job: Job): string {
  if (job.budget_min == null && job.budget_max == null) return 'Budget negotiable'
  const currency = job.currency || 'NGN'
  const fmt = (amount: number) => new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(amount)
  if (job.budget_min != null && job.budget_max != null) return `${currency} ${fmt(job.budget_min)}–${fmt(job.budget_max)}`
  return `${currency} ${fmt((job.budget_min ?? job.budget_max)!)}`
}
async function isInternalFunctionRequest(req: Request, client: any): Promise<boolean> {
  const token = req.headers.get('x-internal-function-token')
  if (!token || token.length < 32 || token.length > 256) return false
  const { data, error } = await client.rpc('verify_internal_function_token', { p_token: token })
  return !error && data === true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )
  if (!(await isInternalFunctionRequest(req, supabase))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const cutoff = new Date(Date.now() - JOB_LOOKBACK_DAYS * 86400000).toISOString()
    const [profilesRes, jobsRes] = await Promise.all([
      supabase.from('profiles')
        .select('user_id, full_name, profession, state_name, lga_name, user_mode, email_notifications, last_login_at, last_login, last_signin_date, created_at')
        .eq('email_notifications', true)
        .in('user_mode', ['freelancer', 'both'])
        .lte('created_at', new Date(Date.now() - 7 * 86400000).toISOString())
        .order('created_at', { ascending: true })
        .limit(5000),
      supabase.from('job_posts')
        .select('id, title, description, company_name, location, required_skills, is_remote, job_type, budget_min, budget_max, currency, created_at, application_deadline')
        .eq('status', 'open')
        .eq('moderation_status', 'approved')
        .gte('created_at', cutoff)
        .order('created_at', { ascending: false })
        .limit(500),
    ])
    if (profilesRes.error) throw profilesRes.error
    if (jobsRes.error) throw jobsRes.error
    const inactivityCutoff = Date.now() - 7 * 86400000
    const profiles = ((profilesRes.data ?? []) as Profile[]).filter((profile) => {
      const lastActivity = profile.last_login_at || profile.last_login || profile.last_signin_date || profile.created_at
      const activityTime = Date.parse(lastActivity)
      return Number.isFinite(activityTime) && activityTime <= inactivityCutoff
    })
    const jobs = ((jobsRes.data ?? []) as Job[]).filter((job) => {
      // Do not promote jobs whose application deadline has already passed.
      return !job.application_deadline || Date.parse(job.application_deadline) > Date.now()
    })
    if (!profiles.length || !jobs.length) {
      return new Response(JSON.stringify({ success: true, eligible: profiles.length, jobs: jobs.length, sent: 0, reason: 'No eligible users or recent approved jobs' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userIds = profiles.map((p) => p.user_id)
    const jobIds = jobs.map((j) => j.id)
    const skillRows: SkillRow[] = []
    for (let i = 0; i < userIds.length; i += 500) {
      const { data, error } = await supabase.from('expert_applications')
        .select('user_id, skill_category')
        .eq('status', 'approved')
        .in('user_id', userIds.slice(i, i + 500))
      if (error) throw error
      skillRows.push(...((data ?? []) as SkillRow[]))
    }
    const skillsByUser = new Map<string, string[]>()
    for (const row of skillRows) {
      if (!row.skill_category) continue
      skillsByUser.set(row.user_id, [...(skillsByUser.get(row.user_id) ?? []), row.skill_category])
    }

    const existing = new Set<string>()
    for (let i = 0; i < userIds.length; i += 500) {
      const { data, error } = await supabase.from('job_match_email_deliveries')
        .select('user_id, job_id')
        .in('user_id', userIds.slice(i, i + 500))
        .in('job_id', jobIds)
      if (error) throw error
      for (const row of data ?? []) existing.add(`${row.user_id}:${row.job_id}`)
    }
    const runRows = new Map<string, string>()
    for (let i = 0; i < userIds.length; i += 500) {
      const { data, error } = await supabase.from('job_match_email_runs')
        .select('user_id, last_sent_at')
        .in('user_id', userIds.slice(i, i + 500))
      if (error) throw error
      for (const row of data ?? []) runRows.set(row.user_id, row.last_sent_at)
    }

    const ranked = profiles.map((profile) => {
      const matches = jobs
        .filter((job) => !existing.has(`${profile.user_id}:${job.id}`))
        .map((job) => ({ job, score: getMatchScore(profile, skillsByUser.get(profile.user_id) ?? [], job) }))
        .filter((item) => item.score >= 25)
        .sort((a, b) => b.score - a.score || b.job.created_at.localeCompare(a.job.created_at))
        .slice(0, MAX_JOBS_PER_EMAIL)
      return { profile, matches, lastSent: runRows.get(profile.user_id) ?? '' }
    }).filter((item) => item.matches.length > 0)
      .sort((a, b) => a.lastSent.localeCompare(b.lastSent) || a.profile.created_at.localeCompare(b.profile.created_at))

    const emailMap = new Map<string, string>()
    const confirmedIds = new Set<string>()
    const neededUserIds = new Set(ranked.map((item) => item.profile.user_id))
    let page = 1
    while (neededUserIds.size > 0 && page <= 20) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) throw error
      if (!data.users.length) break
      for (const authUser of data.users) {
        if (authUser.email && authUser.email_confirmed_at && neededUserIds.has(authUser.id)) {
          emailMap.set(authUser.id, authUser.email)
          confirmedIds.add(authUser.id)
          neededUserIds.delete(authUser.id)
        }
      }
      if (data.users.length < 1000) break
      page++
    }

    const baseUrl = 'https://naijalancers.name.ng'
    let sent = 0
    let skipped = 0
    let errors = 0
    for (const item of ranked) {
      if (sent >= MAX_RECIPIENTS_PER_RUN) break
      const { profile, matches } = item
      const email = emailMap.get(profile.user_id)
      if (!email || !confirmedIds.has(profile.user_id)) {
        skipped++
        continue
      }
      const firstName = escapeHtml(profile.full_name?.trim().split(/\s+/)[0] || 'there')
      const cards = matches.map(({ job, score }) => {
        const title = escapeHtml(job.title)
        const company = escapeHtml(job.company_name || 'NaijaLancers employer')
        const location = escapeHtml(job.is_remote ? 'Remote' : (job.location || 'Location not specified'))
        return `<div style="padding:16px;border:1px solid #e5e7eb;border-radius:10px;margin:0 0 12px">
          <div style="font-size:16px;font-weight:700;color:#111827">${title}</div>
          <div style="color:#6b7280;font-size:13px;margin-top:5px">${company} · ${location}</div>
          <div style="color:#059669;font-weight:600;font-size:13px;margin-top:8px">${escapeHtml(formatBudget(job))} · ${score}% match</div>
        </div>`
      }).join('')
      const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;background:#f5f7f6;padding:20px;color:#111827">
        <div style="max-width:580px;margin:auto;background:#fff;border-radius:14px;padding:26px">
          <div style="font-size:22px;font-weight:700;color:#047857">Jobs matched to your skills</div>
          <p style="line-height:1.6;color:#4b5563">Hi ${firstName}, we found ${matches.length} recent job opportunity${matches.length === 1 ? '' : 'ies'} that may fit your profile on NaijaLancers.</p>
          ${cards}
          <p style="text-align:center;margin:26px 0"><a href="${baseUrl}/jobs" style="background:#059669;color:#fff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:700">View matched jobs</a></p>
          <p style="font-size:12px;color:#9ca3af;line-height:1.5">You are receiving this because job alerts are enabled on your NaijaLancers account. <a href="${baseUrl}/settings" style="color:#6b7280">Manage email preferences</a>.</p>
        </div></body></html>`
      try {
        const { error } = await resend.emails.send({
          from: 'NaijaLancers Jobs <notifications@naijalancers.name.ng>',
          to: [email],
          subject: `${matches.length} job opportunity${matches.length === 1 ? '' : 'ies'} matched to your skills`,
          html,
          headers: {
            'List-Unsubscribe': `<${baseUrl}/settings>, <mailto:unsubscribe@naijalancers.name.ng>`,
          },
          tags: [{ name: 'stream', value: 'matched_job_alerts' }],
        })
        if (error) {
          errors++
          console.error('[MATCHED_JOB_ALERTS] Resend error', profile.user_id, error)
          continue
        }
        const deliveredAt = new Date().toISOString()
        const deliveries = matches.map(({ job }) => ({ user_id: profile.user_id, job_id: job.id, sent_at: deliveredAt }))
        const { error: deliveryError } = await supabase.from('job_match_email_deliveries').upsert(deliveries, { onConflict: 'user_id,job_id', ignoreDuplicates: true })
        if (deliveryError) console.error('[MATCHED_JOB_ALERTS] delivery log error', deliveryError)
        const { error: runError } = await supabase.from('job_match_email_runs').upsert({ user_id: profile.user_id, last_sent_at: deliveredAt }, { onConflict: 'user_id' })
        if (runError) console.error('[MATCHED_JOB_ALERTS] run log error', runError)
        sent++
      } catch (error) {
        errors++
        console.error('[MATCHED_JOB_ALERTS] send exception', profile.user_id, error)
      }
    }

    console.log(`[MATCHED_JOB_ALERTS] eligible=${profiles.length} matched=${ranked.length} sent=${sent} skipped=${skipped} errors=${errors}`)
    return new Response(JSON.stringify({ success: true, eligible: profiles.length, matched: ranked.length, sent, skipped, errors, jobs_checked: jobs.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('[MATCHED_JOB_ALERTS] fatal', error)
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unexpected error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
