import { useEffect, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { formatDistanceToNow } from 'date-fns'
import { BriefcaseBusiness, Clock, RefreshCw, Loader2, Mail, User, Save } from 'lucide-react'

type Request = {
  id: string; reference_code: string; user_id: string | null; requester_name: string; requester_email: string;
  requester_phone: string | null; category: string; subject: string; description: string; budget: string | null;
  timeline: string | null; status: string; quoted_amount: number | null; quote_currency: string;
  quote_details: string | null; admin_notes: string | null; created_at: string
}
const statuses = ['submitted','under_review','needs_information','proposal_preparation','proposal_sent','accepted','in_progress','delivered','completed','declined']
const labels: Record<string,string> = { submitted:'Submitted',under_review:'Under review',needs_information:'Needs information',proposal_preparation:'Preparing proposal',proposal_sent:'Proposal sent',accepted:'Accepted',in_progress:'In progress',delivered:'Delivered',completed:'Completed',declined:'Declined' }

export function AdminServiceRequestsSection() {
  const [items,setItems] = useState<Request[]>([])
  const [loading,setLoading] = useState(true)
  const [filter,setFilter] = useState('all')
  const [selected,setSelected] = useState<Request | null>(null)
  const [saving,setSaving] = useState(false)
  const [quote,setQuote] = useState('')
  const [details,setDetails] = useState('')
  const [notes,setNotes] = useState('')
  const [status,setStatus] = useState('submitted')

  const load = async () => {
    setLoading(true)
    try {
      let query = (supabase as any).from('service_requests').select('*').order('created_at',{ascending:false}).limit(250)
      if (filter !== 'all') query = query.eq('status',filter)
      const {data,error} = await query
      if (error) throw error
      setItems(data || [])
    } catch (e:any) { toast.error(e?.message || 'Could not load service requests') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [filter])

  const open = (item:Request) => {
    setSelected(item); setQuote(item.quoted_amount == null ? '' : String(item.quoted_amount))
    setDetails(item.quote_details || ''); setNotes(item.admin_notes || ''); setStatus(item.status)
  }
  const save = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const amount = quote.trim() ? Number(quote) : null
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) throw new Error('Enter a valid quotation amount.')
      const {error} = await (supabase as any).from('service_requests').update({
        status, quoted_amount: amount, quote_details: details.trim() || null, admin_notes: notes.trim() || null
      }).eq('id',selected.id)
      if (error) throw error
      toast.success('Service request updated')
      setSelected(null)
      await load()
    } catch(e:any) { toast.error(e?.message || 'Could not update request') }
    finally { setSaving(false) }
  }

  const count = (s:string) => items.filter(x => x.status === s).length
  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><CardContent className="p-4"><p className="text-2xl font-bold">{items.filter(x => ['submitted','under_review','needs_information'].includes(x.status)).length}</p><p className="text-xs text-muted-foreground">Needs attention</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-2xl font-bold">{count('proposal_sent')}</p><p className="text-xs text-muted-foreground">Proposals sent</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-2xl font-bold">{count('in_progress')}</p><p className="text-xs text-muted-foreground">In progress</p></CardContent></Card>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All requests</SelectItem>{statuses.map(s=><SelectItem key={s} value={s}>{labels[s]}</SelectItem>)}</SelectContent></Select>
      <Button variant="outline" size="sm" onClick={load}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button>
    </div>
    {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin"/></div> : items.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No service requests found.</CardContent></Card> : <div className="space-y-3">
      {items.map(item=><Card key={item.id} className="cursor-pointer transition-colors hover:border-primary/50" onClick={()=>open(item)}><CardContent className="p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-semibold">{item.subject}</div><Badge variant="secondary">{labels[item.status] || item.status}</Badge></div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{item.reference_code}</span><span><User className="mr-1 inline h-3 w-3"/>{item.requester_name}</span><span><Mail className="mr-1 inline h-3 w-3"/>{item.requester_email}</span><span>{item.category}</span></div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
        <p className="text-xs text-muted-foreground"><Clock className="mr-1 inline h-3 w-3"/>{formatDistanceToNow(new Date(item.created_at),{addSuffix:true})}</p>
      </CardContent></Card>)}
    </div>}
    <Dialog open={!!selected} onOpenChange={open=>!open && setSelected(null)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        {selected && <><DialogHeader><DialogTitle>{selected.subject}</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-lg bg-muted p-3"><p><strong>Reference:</strong> {selected.reference_code}</p><p><strong>Customer:</strong> {selected.requester_name} · {selected.requester_email}</p>{selected.requester_phone && <p><strong>Phone:</strong> {selected.requester_phone}</p>}<p><strong>Category:</strong> {selected.category}</p><p><strong>Budget:</strong> {selected.budget || 'Not specified'} · <strong>Timeline:</strong> {selected.timeline || 'Not specified'}</p></div>
            <div><Label>Project requirements</Label><p className="mt-1 whitespace-pre-wrap rounded-lg border p-3">{selected.description}</p></div>
            <div className="space-y-1"><Label>Status</Label><Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{statuses.map(s=><SelectItem key={s} value={s}>{labels[s]}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label>Quotation amount (NGN)</Label><Input type="number" min="0" value={quote} onChange={e=>setQuote(e.target.value)} placeholder="Leave blank until priced"/></div>
            <div className="space-y-1"><Label>Quotation / scope details</Label><Textarea rows={4} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Describe deliverables, milestones, exclusions and payment terms."/></div>
            <div className="space-y-1"><Label>Internal admin notes</Label><Textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)}/></div>
            <Button onClick={save} disabled={saving} className="w-full">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4"/>}Save request</Button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </div>
}
