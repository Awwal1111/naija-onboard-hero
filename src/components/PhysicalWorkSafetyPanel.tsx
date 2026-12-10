import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, ShieldCheck, Navigation, RefreshCw, Share2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { clearPendingPhysicalLocationFixesForUser, deletePendingPhysicalLocationFix, getPendingPhysicalLocationFix, MAX_PENDING_LOCATION_AGE_MS, savePendingPhysicalLocationFix, type PendingPhysicalLocationFix } from '@/lib/physicalWorkLocationQueue';

type SourceType = 'gig_order' | 'job_application';
type SafetySession = {
  id: string;
  client_id: string;
  artisan_id: string;
  status: 'meeting_pending' | 'ready' | 'completed' | 'cancelled';
  meeting_point: string | null;
  client_confirmed_at: string | null;
  artisan_confirmed_at: string | null;
  client_sharing_enabled: boolean;
  artisan_sharing_enabled: boolean;
  client_lat: number | null;
  client_lng: number | null;
  client_location_updated_at: string | null;
  client_location_accuracy_m?: number | null;
  client_location_captured_at?: string | null;
  artisan_lat: number | null;
  artisan_lng: number | null;
  artisan_location_updated_at: string | null;
  artisan_location_accuracy_m?: number | null;
  artisan_location_captured_at?: string | null;
  client_next_checkin_at: string | null;
  client_last_checkin_at: string | null;
  client_work_completed_at: string | null;
  artisan_next_checkin_at: string | null;
  artisan_last_checkin_at: string | null;
  artisan_work_completed_at: string | null;
};

type TrustedContact = { id: string; contact_name: string; contact_phone: string };
const toLocalDateTimeInput = (value: string | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
type Props = { sourceType: SourceType; sourceId: string; currentUserId: string };

const isNetworkFailure = (error: any) => {
  const message = String(error?.message || error || '').toLowerCase();
  return !navigator.onLine || message.includes('failed to fetch') || message.includes('network') || message.includes('load failed') || message.includes('timeout');
};

export default function PhysicalWorkSafetyPanel({ sourceType, sourceId, currentUserId }: Props) {
  const { toast } = useToast();
  const [session, setSession] = useState<SafetySession | null>(null);
  const [meetingPoint, setMeetingPoint] = useState('');
  const [nextCheckinInput, setNextCheckinInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [eligible, setEligible] = useState(true);
  const [trustedContacts, setTrustedContacts] = useState<TrustedContact[]>([]);
  const [pendingFix, setPendingFix] = useState<PendingPhysicalLocationFix | null>(null);
  const [retryingPending, setRetryingPending] = useState(false);
  const retryingPendingRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    if (sourceType === 'job_application') {
      const { data: application, error: applicationError } = await (supabase as any).from('job_post_applications')
        .select('job_post_id').eq('id', sourceId).maybeSingle();
      if (applicationError || !application?.job_post_id) { setEligible(false); setLoading(false); return; }
      const { data: job, error: jobError } = await (supabase as any).from('job_posts')
        .select('job_type').eq('id', application.job_post_id).maybeSingle();
      if (jobError || !['onsite', 'hybrid'].includes(job?.job_type)) { setEligible(false); setLoading(false); return; }
    }
    setEligible(true);
    const { data, error } = await (supabase as any).from('physical_work_safety_sessions')
      .select('*').eq('source_type', sourceType).eq('source_id', sourceId).maybeSingle();
    if (error) {
      toast({ title: 'Safety details unavailable', description: error.message, variant: 'destructive' });
    } else {
      setSession(data as SafetySession | null);
      setMeetingPoint(data?.meeting_point || '');
      const isCurrentClient = data?.client_id === currentUserId;
      setNextCheckinInput(toLocalDateTimeInput(isCurrentClient ? data?.client_next_checkin_at : data?.artisan_next_checkin_at));
    }
    setLoading(false);
  }, [sourceType, sourceId, currentUserId, toast]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!session?.id || !currentUserId) { setPendingFix(null); return; }
    let cancelled = false;
    void getPendingPhysicalLocationFix(currentUserId, session.id).then(async fix => {
      if (cancelled) return;
      if (fix && (Date.now() - new Date(fix.capturedAt).getTime() > MAX_PENDING_LOCATION_AGE_MS || Date.now() < new Date(fix.capturedAt).getTime() - 30000)) {
        await deletePendingPhysicalLocationFix(currentUserId, session.id);
        if (!cancelled) {
          setPendingFix(null);
          toast({ title: 'Pending location expired', description: 'For your safety, an old or invalid location was discarded. Share a fresh location when ready.' });
        }
        return;
      }
      const { data: authData } = await supabase.auth.getUser();
      if (!cancelled && authData.user?.id === currentUserId) setPendingFix(fix);
      else if (!cancelled) setPendingFix(null);
    }).catch(() => {
      // Do not warn on ordinary page load; an IndexedDB failure is surfaced if an offline save is actually needed.
    });
    return () => { cancelled = true; };
  }, [session?.id, currentUserId, toast]);

  const previousUserIdRef = useRef(currentUserId);
  useEffect(() => {
    const previousUserId = previousUserIdRef.current;
    if (previousUserId && previousUserId !== currentUserId) {
      void clearPendingPhysicalLocationFixesForUser(previousUserId).catch(() => undefined);
      setPendingFix(null);
    }
    previousUserIdRef.current = currentUserId;
  }, [currentUserId]);

  useEffect(() => {
    const listener = supabase.auth.onAuthStateChange((event, authSession) => {
      if (event === 'SIGNED_OUT' || (authSession?.user?.id && authSession.user.id !== currentUserId)) {
        void clearPendingPhysicalLocationFixesForUser(currentUserId).catch(() => undefined);
        setPendingFix(null);
      }
    });
    return () => listener.data.subscription.unsubscribe();
  }, [currentUserId]);
  const loadTrustedContacts = useCallback(async () => {
    const { data, error } = await (supabase as any).from('physical_work_trusted_contacts')
      .select('id,contact_name,contact_phone').order('created_at', { ascending: true });
    if (!error) setTrustedContacts((data || []) as TrustedContact[]);
  }, []);
  useEffect(() => { void loadTrustedContacts(); }, [loadTrustedContacts]);

  const trustedContactWhatsAppLink = (contact: TrustedContact, mode: 'plan' | 'urgent' | 'arrived' = 'plan') => {
    if (!session?.meeting_point) return '#';
    let phone = contact.contact_phone.replace(/\D/g, '');
    // Accept Nigerian local mobile numbers as well as international E.164-style input.
    if (phone.length === 11 && phone.startsWith('0')) phone = '234' + phone.slice(1);
    if (phone.startsWith('2340')) phone = '234' + phone.slice(4);
    if (phone.startsWith('00')) phone = phone.slice(2);
    if (phone.length < 7 || phone.length > 15) return '#';
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(session.meeting_point);
    const ownLat = isClient ? session.client_lat : session.artisan_lat;
    const ownLng = isClient ? session.client_lng : session.artisan_lng;
    const ownUpdatedAt = isClient ? (session.client_location_captured_at || session.client_location_updated_at) : (session.artisan_location_captured_at || session.artisan_location_updated_at);
    const location = mySharing && ownLat != null && ownLng != null
      ? ' | My latest shared location (' + (ownUpdatedAt ? new Date(ownUpdatedAt).toLocaleString() : 'time unknown') + '): https://www.google.com/maps?q=' + ownLat + ',' + ownLng
      : ' | I have not shared a current location yet; please call me to confirm where I am.';
    const message = mode === 'urgent'
      ? 'URGENT: I need help with an in-person NaijaLancers work engagement. Agreed meeting point: ' + session.meeting_point + '. Map: ' + maps + location + ' Please call me now.'
      : mode === 'arrived'
        ? 'Safe-arrival check-in: I have arrived at the agreed meeting point for my in-person NaijaLancers work engagement. Meeting point: ' + session.meeting_point + '. Map: ' + maps + location + ' I am sending this message myself. Please call me if you do not hear from me again.'
        : 'Safety plan: I have an in-person work engagement through NaijaLancers. Agreed meeting point: ' + session.meeting_point + '. Map: ' + maps + location + ' I am sharing these details with you myself.';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
  };

  const run = async (action: () => Promise<any>, successMessage: string) => {
    setBusy(true);
    try {
      const result = await action();
      if (result?.error) throw result.error;
      if (result?.data?.error) throw new Error(result.data.error);
      toast({ title: successMessage });
      await load();
    } catch (error: any) {
      toast({ title: 'Could not update safety setup', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const start = () => run(
    () => (supabase as any).rpc('start_physical_work_safety', { p_source_type: sourceType, p_source_id: sourceId }),
    'Safety setup started'
  );

  const saveMeeting = () => {
    if (!session || meetingPoint.trim().length < 3) return;
    return run(
      () => (supabase as any).rpc('set_physical_work_meeting_point', {
        p_session_id: session.id, p_meeting_point: meetingPoint.trim(), p_lat: null, p_lng: null
      }),
      'Meeting point saved'
    );
  };

  const confirmMeeting = () => session && run(
    () => (supabase as any).rpc('confirm_physical_work_meeting', { p_session_id: session.id }),
    'Your meeting confirmation was saved'
  );

  const recordCheckin = (completed = false) => {
    if (!session) return;
    let nextCheckinAt: string | null = null;
    if (!completed && nextCheckinInput) {
      const parsed = new Date(nextCheckinInput);
      if (Number.isNaN(parsed.getTime())) {
        toast({ title: 'Choose a valid check-in time', variant: 'destructive' });
        return;
      }
      nextCheckinAt = parsed.toISOString();
      const minutes = (parsed.getTime() - Date.now()) / 60000;
      if (minutes < 5 || minutes > 24 * 60) {
        toast({ title: 'Choose a time 5 minutes to 24 hours from now', variant: 'destructive' });
        return;
      }
    }
    if (completed && !window.confirm('Mark your part of this work as safely completed? Your location sharing will stop.')) return;
    return run(
      () => (supabase as any).rpc('record_physical_work_checkin', {
        p_session_id: session.id,
        p_next_checkin_at: nextCheckinAt,
        p_work_completed: completed
      }),
      completed ? 'Your work completion was recorded' : 'Your safety check-in was recorded'
    );
  };

  const cancelPendingLocation = async () => {
    if (!session) return;
    try {
      await deletePendingPhysicalLocationFix(currentUserId, session.id);
      setPendingFix(null);
      toast({ title: 'Pending location cancelled' });
    } catch (error: any) {
      toast({ title: 'Could not cancel pending location', description: error?.message || 'Reconnect and try again.', variant: 'destructive' });
    }
  };

  const closeSession = (cancel: boolean) => {
    if (!session) return;
    const message = cancel ? 'Cancel this safety setup?' : 'End this safety session and clear shared locations?';
    if (!window.confirm(message)) return;
    return run(
      () => (supabase as any).rpc('finish_physical_work_safety', { p_session_id: session.id, p_cancel: cancel }),
      cancel ? 'Safety setup cancelled' : 'Safety session ended'
    );
  };

  const updateLocation = (enabled: boolean) => {
    if (!session) return;
    if (!enabled) {
      void deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
      setPendingFix(null);
      if (!navigator.onLine) {
        toast({ title: 'Pending location cancelled', description: 'Your unsent location was removed from this device. Reconnect and tap Stop sharing again to clear any location already shared with the other participant.' });
        return;
      }
      return run(
        () => (supabase as any).rpc('update_physical_work_location', {
          p_session_id: session.id, p_enabled: false, p_lat: null, p_lng: null,
          p_accuracy_m: null, p_captured_at: null
        }),
        'Location sharing stopped'
      );
    }
    if (!navigator.geolocation) {
      toast({ title: 'Location is not available', description: 'This device or browser does not support location sharing.', variant: 'destructive' });
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(async position => {
      const fix = {
        sessionId: session.id,
        userId: currentUserId,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
        capturedAt: new Date().toISOString()
      };
      try {
        if (!Number.isFinite(fix.accuracyMeters) || fix.accuracyMeters <= 0) {
          throw new Error('The device did not provide a reliable GPS accuracy reading. Please try again.');
        }
        const { error } = await (supabase as any).rpc('update_physical_work_location', {
          p_session_id: session.id, p_enabled: true,
          p_lat: fix.latitude, p_lng: fix.longitude,
          p_accuracy_m: fix.accuracyMeters, p_captured_at: fix.capturedAt
        });
        if (error) throw error;
        await deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
        setPendingFix(null);
        toast({ title: 'Location update shared', description: 'This is a one-time location fix, not live tracking.' });
        await load();
      } catch (error: any) {
        if (isNetworkFailure(error) && !String(error?.message || '').toLowerCase().includes('reliable gps accuracy')) {
          try {
            await savePendingPhysicalLocationFix(fix);
            setPendingFix({ ...fix, id: currentUserId + ':' + session.id });
            toast({ title: 'Location saved for a short retry', description: 'It is not shared yet. We will retry only while this safety screen is open and the app is in the foreground. It expires after 5 minutes.' });
          } catch (storageError: any) {
            toast({ title: 'Location was not shared', description: storageError?.message || 'Offline storage is unavailable. Reconnect and tap Share again.', variant: 'destructive' });
          }
        } else {
          toast({ title: 'Could not share location', description: error?.message || 'Please try again.', variant: 'destructive' });
        }
      } finally { setBusy(false); }
    }, error => {
      setBusy(false);
      toast({ title: 'Location permission needed', description: error.message || 'Allow location access and try again.', variant: 'destructive' });
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };

  const retryPendingLocation = useCallback(async () => {
    if (!session || !pendingFix || retryingPendingRef.current || document.visibilityState !== 'visible') return;
    if (Date.now() - new Date(pendingFix.capturedAt).getTime() > MAX_PENDING_LOCATION_AGE_MS) {
      await deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
      setPendingFix(null);
      toast({ title: 'Pending location expired', description: 'For your safety, the old location was discarded. Tap Share to request a fresh fix.' });
      return;
    }
    if (!navigator.onLine) return;
    retryingPendingRef.current = true;
    setRetryingPending(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || authData.user?.id !== currentUserId || pendingFix.userId !== currentUserId || pendingFix.sessionId !== session.id) {
        await deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
        setPendingFix(null);
        return;
      }
      const { data: latest, error: sessionError } = await (supabase as any).from('physical_work_safety_sessions')
        .select('id,client_id,artisan_id,status,client_work_completed_at,artisan_work_completed_at')
        .eq('id', session.id).maybeSingle();
      if (sessionError) throw sessionError;
      const isParticipant = latest && (latest.client_id === currentUserId || latest.artisan_id === currentUserId);
      const completedAt = latest?.client_id === currentUserId ? latest?.client_work_completed_at : latest?.artisan_work_completed_at;
      if (!isParticipant || latest.status !== 'ready' || completedAt) {
        await deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
        setPendingFix(null);
        toast({ title: 'Pending location discarded', description: 'The work session is no longer eligible for sharing.' });
        return;
      }
      const { error } = await (supabase as any).rpc('update_physical_work_location', {
        p_session_id: session.id, p_enabled: true,
        p_lat: pendingFix.latitude, p_lng: pendingFix.longitude,
        p_accuracy_m: pendingFix.accuracyMeters, p_captured_at: pendingFix.capturedAt
      });
      if (error) throw error;
      await deletePendingPhysicalLocationFix(currentUserId, session.id);
      setPendingFix(null);
      toast({ title: 'Earlier location update shared', description: 'Captured at ' + new Date(pendingFix.capturedAt).toLocaleTimeString() + '. It is not a live location.' });
      await load();
    } catch (error: any) {
      if (!isNetworkFailure(error)) {
        await deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
        setPendingFix(null);
        toast({ title: 'Pending location was discarded', description: error?.message || 'Please request a fresh location.', variant: 'destructive' });
      }
    } finally {
      retryingPendingRef.current = false;
      setRetryingPending(false);
    }
  }, [session, pendingFix, currentUserId, load, toast]);

  useEffect(() => {
    if (!pendingFix) return;
    const retryWhenForegrounded = () => { if (document.visibilityState === 'visible') void retryPendingLocation(); };
    window.addEventListener('online', retryWhenForegrounded);
    window.addEventListener('focus', retryWhenForegrounded);
    document.addEventListener('visibilitychange', retryWhenForegrounded);
    if (navigator.onLine) void retryPendingLocation();
    return () => {
      window.removeEventListener('online', retryWhenForegrounded);
      window.removeEventListener('focus', retryWhenForegrounded);
      document.removeEventListener('visibilitychange', retryWhenForegrounded);
    };
  }, [pendingFix, retryPendingLocation]);

  const isClient = session?.client_id === currentUserId;
  const myConfirmed = !!(isClient ? session?.client_confirmed_at : session?.artisan_confirmed_at);
  const otherConfirmed = !!(isClient ? session?.artisan_confirmed_at : session?.client_confirmed_at);
  const mySharing = !!(isClient ? session?.client_sharing_enabled : session?.artisan_sharing_enabled);
  const otherSharing = !!(isClient ? session?.artisan_sharing_enabled : session?.client_sharing_enabled);
  const otherLocationAt = isClient ? (session?.artisan_location_captured_at || session?.artisan_location_updated_at) : (session?.client_location_captured_at || session?.client_location_updated_at);
  const otherLocationAccuracy = isClient ? session?.artisan_location_accuracy_m : session?.client_location_accuracy_m;
  const otherLocationTimeSource = isClient
    ? (session?.artisan_location_captured_at ? 'device-reported capture time' : 'server receipt time')
    : (session?.client_location_captured_at ? 'device-reported capture time' : 'server receipt time');
  const otherLat = isClient ? session?.artisan_lat : session?.client_lat;
  const otherLng = isClient ? session?.artisan_lng : session?.client_lng;
  const myNextCheckinAt = isClient ? session?.client_next_checkin_at : session?.artisan_next_checkin_at;
  const myLastCheckinAt = isClient ? session?.client_last_checkin_at : session?.artisan_last_checkin_at;
  const myWorkCompletedAt = isClient ? session?.client_work_completed_at : session?.artisan_work_completed_at;
  const otherWorkCompletedAt = isClient ? session?.artisan_work_completed_at : session?.client_work_completed_at;
  const checkinOverdue = !!myNextCheckinAt && new Date(myNextCheckinAt).getTime() < Date.now() && !myWorkCompletedAt;

  useEffect(() => {
    if (session && (session.status !== 'ready' || myWorkCompletedAt)) {
      void deletePendingPhysicalLocationFix(currentUserId, session.id).catch(() => undefined);
      setPendingFix(null);
    }
  }, [session?.id, session?.status, myWorkCompletedAt, currentUserId]);

  if (!eligible) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Physical work safety</CardTitle>
        <p className="text-xs text-muted-foreground">For in-person work only. No background tracking.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <p className="text-sm text-muted-foreground">Loading safety setup…</p> : !session ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Set a meeting point and share location updates only when you choose. Both people must have approved NaijaLancers identity verification.</p>
            <Button onClick={start} disabled={busy}><ShieldCheck className="h-4 w-4 mr-2" />Start safety setup</Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <Badge variant={session.status === 'ready' ? 'default' : 'secondary'}>{session.status.replace('_', ' ')}</Badge>
              <Button size="sm" variant="ghost" onClick={() => void load()} disabled={busy}><RefreshCw className="h-4 w-4 mr-1" />Refresh</Button>
            </div>
            {(session.status === 'completed' || session.status === 'cancelled') && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">This safety session has ended. If the same physical job is still active, you can start a fresh safety setup.</p>
                <Button onClick={start} disabled={busy}><ShieldCheck className="h-4 w-4 mr-2" />Restart safety setup</Button>
              </div>
            )}
            {session.status === 'meeting_pending' && (
              <div className="space-y-2">
                <Label htmlFor={`meeting-${session.id}`}>Meeting point or public landmark</Label>
                <Input id={`meeting-${session.id}`} value={meetingPoint} onChange={e => setMeetingPoint(e.target.value)} placeholder="e.g. Kontagora Central Market main gate" maxLength={300} />
                <p className="text-xs text-muted-foreground">You can enter a known landmark or paste a Google Maps place link. Agree on a public, well-lit place. The meeting point locks after both people confirm.</p>
                <Button variant="outline" size="sm" onClick={saveMeeting} disabled={busy || meetingPoint.trim().length < 3}>Save meeting point</Button>
              </div>
            )}
            {session.meeting_point && <div className="rounded-md bg-muted p-3 text-sm"><div className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4" />Agreed meeting point</div><p className="mt-1">{session.meeting_point}</p><a className="mt-2 inline-block text-primary underline text-xs" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(session.meeting_point)}`} target="_blank" rel="noreferrer">Find this place on Google Maps</a></div>}
            {session.status !== 'ready' && (
              <div className="space-y-2">
                <p className="text-sm">{myConfirmed ? 'You confirmed the meeting point.' : 'Review the meeting point, then confirm it.'} {otherConfirmed ? 'The other person has also confirmed.' : 'Waiting for the other person to confirm.'}</p>
                <Button onClick={confirmMeeting} disabled={busy || !session.meeting_point || myConfirmed}>Confirm meeting point</Button>
              </div>
            )}
            {session.status === 'ready' && (
              <div className="space-y-2 border-t pt-3">
                {checkinOverdue && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-1">
                    <p className="text-sm font-semibold text-destructive">Your planned safety check-in is overdue.</p>
                    <p className="text-xs text-muted-foreground">NaijaLancers has not contacted anyone. Refreshing this page only displays the overdue status; it does not send an alert. If you need help, contact a trusted person or local emergency services directly.</p>
                  </div>
                )}
                {myWorkCompletedAt ? (
                  <div className="rounded-md bg-muted p-3 space-y-1">
                    <p className="text-sm font-medium">You marked your work safely completed.</p>
                    <p className="text-xs text-muted-foreground">{otherWorkCompletedAt ? 'Both participants have marked their work complete.' : 'The other participant has not yet marked their part complete.'}</p>
                  </div>
                ) : (
                  <>
                    <div className="rounded-md border p-3 space-y-2">
                      <p className="text-sm font-medium">Safety check-in</p>
                      <p className="text-xs text-muted-foreground">Choose when you plan to check in again. NaijaLancers will show an overdue warning when you reopen or refresh this screen; it will not automatically message anyone.</p>
                      <Label htmlFor={`checkin-${session.id}`}>Next check-in time (optional)</Label>
                      <Input id={`checkin-${session.id}`} type="datetime-local" value={nextCheckinInput} onChange={e => setNextCheckinInput(e.target.value)} />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => void recordCheckin(false)} disabled={busy}>I'm safe — check in</Button>
                        <Button size="sm" variant="outline" onClick={() => void recordCheckin(true)} disabled={busy}>Work completed safely</Button>
                      </div>
                      {myLastCheckinAt && <p className="text-xs text-muted-foreground">Last check-in recorded: {new Date(myLastCheckinAt).toLocaleString()}</p>}
                      {myNextCheckinAt && <p className="text-xs text-muted-foreground">Next check-in planned: {new Date(myNextCheckinAt).toLocaleString()}</p>}
                    </div>
                    <p className="text-sm font-medium">Location sharing</p>
                    <p className="text-xs text-muted-foreground">Tap to send one GPS fix. It updates only when you tap; it does not track you continuously. You can stop sharing at any time.</p>
                    {pendingFix && <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 space-y-2"><p className="text-sm font-medium">Location waiting to retry — not shared yet</p><p className="text-xs text-muted-foreground">Device-reported capture time: {new Date(pendingFix.capturedAt).toLocaleTimeString()} · GPS accuracy about {Math.round(pendingFix.accuracyMeters)} m. It expires after 5 minutes and retries only while this screen is open in the foreground.</p><Button size="sm" variant="outline" onClick={() => { void cancelPendingLocation(); }} disabled={busy || retryingPending}>{retryingPending ? 'Retry in progress…' : 'Cancel pending location'}</Button></div>}
                    <Button onClick={() => updateLocation(!mySharing)} disabled={busy || !!pendingFix} variant={mySharing ? 'destructive' : 'default'}>
                      <Navigation className="h-4 w-4 mr-2" />{mySharing ? 'Stop sharing my location' : 'Share my current location'}
                    </Button>
                  </>
                )}
                <p className="text-xs text-muted-foreground">{otherSharing ? 'The other person has enabled sharing.' : 'The other person has not shared a location.'}</p>
                {!myWorkCompletedAt && trustedContacts.length > 0 && session.meeting_point && (
                  <div className="rounded-md border p-3 space-y-2">
                    <p className="text-sm font-medium">Share your safety plan with family</p>
                    <p className="text-xs text-muted-foreground">Each link opens a WhatsApp draft; you must review and send it. A safe-arrival draft is not recorded by NaijaLancers. Urgent help is not an emergency dispatch service.</p>
                    {trustedContacts.map(contact => (
                      <div key={contact.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2 text-sm">
                        <span className="font-medium">{contact.contact_name}</span>
                        <div className="flex flex-wrap gap-2">
                          <a href={trustedContactWhatsAppLink(contact)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline"><Share2 className="h-3.5 w-3.5" />Share plan</a>
                          <a href={trustedContactWhatsAppLink(contact, 'arrived')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline"><Share2 className="h-3.5 w-3.5" />Safe arrival</a>
                          <a href={trustedContactWhatsAppLink(contact, 'urgent')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-destructive underline"><Share2 className="h-3.5 w-3.5" />Urgent help</a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {otherSharing && otherLat != null && otherLng != null && <div className="text-xs text-muted-foreground space-y-1"><p>Location capture time: {otherLocationAt ? new Date(otherLocationAt).toLocaleString() : 'Time unavailable'} ({otherLocationTimeSource}; may be earlier, not live)</p>{otherLocationAccuracy != null && <p>GPS accuracy: about {Math.round(otherLocationAccuracy)} m {otherLocationAccuracy > 100 ? '— this pin may be imprecise.' : ''}</p>}<a className="text-primary underline" href={`https://www.google.com/maps?q=${otherLat},${otherLng}`} target="_blank" rel="noreferrer">Open shared location in Google Maps</a></div>}
                {!myWorkCompletedAt && <Button size="sm" variant="outline" onClick={() => closeSession(false)} disabled={busy}>End safety session</Button>}
              </div>
            )}
            {session.status === 'meeting_pending' && (
              <Button size="sm" variant="outline" onClick={() => closeSession(true)} disabled={busy}>Cancel safety setup</Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
