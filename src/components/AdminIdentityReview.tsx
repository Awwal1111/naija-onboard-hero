import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdminRole } from '@/hooks/useAdminRole';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ShieldCheck, ShieldAlert, Clock, RefreshCw, FileImage } from 'lucide-react';

type IdentitySubmission = {
  id: string;
  user_id: string;
  verification_type: string;
  status: string;
  id_number_last4: string | null;
  verified_first_name: string | null;
  verified_last_name: string | null;
  verified_middle_name: string | null;
  verification_photo_url: string | null;
  face_match_score: number | null;
  face_match_passed: boolean | null;
  ai_risk_score: number | null;
  created_at: string;
  rejection_reason: string | null;
};

export const AdminIdentityReview: React.FC = () => {
  const { role, loading: roleLoading, hasAccess } = useAdminRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  const authorized = hasAccess('admin');
  const { data: submissions = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-identity-review'],
    enabled: !roleLoading && authorized,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('identity_verifications')
        .select('id,user_id,verification_type,status,id_number_last4,verified_first_name,verified_last_name,verified_middle_name,verification_photo_url,face_match_score,face_match_passed,ai_risk_score,created_at,rejection_reason')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;

      const rows = (data || []) as IdentitySubmission[];
      const userIds = [...new Set(rows.map(row => row.user_id))];
      const profileMap: Record<string, string> = {};
      if (userIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('user_id,full_name')
          .in('user_id', userIds);
        if (profileError) throw profileError;
        (profiles || []).forEach(profile => { profileMap[profile.user_id] = profile.full_name || 'Unnamed user'; });
      }
      return rows.map(row => ({ ...row, full_name: profileMap[row.user_id] || 'Unknown user' }));
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) => {
      const reason = (reasons[id] || '').trim();
      if (decision === 'rejected' && !reason) throw new Error('Please enter a reason before rejecting.');
      const { data, error } = await supabase.rpc('admin_review_identity_verification' as any, {
        p_verification_id: id,
        p_decision: decision,
        p_reason: decision === 'rejected' ? reason : null,
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'Review could not be completed.');
      return decision;
    },
    onSuccess: decision => {
      queryClient.invalidateQueries({ queryKey: ['admin-identity-review'] });
      toast({ title: decision === 'approved' ? 'Identity approved' : 'Submission rejected', description: 'The review decision and audit record were saved.' });
    },
    onError: (err: Error) => toast({ title: 'Review failed', description: err.message, variant: 'destructive' }),
  });

  const pendingCount = useMemo(() => submissions.filter(item => item.status === 'pending').length, [submissions]);

  const openEvidence = async (item: IdentitySubmission) => {
    const path = item.verification_photo_url;
    if (!path) {
      toast({ title: 'No stored evidence', description: 'This submission has no evidence file reference.', variant: 'destructive' });
      return;
    }
    if (/^https?:\/\//i.test(path)) {
      toast({ title: 'External evidence not opened', description: 'For safety, only files in the private verification-photos bucket can be opened here.', variant: 'destructive' });
      return;
    }
    const cached = evidenceUrls[item.id];
    if (cached) {
      window.open(cached, '_blank', 'noopener,noreferrer');
      return;
    }
    const { data, error } = await supabase.storage.from('verification-photos').createSignedUrl(path, 60);
    if (error || !data?.signedUrl) {
      toast({ title: 'Evidence unavailable', description: error?.message || 'Could not create a temporary private link.', variant: 'destructive' });
      return;
    }
    setEvidenceUrls(current => ({ ...current, [item.id]: data.signedUrl }));
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  if (roleLoading || isLoading) return <Card><CardContent className="py-8 text-center">Loading identity submissions…</CardContent></Card>;
  if (!authorized) return <Alert><ShieldAlert className="h-4 w-4" /><AlertDescription>Admin access is required to review identity documents.</AlertDescription></Alert>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Identity document review</h2>
          <p className="text-sm text-muted-foreground">Review submissions separately from expert verification and face liveness.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{pendingCount} pending</Badge>
          <Button variant="outline" size="sm" onClick={() => refetch()}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
        </div>
      </div>

      <Alert>
        <ShieldAlert className="h-4 w-4" />
        <AlertDescription>Approving a document confirms identity-document review only. It does not verify a live face, selfie match, or withdrawal eligibility.</AlertDescription>
      </Alert>

      {error && <Alert variant="destructive"><AlertDescription>{(error as Error).message}</AlertDescription></Alert>}
      {submissions.length === 0 && <Card><CardContent className="py-8 text-center text-muted-foreground">No identity submissions found.</CardContent></Card>}

      {submissions.map(item => (
        <Card key={item.id}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{(item as any).full_name}</CardTitle>
                <CardDescription>{item.verification_type.toUpperCase()} · Submitted {new Date(item.created_at).toLocaleString()}</CardDescription>
              </div>
              <Badge variant={item.status === 'verified' ? 'default' : item.status === 'pending' ? 'secondary' : 'destructive'}>{item.status}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
              <div><span className="text-muted-foreground">Name on record</span><p>{[item.verified_first_name, item.verified_middle_name, item.verified_last_name].filter(Boolean).join(' ') || 'Not supplied'}</p></div>
              <div><span className="text-muted-foreground">ID ending</span><p>{item.id_number_last4 ? '•••• ' + item.id_number_last4 : 'Not available'}</p></div>
              <div><span className="text-muted-foreground">Face match</span><p>{item.face_match_score == null ? 'Not assessed' : item.face_match_score + '/100'}{item.face_match_passed ? ' · Passed' : ''}</p></div>
              <div><span className="text-muted-foreground">Risk score</span><p>{item.ai_risk_score == null ? 'Not assessed' : item.ai_risk_score + '/100'}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => openEvidence(item)} disabled={!item.verification_photo_url}>
                <FileImage className="h-4 w-4 mr-2" />Open private evidence
              </Button>
            </div>
            {item.status === 'pending' && (
              <div className="space-y-2 border-t pt-3">
                <Textarea value={reasons[item.id] || ''} onChange={event => setReasons(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Reason required only when rejecting…" rows={2} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => reviewMutation.mutate({ id: item.id, decision: 'approved' })} disabled={reviewMutation.isPending}>
                    <ShieldCheck className="h-4 w-4 mr-2" />Approve document
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => reviewMutation.mutate({ id: item.id, decision: 'rejected' })} disabled={reviewMutation.isPending || !(reasons[item.id] || '').trim()}>
                    <ShieldAlert className="h-4 w-4 mr-2" />Reject
                  </Button>
                </div>
              </div>
            )}
            {item.rejection_reason && <p className="text-sm text-destructive">Rejection reason: {item.rejection_reason}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default AdminIdentityReview;
