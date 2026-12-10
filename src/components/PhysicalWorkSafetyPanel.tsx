import { useCallback, useEffect, useState } from 'react';
import { MapPin, ShieldCheck, Navigation, RefreshCw, UserRoundPlus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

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
  artisan_lat: number | null;
  artisan_lng: number | null;
  artisan_location_updated_at: string | null;
};

type TrustedContact = { id: string; contact_name: string; relationship: string | null; contact_phone: string };
type Props = { sourceType: SourceType; sourceId: string; currentUserId: string };

export default function PhysicalWorkSafetyPanel({ sourceType, sourceId, currentUserId }: Props) {
  const { toast } = useToast();
  const [session, setSession] = useState<SafetySession | null>(null);
  const [meetingPoint, setMeetingPoint] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [eligible, setEligible] = useState(true);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactRelationship, setContactRelationship] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactsLoading, setContactsLoading] = useState(false);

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
    }
    setLoading(false);
  }, [sourceType, sourceId, toast]);

  useEffect(() => { void load(); }, [load]);
  const loadTrustedContacts = useCallback(async () => {
    setContactsLoading(true);
    const { data, error } = await (supabase as any).from('physical_work_trusted_contacts')
      .select('id,contact_name,relationship,contact_phone').order('created_at', { ascending: true });
    if (error) toast({ title: 'Trusted contacts unavailable', description: error.message, variant: 'destructive' });
    else setContacts((data || []) as TrustedContact[]);
    setContactsLoading(false);
  }, [toast]);
  useEffect(() => { void loadTrustedContacts(); }, [loadTrustedContacts]);

  const addTrustedContact = async () => {
    const name = contactName.trim(); const phone = contactPhone.trim();
    if (name.length < 2 || phone.replaceAll(' ', '').length < 7) {
      toast({ title: 'Check the contact details', description: 'Enter a name and a valid phone number.', variant: 'destructive' }); return;
    }
    if (contacts.length >= 2) { toast({ title: 'Contact limit reached', description: 'You can save up to two trusted contacts.' }); return; }
    setBusy(true);
    const { error } = await (supabase as any).from('physical_work_trusted_contacts').insert({
      user_id: currentUserId, contact_name: name, relationship: contactRelationship.trim() || null, contact_phone: phone
    });
    setBusy(false);
    if (error) { toast({ title: 'Could not save trusted contact', description: error.message, variant: 'destructive' }); return; }
    setContactName(''); setContactRelationship(''); setContactPhone('');
    toast({ title: 'Trusted contact saved privately' }); await loadTrustedContacts();
  };

  const removeTrustedContact = async (contactId: string) => {
    if (!window.confirm('Remove this trusted contact from your private list?')) return;
    setBusy(true);
    const { error } = await (supabase as any).from('physical_work_trusted_contacts').delete().eq('id', contactId);
    setBusy(false);
    if (error) { toast({ title: 'Could not remove trusted contact', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Trusted contact removed' }); await loadTrustedContacts();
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
      return run(
        () => (supabase as any).rpc('update_physical_work_location', {
          p_session_id: session.id, p_enabled: false, p_lat: null, p_lng: null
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
      try {
        const { error } = await (supabase as any).rpc('update_physical_work_location', {
          p_session_id: session.id, p_enabled: true,
          p_lat: position.coords.latitude, p_lng: position.coords.longitude
        });
        if (error) throw error;
        toast({ title: 'Location update shared' });
        await load();
      } catch (error: any) {
        toast({ title: 'Could not share location', description: error?.message || 'Please try again.', variant: 'destructive' });
      } finally { setBusy(false); }
    }, error => {
      setBusy(false);
      toast({ title: 'Location permission needed', description: error.message || 'Allow location access and try again.', variant: 'destructive' });
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  };

  const isClient = session?.client_id === currentUserId;
  const myConfirmed = !!(isClient ? session?.client_confirmed_at : session?.artisan_confirmed_at);
  const otherConfirmed = !!(isClient ? session?.artisan_confirmed_at : session?.client_confirmed_at);
  const mySharing = !!(isClient ? session?.client_sharing_enabled : session?.artisan_sharing_enabled);
  const otherSharing = !!(isClient ? session?.artisan_sharing_enabled : session?.client_sharing_enabled);
  const otherLocationAt = isClient ? session?.artisan_location_updated_at : session?.client_location_updated_at;
  const otherLat = isClient ? session?.artisan_lat : session?.client_lat;
  const otherLng = isClient ? session?.artisan_lng : session?.client_lng;

  if (!eligible) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Physical work safety</CardTitle>
        <p className="text-xs text-muted-foreground">For in-person work only. No background tracking.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-lg border p-3 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><UserRoundPlus className="h-4 w-4" />My private trusted contacts</div>
          <p className="text-xs text-muted-foreground">Save up to two people you trust. Only you can view or manage these details. NaijaLancers does not notify them yet.</p>
          {contactsLoading ? <p className="text-xs text-muted-foreground">Loading contacts…</p> : contacts.map(contact => (
            <div key={contact.id} className="flex items-center justify-between gap-2 rounded-md bg-muted p-2">
              <div className="min-w-0"><p className="text-sm font-medium truncate">{contact.contact_name}{contact.relationship ? " · " + contact.relationship : ""}</p><p className="text-xs text-muted-foreground">{contact.contact_phone}</p></div>
              <Button type="button" size="icon" variant="ghost" aria-label={"Remove " + contact.contact_name} onClick={() => void removeTrustedContact(contact.id)} disabled={busy}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          {contacts.length < 2 && <div className="grid gap-2">
            <Input value={contactName} onChange={e => setContactName(e.target.value)} placeholder="Trusted person’s name" maxLength={100} />
            <Input value={contactRelationship} onChange={e => setContactRelationship(e.target.value)} placeholder="Relationship (optional)" maxLength={40} />
            <Input value={contactPhone} onChange={e => setContactPhone(e.target.value)} placeholder="Phone number (include country code)" inputMode="tel" maxLength={30} />
            <Button type="button" size="sm" variant="outline" onClick={() => void addTrustedContact()} disabled={busy || contactsLoading || contactName.trim().length < 2 || contactPhone.trim().length < 7}><UserRoundPlus className="h-4 w-4 mr-2" />Save trusted contact</Button>
          </div>}
          {contacts.length >= 2 && <p className="text-xs text-muted-foreground">You have saved the maximum of two trusted contacts.</p>}
        </div>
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
            <div className="space-y-2">
              <Label htmlFor={`meeting-${session.id}`}>Meeting point or public landmark</Label>
              <Input id={`meeting-${session.id}`} value={meetingPoint} onChange={e => setMeetingPoint(e.target.value)} placeholder="e.g. Kontagora Central Market main gate" maxLength={300} />
              <p className="text-xs text-muted-foreground">You can enter a known landmark or paste a Google Maps place link. Agree on a public, well-lit place.</p>
              <Button variant="outline" size="sm" onClick={saveMeeting} disabled={busy || meetingPoint.trim().length < 3}>Save meeting point</Button>
            </div>
            {session.meeting_point && <div className="rounded-md bg-muted p-3 text-sm"><div className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4" />Agreed meeting point</div><p className="mt-1">{session.meeting_point}</p></div>}
            {session.status !== 'ready' && (
              <div className="space-y-2">
                <p className="text-sm">{myConfirmed ? 'You confirmed the meeting point.' : 'Review the meeting point, then confirm it.'} {otherConfirmed ? 'The other person has also confirmed.' : 'Waiting for the other person to confirm.'}</p>
                <Button onClick={confirmMeeting} disabled={busy || !session.meeting_point || myConfirmed}>Confirm meeting point</Button>
              </div>
            )}
            {session.status === 'ready' && (
              <div className="space-y-2 border-t pt-3">
                <p className="text-sm font-medium">Location sharing</p>
                <p className="text-xs text-muted-foreground">Tap to send your current location. It updates only when you tap; it does not track you continuously. You can stop sharing at any time.</p>
                <Button onClick={() => updateLocation(!mySharing)} disabled={busy} variant={mySharing ? 'destructive' : 'default'}>
                  <Navigation className="h-4 w-4 mr-2" />{mySharing ? 'Stop sharing my location' : 'Share my current location'}
                </Button>
                <p className="text-xs text-muted-foreground">{otherSharing ? 'The other person has enabled sharing.' : 'The other person has not shared a location.'}</p>
                {otherSharing && otherLat != null && otherLng != null && <div className="text-xs text-muted-foreground space-y-1"><p>Last location update: {otherLocationAt ? new Date(otherLocationAt).toLocaleString() : 'Time unavailable'}</p><a className="text-primary underline" href={`https://www.google.com/maps?q=${otherLat},${otherLng}`} target="_blank" rel="noreferrer">Open shared location in Google Maps</a></div>}
                <Button size="sm" variant="outline" onClick={() => closeSession(false)} disabled={busy}>End safety session</Button>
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
