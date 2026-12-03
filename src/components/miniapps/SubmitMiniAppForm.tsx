import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Upload, Rocket } from 'lucide-react'

const CATEGORIES = ['utility', 'finance', 'education', 'social', 'gaming', 'health', 'business', 'other']

interface ExistingMiniApp {
  id: string; app_name: string; app_description: string; app_url: string
  app_icon_url: string | null; category: string; support_email?: string | null
  support_phone?: string | null; status: string
}
export const SubmitMiniAppForm = ({ onSuccess, initialApp }: { onSuccess?: () => void; initialApp?: ExistingMiniApp | null }) => {
  const { user } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    app_name: initialApp?.app_name || '',
    app_description: initialApp?.app_description || '',
    app_url: initialApp?.app_url || '',
    app_icon_url: initialApp?.app_icon_url || '',
    category: initialApp?.category || 'utility',
    webhook_url: '',
    support_email: initialApp?.support_email || user?.email || '',
    support_phone: initialApp?.support_phone || '',
  })
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      toast.error('Please log in first')
      return
    }

    if (!form.app_name || !form.app_url || !form.app_description) {
      toast.error('Please fill all required fields')
      return
    }

    if (!form.support_email.trim() && !form.support_phone.trim()) {
      toast.error('Add at least one developer support contact: email or phone.')
      return
    }

    // Mini-apps must use HTTPS; HTTP origins are not accepted by the host SDK.
    try {
      const appUrl = new URL(form.app_url)
      if (appUrl.protocol !== 'https:') throw new Error('HTTPS required')
    } catch {
      toast.error('Please enter a valid HTTPS app URL')
      return
    }

    setSubmitting(true)
    setGeneratedSecret(null)
    try {
      const appFields = {
        app_name: form.app_name.trim(), app_description: form.app_description.trim(),
        app_url: form.app_url.trim(), app_icon_url: form.app_icon_url.trim() || null,
        category: form.category, support_email: form.support_email.trim() || null,
        support_phone: form.support_phone.trim() || null,
      }
      if (initialApp) {
        const { error } = await supabase.from('mini_apps').update({
          ...appFields, status: 'pending', admin_notes: null,
        }).eq('id', initialApp.id).eq('developer_id', user.id)
        if (error) throw error
        toast.success('Changes saved and app resubmitted for review.')
      } else {
        const { data: app, error } = await supabase.from('mini_apps').insert({
          developer_id: user.id, ...appFields, webhook_url: null,
        }).select('id').single()
        if (error || !app) throw error || new Error('Could not submit mini app')
        if (form.webhook_url.trim()) {
          const { data: webhookData, error: webhookError } = await supabase.functions.invoke('miniapp-save-webhook', {
            body: { appId: app.id, webhookUrl: form.webhook_url.trim(), rotateSecret: true },
          })
          if (webhookError) toast.error('App submitted, but webhook setup failed. You can configure it later in My Apps.')
          else {
            setGeneratedSecret((webhookData as any)?.webhook_secret || null)
            toast.success('App submitted! Copy your webhook secret below and store it securely.')
          }
        } else toast.success('Mini App submitted for review! Admin will approve it shortly.')
      }
      setForm({ app_name: '', app_description: '', app_url: '', app_icon_url: '', category: 'utility', webhook_url: '', support_email: user.email || '', support_phone: '' })
      onSuccess?.()
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label>App Name *</Label>
        <Input
          value={form.app_name}
          onChange={e => setForm(f => ({ ...f, app_name: e.target.value }))}
          placeholder="e.g. Gig Shield"
          maxLength={50}
        />
      </div>

      <div>
        <Label>Description *</Label>
        <Textarea
          value={form.app_description}
          onChange={e => setForm(f => ({ ...f, app_description: e.target.value }))}
          placeholder="What does your app do? (max 200 chars)"
          maxLength={200}
          rows={3}
        />
      </div>

      <div>
        <Label>App URL *</Label>
        <Input
          value={form.app_url}
          onChange={e => setForm(f => ({ ...f, app_url: e.target.value }))}
          placeholder="https://your-app.com"
          type="url"
        />
        <p className="text-xs text-muted-foreground mt-1">Your app will load inside NaijaLancers via iframe</p>
      </div>

      <div>
        <Label>Developer Support Email {form.support_phone.trim() ? '(optional)' : '*'}</Label>
        <Input type="email" value={form.support_email} onChange={e => setForm(f => ({ ...f, support_email: e.target.value }))} placeholder="support@your-app.com" />
      </div>
      <div>
        <Label>Developer Support Phone {form.support_email.trim() ? '(optional)' : '*'}</Label>
        <Input type="tel" value={form.support_phone} onChange={e => setForm(f => ({ ...f, support_phone: e.target.value }))} placeholder="+234…" />
        <p className="text-xs text-muted-foreground mt-1">Provide at least one support contact so users can reach you.</p>
      </div>
      <div>
        <Label>App Icon URL</Label>
        <Input
          value={form.app_icon_url}
          onChange={e => setForm(f => ({ ...f, app_icon_url: e.target.value }))}
          placeholder="https://your-app.com/icon.png"
        />
        <p className="text-xs text-muted-foreground mt-1">Square image, at least 128x128px recommended</p>
      </div>

      <div>
        <Label>Category</Label>
        <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {CATEGORIES.map(c => (
              <SelectItem key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {!initialApp && (
      <div>
        <Label>Webhook URL (optional)</Label>
        <Input
          value={form.webhook_url}
          onChange={e => setForm(f => ({ ...f, webhook_url: e.target.value }))}
          placeholder="https://your-backend.com/api/naijalancers-webhook"
          type="url"
        />
        <p className="text-xs text-muted-foreground mt-1">
          We POST signed events (e.g. <code>charge.completed</code>) here. Verify the
          <code className="ml-1">X-Naijalancers-Signature</code> header (HMAC-SHA256 of the raw body).
        </p>
      </div>
      )}

      {generatedSecret && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs">
          <p className="font-semibold mb-1">Your webhook signing secret (copy now — shown only once):</p>
          <code className="block break-all bg-background p-2 rounded font-mono">{generatedSecret}</code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => { navigator.clipboard.writeText(generatedSecret); toast.success('Secret copied') }}
          >
            Copy secret
          </Button>
        </div>
      )}

      <Button type="submit" disabled={submitting} className="w-full gap-2">
        <Rocket className="h-4 w-4" />
        {submitting ? (initialApp ? 'Saving...' : 'Submitting...') : (initialApp ? 'Save & Resubmit' : 'Submit for Review')}
      </Button>
    </form>
  )
}
