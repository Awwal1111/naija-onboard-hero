import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAdminRole } from '@/hooks/useAdminRole'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'

interface Sub {
  id: string
  user_id: string
  status: string
  doc_type: string
  challenge_code: string
  challenge_order: string[]
  front_path: string | null
  back_path: string | null
  holding_path: string | null
  frame_paths: string[] | null
  submitted_at: string | null
  files_deleted_at: string | null
  full_name?: string
  profession?: string | null
  country_code?: string | null
  profile_picture_url?: string | null
}

const BUCKET = 'identity-documents'

/** Reviews ID front/back, the photo holding the ID with the one-time code, and the 3 face frames. */
export const AdminIdentityDocuments: React.FC = () => {
  const { loading, hasAccess } = useAdminRole()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [openId, setOpenId] = useState<string | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')

  const { data: subs = [] } = useQuery({
    queryKey: ['admin-identity-documents'],
    enabled: !loading && hasAccess('admin'),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('identity_document_submissions' as any)
        .select('*')
        .eq('status', 'pending')
        .order('submitted_at', { ascending: true })
        .limit(50)
      if (error) throw error
      const rows = (data || []) as unknown as Sub[]
      const ids = rows.map((r) => r.user_id)
      if (ids.length) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, full_name, profession, country_code, profile_picture_url')
          .in('user_id', ids)
        const map = new Map((profiles || []).map((p: any) => [p.user_id, p]))
        rows.forEach((r) => Object.assign(r, map.get(r.user_id) ?? {}))
      }
      return rows
    },
  })

  // Signed links are created only when a case is opened (not for the whole list) to keep egress low.
  const open = async (s: Sub) => {
    setOpenId(s.id)
    setReason('')
    const paths = [s.front_path, s.back_path, s.holding_path, ...(s.frame_paths ?? [])].filter(Boolean) as string[]
    const next: Record<string, string> = {}
    await Promise.all(
      paths.map(async (p) => {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(p, 600)
        if (data?.signedUrl) next[p] = data.signedUrl
      }),
    )
    setUrls(next)
  }

  const review = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'approved' | 'rejected' | 'resubmit' }) => {
      const { error } = await supabase.rpc('admin_review_identity_submission' as any, {
        p_id: id, p_decision: decision, p_reason: decision === 'approved' ? null : reason,
      })
      if (error) throw error
    },
    onSuccess: () => {
      setOpenId(null)
      void queryClient.invalidateQueries({ queryKey: ['admin-identity-documents'] })
      toast({ title: 'Decision saved' })
    },
    onError: (e: Error) => toast({ title: 'Could not save', description: e.message, variant: 'destructive' }),
  })

  if (loading || !hasAccess('admin')) return null

  const img = (path: string | null, label: string) =>
    path && urls[path] ? (
      <figure className="space-y-1">
        <img src={urls[path]} alt={label} className="w-full rounded-lg border border-border" loading="lazy" />
        <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
      </figure>
    ) : null

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          ID photo review <Badge variant="secondary">{subs.length} waiting</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {subs.length === 0 && <p className="text-sm text-muted-foreground">No ID photo submissions are waiting.</p>}
        {subs.map((s) => (
          <div key={s.id} className="rounded-xl border border-border p-3">
            <button type="button" onClick={() => (openId === s.id ? setOpenId(null) : open(s))} className="flex w-full items-center justify-between text-left">
              <span>
                <span className="block text-sm font-medium">{s.full_name ?? 'Unknown user'}</span>
                <span className="block text-xs text-muted-foreground">{s.doc_type.replace('_', ' ')} · {s.country_code ?? '—'} · {s.submitted_at ? new Date(s.submitted_at).toLocaleString() : ''}</span>
              </span>
              <span className="text-xs text-primary">{openId === s.id ? 'Close' : 'Review'}</span>
            </button>

            {openId === s.id && (
              <div className="mt-3 space-y-3">
                <p className="text-sm">
                  Expected code on paper: <span className="font-bold tracking-widest">{s.challenge_code}</span>. Frame order asked: {s.challenge_order.join(', ')}.
                  Profile: {s.full_name} · {s.profession ?? 'no profession'}.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {img(s.front_path, 'ID front')}
                  {img(s.back_path, 'ID back')}
                  {img(s.holding_path, 'Face + ID + code')}
                  {s.profile_picture_url && (
                    <figure className="space-y-1">
                      <img src={s.profile_picture_url} alt="Profile photo" className="w-full rounded-lg border border-border" loading="lazy" />
                      <figcaption className="text-xs text-muted-foreground">Profile photo (compare)</figcaption>
                    </figure>
                  )}
                  {(s.frame_paths ?? []).map((p, i) => img(p, `Frame ${i + 1}: ${s.challenge_order[i]}`))}
                </div>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required for reject or new photos)" />
                <div className="grid grid-cols-3 gap-2">
                  <Button disabled={review.isPending} onClick={() => review.mutate({ id: s.id, decision: 'approved' })}>Approve</Button>
                  <Button variant="outline" disabled={review.isPending || !reason.trim()} onClick={() => review.mutate({ id: s.id, decision: 'resubmit' })}>New photos</Button>
                  <Button variant="destructive" disabled={review.isPending || !reason.trim()} onClick={() => review.mutate({ id: s.id, decision: 'rejected' })}>Reject</Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export default AdminIdentityDocuments
