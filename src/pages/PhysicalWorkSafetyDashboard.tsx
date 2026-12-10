import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, MapPin, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type SafetySession = {
  id: string;
  source_type: 'gig_order' | 'job_application';
  source_id: string;
  client_id: string;
  artisan_id: string;
  status: 'meeting_pending' | 'ready' | 'completed' | 'cancelled';
  meeting_point: string | null;
  client_confirmed_at: string | null;
  artisan_confirmed_at: string | null;
  client_next_checkin_at: string | null;
  client_last_checkin_at: string | null;
  client_work_completed_at: string | null;
  artisan_next_checkin_at: string | null;
  artisan_last_checkin_at: string | null;
  artisan_work_completed_at: string | null;
  updated_at: string;
};

export default function PhysicalWorkSafetyDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [sessions, setSessions] = useState<SafetySession[]>([]);
  const [contractLinks, setContractLinks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user?.id) { setSessions([]); setLoading(false); return; }
    setLoading(true);
    setError('');
    const { data, error: queryError } = await (supabase as any)
      .from('physical_work_safety_sessions')
      .select('id,source_type,source_id,client_id,artisan_id,status,meeting_point,client_confirmed_at,artisan_confirmed_at,client_next_checkin_at,client_last_checkin_at,client_work_completed_at,artisan_next_checkin_at,artisan_last_checkin_at,artisan_work_completed_at,updated_at')
      .or('client_id.eq.' + user.id + ',artisan_id.eq.' + user.id)
      .in('status', ['meeting_pending', 'ready'])
      .order('updated_at', { ascending: false });
    if (queryError) {
      setError(queryError.message);
      setSessions([]);
      setContractLinks({});
      setLoading(false);
      return;
    }
    const rows = (data || []) as SafetySession[];
    setSessions(rows);
    const applicationIds = rows.filter(row => row.source_type === 'job_application').map(row => row.source_id);
    if (applicationIds.length) {
      const { data: contracts, error: contractError } = await (supabase as any)
        .from('hire_contracts').select('id,job_application_id')
        .in('job_application_id', applicationIds);
      if (!contractError) {
        const links: Record<string, string> = {};
        (contracts || []).forEach((contract: any) => {
          if (contract.job_application_id) links[contract.job_application_id] = contract.id;
        });
        setContractLinks(links);
      } else setContractLinks({});
    } else setContractLinks({});
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { void load(); }, [load]);

  const openEngagement = (session: SafetySession) => {
    if (session.source_type === 'gig_order') navigate('/orders/' + session.source_id);
    else if (contractLinks[session.source_id]) navigate('/contracts/' + contractLinks[session.source_id]);
  };

  return (
    <div className="container max-w-3xl mx-auto p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => navigate(-1)}><ArrowLeft className="h-4 w-4 mr-2" />Back</Button>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>
      <div>
        <h1 className="text-xl font-semibold flex items-center gap-2"><ShieldCheck className="h-5 w-5" />Physical work safety</h1>
        <p className="text-sm text-muted-foreground mt-1">Your active in-person work safety setups in one place.</p>
      </div>
      <div className="rounded-lg border p-3 text-sm text-muted-foreground">
        This page shows only safety sessions you participate in. It does not track anyone in the background or send missed-check-in alerts.
      </div>
      {loading ? <p className="text-sm text-muted-foreground">Loading your safety sessions…</p>
        : error ? <Card><CardContent className="p-4 space-y-3"><p className="text-sm text-destructive">Could not load safety sessions: {error}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></CardContent></Card>
        : sessions.length === 0 ? <Card><CardContent className="p-6 text-center space-y-2"><ShieldCheck className="h-8 w-8 mx-auto text-muted-foreground" /><p className="font-medium">No active safety sessions</p><p className="text-sm text-muted-foreground">When you start a safety setup for an accepted in-person gig or active onsite contract, it will appear here.</p></CardContent></Card>
        : <div className="space-y-3">{sessions.map(session => {
          const isClient = session.client_id === user?.id;
          const myNext = isClient ? session.client_next_checkin_at : session.artisan_next_checkin_at;
          const myLast = isClient ? session.client_last_checkin_at : session.artisan_last_checkin_at;
          const myDone = isClient ? session.client_work_completed_at : session.artisan_work_completed_at;
          const otherConfirmed = isClient ? session.artisan_confirmed_at : session.client_confirmed_at;
          const overdue = !!myNext && new Date(myNext).getTime() < Date.now() && !myDone;
          const canOpen = session.source_type === 'gig_order' || !!contractLinks[session.source_id];
          return <Card key={session.id}><CardHeader className="pb-2"><div className="flex items-center justify-between gap-2"><CardTitle className="text-base">{session.source_type === 'gig_order' ? 'Physical gig order' : 'Onsite / hybrid job contract'}</CardTitle><Badge variant={session.status === 'ready' ? 'default' : 'secondary'}>{session.status === 'ready' ? 'Ready' : 'Meeting pending'}</Badge></div></CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-start gap-2 text-sm"><MapPin className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" /><span>{session.meeting_point || 'Meeting point not set yet'}</span></div>
              <p className="text-xs text-muted-foreground">{otherConfirmed ? 'The other participant confirmed the meeting point.' : 'Waiting for the other participant to confirm the meeting point.'}</p>
              {myNext && <div className={'flex items-center gap-2 text-xs ' + (overdue ? 'text-destructive font-medium' : 'text-muted-foreground')}><Clock className="h-3.5 w-3.5" />{overdue ? 'Your planned check-in is overdue — no alert has been sent.' : 'Next check-in: ' + new Date(myNext).toLocaleString()}</div>}
              {myLast && <p className="text-xs text-muted-foreground">Last check-in: {new Date(myLast).toLocaleString()}</p>}
              <Button size="sm" className="w-full" onClick={() => openEngagement(session)} disabled={!canOpen}>Open safety setup</Button>
            </CardContent></Card>;
        })}</div>}
    </div>
  );
}
