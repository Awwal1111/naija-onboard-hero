import { useCallback, useEffect, useState } from 'react';
import { UserRoundPlus, Trash2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type TrustedContact = { id: string; contact_name: string; relationship: string | null; contact_phone: string };

export default function PhysicalWorkTrustedContacts() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) { setContacts([]); setLoading(false); return; }
    setLoading(true);
    const { data, error } = await (supabase as any).from('physical_work_trusted_contacts')
      .select('id,contact_name,relationship,contact_phone').order('created_at', { ascending: true });
    if (error) toast({ title: 'Trusted contacts unavailable', description: error.message, variant: 'destructive' });
    else setContacts((data || []) as TrustedContact[]);
    setLoading(false);
  }, [user?.id, toast]);
  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    const cleanPhone = phone.trim();
    const digits = cleanPhone.replace(/\\D/g, '');
    if (!user?.id || name.trim().length < 2 || digits.length < 7 || digits.length > 15) {
      toast({ title: 'Check the contact details', description: 'Enter a name and a valid phone number.', variant: 'destructive' }); return;
    }
    if (contacts.length >= 2) { toast({ title: 'Contact limit reached', description: 'You can save up to two trusted contacts.' }); return; }
    setBusy(true);
    const { error } = await (supabase as any).from('physical_work_trusted_contacts').insert({
      user_id: user.id, contact_name: name.trim(), relationship: relationship.trim() || null, contact_phone: cleanPhone
    });
    setBusy(false);
    if (error) { toast({ title: 'Could not save trusted contact', description: error.message, variant: 'destructive' }); return; }
    setName(''); setRelationship(''); setPhone('');
    toast({ title: 'Trusted contact saved privately' }); await load();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Remove this trusted contact from your private list?')) return;
    setBusy(true);
    const { error } = await (supabase as any).from('physical_work_trusted_contacts').delete().eq('id', id);
    setBusy(false);
    if (error) { toast({ title: 'Could not remove trusted contact', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Trusted contact removed' }); await load();
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" />Trusted people for physical work</CardTitle>
        <p className="text-xs text-muted-foreground">Save up to two people you trust. Only you can view or manage these details.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <p className="text-sm text-muted-foreground">Loading trusted contacts…</p> : contacts.map(contact => (
          <div key={contact.id} className="flex items-center justify-between gap-2 rounded-md bg-muted p-3">
            <div className="min-w-0"><p className="text-sm font-medium truncate">{contact.contact_name}{contact.relationship ? ' · ' + contact.relationship : ''}</p><p className="text-xs text-muted-foreground">{contact.contact_phone}</p></div>
            <Button type="button" size="icon" variant="ghost" aria-label={'Remove ' + contact.contact_name} onClick={() => void remove(contact.id)} disabled={busy}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        {!loading && contacts.length < 2 && <div className="grid gap-2">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="Trusted person's name" maxLength={100} />
          <Input value={relationship} onChange={e => setRelationship(e.target.value)} placeholder="Relationship (optional)" maxLength={40} />
          <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number (include country code)" inputMode="tel" maxLength={30} />
          <Button type="button" variant="outline" onClick={() => void add()} disabled={busy || name.trim().length < 2 || phone.trim().length < 7}><UserRoundPlus className="h-4 w-4 mr-2" />Save trusted contact</Button>
        </div>}
        {!loading && contacts.length >= 2 && <p className="text-xs text-muted-foreground">You have saved the maximum of two trusted contacts.</p>}
        <p className="text-xs text-muted-foreground">NaijaLancers stores these details privately. During an active safety session, you may choose to open a WhatsApp message draft and send your plan, safe-arrival check-in, or urgent-help message yourself. Nothing is sent automatically.</p>
      </CardContent>
    </Card>
  );
}
