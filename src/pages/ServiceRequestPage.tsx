import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CheckCircle2, ClipboardList, Loader2, Search } from 'lucide-react'
import { useAuthContext as useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'

const categories = [
  'Website or application development',
  'Find a professional or project team',
  'Find customers or clients',
  'Business development',
  'Market research',
  'Digital marketing',
  'Consulting',
  'Other'
]

const statusLabels: Record<string, string> = {
  submitted: 'Request received',
  under_review: 'Under review',
  needs_information: 'More information needed',
  proposal_preparation: 'Preparing your proposal',
  proposal_sent: 'Proposal sent',
  accepted: 'Proposal accepted',
  in_progress: 'Work in progress',
  delivered: 'Delivered',
  completed: 'Completed',
  declined: 'Closed / declined'
}

export default function ServiceRequestPage() {
  const { user } = useAuth()
  const [form, setForm] = useState({ name: '', email: user?.email || '', phone: '', category: '', subject: '', description: '', budget: 'Not sure yet', timeline: 'Flexible' })
  const [submitting, setSubmitting] = useState(false)
  const [submittedRef, setSubmittedRef] = useState('')
  const [trackEmail, setTrackEmail] = useState(user?.email || '')
  const [trackRef, setTrackRef] = useState('')
  const [tracked, setTracked] = useState<any>(null)
  const [tracking, setTracking] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.category) return toast.error('Please choose the type of help you need.')
    setSubmitting(true)
    try {
      const { data, error } = await (supabase as any).rpc('submit_service_request', {
        p_name: form.name,
        p_email: form.email,
        p_phone: form.phone || null,
        p_category: form.category,
        p_subject: form.subject,
        p_description: form.description,
        p_budget: form.budget,
        p_timeline: form.timeline
      })
      if (error) throw error
      const reference = data?.[0]?.reference_code
      if (!reference) throw new Error('The request was saved but no reference was returned. Please contact support before submitting again.')
      setSubmittedRef(reference)
      setTracked(null)
      toast.success('Your request has been submitted.')
    } catch (error: any) {
      toast.error(error?.message || 'Could not submit your request. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const track = async (event: React.FormEvent) => {
    event.preventDefault()
    setTracking(true)
    setTracked(null)
    try {
      const { data, error } = await (supabase as any).rpc(user ? 'track_my_service_request' : 'track_guest_service_request', user ? {
        p_reference_code: trackRef
      } : {
        p_email: trackEmail,
        p_reference_code: trackRef
      })
      if (error) throw error
      if (!data?.length) throw new Error('We could not find a request matching that email and reference.')
      setTracked(data[0])
    } catch (error: any) {
      toast.error(error?.message || 'Unable to find this request.')
    } finally {
      setTracking(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/"><Logo /></Link>
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to home</Link>
        </div>
      </header>
      <main className="container mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[1.1fr_.9fr]">
        <section className="space-y-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary"><BriefcaseBusiness className="h-4 w-4" /> NaijaLancers project desk</div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Tell us what you need.</h1>
            <p className="max-w-xl text-muted-foreground">Share your idea, project or business challenge. Our team will review it, identify the right people and send you a clear proposal before any paid work begins.</p>
          </div>
          {submittedRef ? (
            <Card className="border-primary/30">
              <CardHeader>
                <CheckCircle2 className="h-8 w-8 text-primary" />
                <CardTitle>Request received</CardTitle>
                <CardDescription>Keep this private reference safe. Guests need it together with their submission email to check progress. It is your private access credential.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-muted p-4 text-center">
                  <p className="text-xs text-muted-foreground">Your request reference</p>
                  <p className="text-2xl font-bold tracking-wider">{submittedRef}</p>
                </div>
                <p className="text-sm text-muted-foreground">Submission is free. We will review the requirements and prepare a quotation if the request is feasible. No payment has been taken.</p>
                <BrandButton onClick={() => { setSubmittedRef(''); setForm({ name: '', email: user?.email || '', phone: '', category: '', subject: '', description: '', budget: 'Not sure yet', timeline: 'Flexible' }) }}>Submit another request</BrandButton>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Describe your request</CardTitle>
                <CardDescription>{user ? 'Your request will be connected to your NaijaLancers account.' : 'No account is required. Enter a valid email address so you can keep your reference.'}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={submit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label htmlFor="request-name">Full name *</Label><Input id="request-name" required maxLength={120} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></div>
                    <div className="space-y-2"><Label htmlFor="request-email">Email address *</Label><Input id="request-email" type="email" required maxLength={254} disabled={!!user} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></div>
                  </div>
                  <div className="space-y-2"><Label htmlFor="request-phone">Phone / WhatsApp (optional)</Label><Input id="request-phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+234..." /></div>
                  <div className="space-y-2">
                    <Label>What kind of help do you need? *</Label>
                    <Select value={form.category} onValueChange={category => setForm({ ...form, category })}>
                      <SelectTrigger><SelectValue placeholder="Choose a service" /></SelectTrigger>
                      <SelectContent>{categories.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label htmlFor="request-subject">Project title *</Label><Input id="request-subject" required minLength={3} maxLength={160} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Build an online store" /></div>
                  <div className="space-y-2"><Label htmlFor="request-description">Tell us more *</Label><Textarea id="request-description" required minLength={20} maxLength={8000} rows={6} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What do you want to achieve? Include important features, skills or outcomes..." /></div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label>Estimated budget</Label><Select value={form.budget} onValueChange={budget => setForm({ ...form, budget })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Not sure yet','Below ₦50,000','₦50,000 – ₦100,000','₦100,000 – ₦500,000','₦500,000 – ₦1 million','Above ₦1 million'].map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-2"><Label>When do you need it?</Label><Select value={form.timeline} onValueChange={timeline => setForm({ ...form, timeline })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['As soon as possible','Within one month','Flexible'].map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
                  </div>
                  <BrandButton type="submit" className="w-full" disabled={submitting}>{submitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...</> : <>Submit request <ArrowRight className="ml-2 h-4 w-4" /></>}</BrandButton>
                  <p className="text-xs text-muted-foreground">Submitting a request is free. NaijaLancers will discuss the scope, price and timeline with you before work starts.</p>
                </form>
              </CardContent>
            </Card>
          )}
        </section>
        <aside className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" /> How it works</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              {['You submit your idea or project','Our team reviews the requirements','We prepare a scope, price and timeline','You accept the proposal before paid work starts','We coordinate the work and delivery'].map((item, index) => <div key={item} className="flex gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{index + 1}</span><p className="pt-1 text-muted-foreground">{item}</p></div>)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" /> {user ? 'Track your request' : 'Track a guest request'}</CardTitle><CardDescription>{user ? 'Enter the private reference you received after submission.' : 'Use the submission email and private reference given after submission. Keep the reference confidential.'}</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={track} className="space-y-3">
                {!user && <div className="space-y-1"><Label htmlFor="track-email">Email address</Label><Input id="track-email" type="email" required value={trackEmail} onChange={e => setTrackEmail(e.target.value)} /></div>}
                <div className="space-y-1"><Label htmlFor="track-ref">Request reference</Label><Input id="track-ref" required maxLength={67} value={trackRef} onChange={e => setTrackRef(e.target.value.toUpperCase())} placeholder="NL-… private reference" /></div>
                <BrandButton type="submit" variant="outline" className="w-full" disabled={tracking}>{tracking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />} Track request</BrandButton>
              </form>
              {tracked && <div className="mt-4 rounded-lg border p-3 text-sm space-y-2"><p className="font-semibold">{tracked.subject}</p><p className="text-muted-foreground">{tracked.category}</p><p>Status: <strong>{statusLabels[tracked.status] || tracked.status}</strong></p>{tracked.quote_amount != null && <p>Quotation: <strong>{tracked.quote_currency} {Number(tracked.quote_amount).toLocaleString()}</strong></p>}{tracked.quote_details && <p className="whitespace-pre-wrap text-muted-foreground">{tracked.quote_details}</p>}{tracked.status === 'proposal_sent' && <BrandButton className="w-full" onClick={async () => { try { const { data, error } = await (supabase as any).rpc('accept_service_request_proposal', { p_reference_code: tracked.reference_code, p_email: user ? null : trackEmail }); if (error) throw error; if (!data) throw new Error('This proposal could not be accepted. Please contact our team.'); setTracked({ ...tracked, status: 'accepted' }); toast.success('Proposal accepted. Our team will contact you about the next steps.'); } catch (e:any) { toast.error(e?.message || 'Could not accept proposal.'); } }}>Accept proposal</BrandButton>}</div>}
            </CardContent>
          </Card>
        </aside>
      </main>
    </div>
  )
}
