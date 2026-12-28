import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type Profile = {
  user_id: string; profession: string | null; bio: string | null;
  state_name: string | null; lga_name: string | null; country_code: string | null;
  user_mode: string | null; skills?: string[];
}
type Job = {
  id: string; source: 'internal' | 'external'; title: string; description: string;
  required_skills: string[]; location: string | null; is_remote: boolean;
  experience_level: string | null; country_code: string | null;
  eligibility: string | null; selected_countries: string[];
  deadline: string | null; expires_at: string | null; application_url: string | null;
  external_url: string | null; status: string; moderation_status?: string;
}

const normalize = (value: string) => value.toLowerCase()
  .replace(/[^a-z0-9+#.]+/g, ' ').trim()
const STOP = new Set(['and','the','for','with','from','you','your','work','job','jobs','role','roles','need','needed','looking','experience','years','skills','skill','this','that','are','will','our','their'])
const tokens = (values: string[]) => [...new Set(values.flatMap(v => normalize(v).split(/\s+/))
  .filter(t => t.length >= 3 && !STOP.has(t)))]

function isEligible(profile: Profile, job: Job): boolean {
  if (job.deadline && Date.parse(job.deadline) <= Date.now()) return false
  if (job.expires_at && Date.parse(job.expires_at) <= Date.now()) return false
  if (job.source === 'external') {
    const countries = (job.selected_countries ?? []).map(v => v.toUpperCase())
    const eligibility = normalize(job.eligibility ?? '')
    if (countries.length && profile.country_code && !countries.includes(profile.country_code.toUpperCase())) return false
    if (countries.length && !profile.country_code && !countries.includes('NG')) return false
    if (!countries.length && eligibility.includes('nigeria') && profile.country_code && profile.country_code !== 'NG') return false
  }
  if (job.source === 'internal' && !job.is_remote && job.location && profile.state_name) {
    const location = normalize(job.location)
    const state = normalize(profile.state_name)
    const lga = normalize(profile.lga_name ?? '')
    if (!location.includes(state) && (!lga || !location.includes(lga)) &&
      !location.includes('nigeria') && !location.includes('anywhere')) {
      // A location string that does not identify a state is not enough evidence to exclude.
      const knownStates = ['lagos','abuja','fct','kano','kaduna','oyo','osun','imo','ondo','rivers','enugu','anambra','bauchi','niger','plateau','delta','edo','kwara','benue','ekiti','gombe','jigawa','katsina','kebbi','kogi','nasarawa','ogun','sokoto','taraba','yobe','zamfara','cross river','akwa ibom','borno','adamawa','bayelsa','ebonyi']
      const identifiedState = knownStates.some(s => location.includes(s))
      if (identifiedState) return false
    }
  }
  return true
}

function score(profile: Profile, job: Job) {
  const profileTerms = tokens([profile.profession ?? '', profile.bio ?? '', ...(profile.skills ?? [])])
  const titleTerms = tokens([job.title])
  const requiredTerms = tokens(job.required_skills ?? [])
  const descriptionTerms = tokens([job.description])
  const titleMatches = profileTerms.filter(t => titleTerms.includes(t))
  const requiredMatches = profileTerms.filter(t => requiredTerms.includes(t))
  const descriptionMatches = profileTerms.filter(t => descriptionTerms.includes(t))
  const matched = [...new Set([...titleMatches, ...requiredMatches])]
  const skillScore = requiredTerms.length ? Math.round(40 * requiredMatches.length / requiredTerms.length) : 0
  const titleScore = titleTerms.length ? Math.round(25 * titleMatches.length / titleTerms.length) : 0
  const descriptionScore = descriptionTerms.length ? Math.min(15, descriptionMatches.length * 3) : 0
  const experienceScore = job.experience_level && profile.bio &&
    normalize(profile.bio).includes(normalize(job.experience_level)) ? 10 : 0
  const locationScore = job.is_remote ? 10 :
    (profile.state_name && job.location && normalize(job.location).includes(normalize(profile.state_name)) ? 10 :
    (profile.lga_name && job.location && normalize(job.location).includes(normalize(profile.lga_name)) ? 10 : 0))
  const total = Math.min(100, skillScore + titleScore + descriptionScore + experienceScore + locationScore)
  const reasons: string[] = []
  if (requiredMatches.length) reasons.push(`Skills: ${requiredMatches.join(', ')}`)
  if (titleMatches.length) reasons.push('Your profession/profile aligns with the job title')
  if (descriptionMatches.length) reasons.push('Your profile contains relevant terms from the job description')
  if (locationScore) reasons.push(job.is_remote ? 'Remote work' : 'Location appears compatible')
  return { total, matched, reasons }
}

async function loadJobs(db: any): Promise<Job[]> {
  const [internal, external] = await Promise.all([
    db.from('job_posts').select('id,title,description,required_skills,location,is_remote,experience_level,location_country_code,application_deadline,status,moderation_status,external_url')
      .eq('status','open').eq('moderation_status','approved').limit(1000),
    db.from('external_job_listings').select('id,title,description,required_skills,location,country_code,work_arrangement,experience_level,eligibility,selected_countries,deadline_at,expires_at,application_url,status')
      .eq('status','published').limit(1000),
  ])
  if (internal.error) throw internal.error
  if (external.error) throw external.error
  const internalJobs: Job[] = (internal.data ?? []).map((j: any) => ({
    ...j, source:'internal', is_remote: !!j.is_remote, required_skills:j.required_skills ?? [],
    country_code:j.location_country_code, selected_countries:[], eligibility:'', deadline:j.application_deadline,
    expires_at:null, application_url:j.external_url,
  }))
  const externalJobs: Job[] = (external.data ?? []).map((j: any) => ({
    ...j, source:'external', is_remote:/remote/i.test(j.work_arrangement ?? ''),
    required_skills:j.required_skills ?? [], deadline:j.deadline_at,
    external_url:null,
  }))
  return [...internalJobs,...externalJobs]
    .filter(j => !j.deadline || Date.parse(j.deadline) > Date.now())
    .filter(j => !j.expires_at || Date.parse(j.expires_at) > Date.now())
}

async function loadProfiles(db: any, ids?: string[]): Promise<Profile[]> {
  const profiles: Profile[] = []
  if (ids?.length) {
    const { data, error } = await db.from('profiles')
      .select('user_id,profession,bio,state_name,lga_name,country_code,user_mode')
      .or('user_mode.is.null,user_mode.in.(freelancer,both)').in('user_id',ids)
    if (error) throw error
    profiles.push(...(data ?? []))
  } else {
    for (let from = 0; ; from += 500) {
      const { data, error } = await db.from('profiles')
        .select('user_id,profession,bio,state_name,lga_name,country_code,user_mode')
        .or('user_mode.is.null,user_mode.in.(freelancer,both)').order('user_id').range(from,from+499)
      if (error) throw error
      profiles.push(...(data ?? []))
      if (!data || data.length < 500) break
    }
  }
  if (!profiles.length) return profiles
  for (let from = 0; from < profiles.length; from += 500) {
    const batch = profiles.slice(from,from+500)
    const skills = await db.from('skills').select('user_id,skill_name').in('user_id',batch.map(p=>p.user_id))
    if (skills.error) throw skills.error
    const byUser = new Map<string,string[]>()
    for (const row of skills.data ?? []) byUser.set(row.user_id,[...(byUser.get(row.user_id) ?? []),row.skill_name])
    for (const p of batch) p.skills = byUser.get(p.user_id) ?? []
  }
  return profiles
}

function buildMatchRow(profile: Profile, job: Job) {
  if (!isEligible(profile,job)) return null
  const result = score(profile,job)
  if (result.total < 20) return null
  const now = new Date().toISOString()
  return {
    user_id:profile.user_id,job_source:job.source,job_id:job.id,match_score:result.total,
    matched_skills:result.matched,match_reasons:result.reasons,is_active:true,
    calculated_at:now,updated_at:now,
  }
}

async function upsertInBatches(db: any, rows: any[]) {
  for (let i = 0; i < rows.length; i += 250) {
    const { error } = await db.from('job_user_matches')
      .upsert(rows.slice(i,i+250),{onConflict:'user_id,job_source,job_id'})
    if (error) throw error
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok',{headers:{'Access-Control-Allow-Origin':'*'}})
  const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = req.headers.get('x-internal-function-token')
  if (!token || token.length < 32 || token.length > 256) return new Response('Unauthorized',{status:401})
  const { data:valid,error:tokenError } = await db.rpc('verify_internal_function_token',{p_token:token})
  if (tokenError || valid !== true) return new Response('Unauthorized',{status:401})
  try {
    const { data: queue,error } = await db.from('job_match_queue').select('*')
      .in('status',['pending','failed']).order('created_at').limit(20)
    if (error) throw error
    const jobs = await loadJobs(db)
    let processed = 0, pairs = 0
    for (const item of queue ?? []) {
      await db.from('job_match_queue').update({status:'processing',attempts:item.attempts+1,last_error:null}).eq('id',item.id)
      try {
        if (item.event_type === 'user') {
          const profiles = await loadProfiles(db,[item.user_id])
          const profile = profiles[0]
          await db.from('job_user_matches').update({is_active:false,updated_at:new Date().toISOString()})
            .eq('user_id',item.user_id)
          if (profile) {
            const rows = jobs.map(job=>buildMatchRow(profile,job)).filter(Boolean)
            await upsertInBatches(db,rows)
            pairs += rows.length
          }
        } else {
          const job = jobs.find(j=>j.id===item.job_id && j.source===item.job_source)
          await db.from('job_user_matches').update({is_active:false,updated_at:new Date().toISOString()})
            .eq('job_source',item.job_source).eq('job_id',item.job_id)
          if (job) {
            const profiles = await loadProfiles(db)
            const rows = profiles.map(profile=>buildMatchRow(profile,job)).filter(Boolean)
            await upsertInBatches(db,rows)
            pairs += rows.length
          }
        }
        await db.from('job_match_queue').update({status:'done',processed_at:new Date().toISOString()}).eq('id',item.id)
        processed++
      } catch (err) {
        await db.from('job_match_queue').update({status:'failed',last_error:String(err).slice(0,1000)}).eq('id',item.id)
      }
    }
    return new Response(JSON.stringify({success:true,queued:queue?.length ?? 0,processed,pairs}),{
      headers:{'Content-Type':'application/json','Connection':'keep-alive'},
    })
  } catch (err) {
    return new Response(JSON.stringify({error:String(err)}),{status:500,headers:{'Content-Type':'application/json'}})
  }
})
