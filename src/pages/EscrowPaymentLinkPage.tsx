import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ShieldCheck, Clock3, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { toast } from 'sonner';

type PublicLink = {
  amount: number; currency: string; note: string | null; title: string | null;
  status: string; expires_at: string; seller_name: string; seller_username: string | null;
  already_paid: boolean;
};

export default function EscrowPaymentLinkPage() {
  const { shortCode = '' } = useParams();
  const location = useLocation();
  const { user, loading: authLoading } = useAuthContext();
  const [link, setLink] = useState<PublicLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState('');
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (supabase as any).rpc('get_safepay_payment_link', { p_short_code: shortCode })
      .then(({ data, error: rpcError }: any) => {
        if (!alive) return;
        if (rpcError || !data?.success) {
          setError(data?.error || rpcError?.message || 'This payment link is unavailable.');
        } else {
          setLink(data as PublicLink);
          setPaid(Boolean(data.already_paid));
          if (data.status !== 'pending' && data.status !== 'funded') {
            setError('This payment link is no longer active.');
          }
        }
      })
      .catch((e: any) => alive && setError(e?.message || 'Could not load payment link.'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [shortCode]);

  const pay = async () => {
    if (!user) return;
    if (!/^[0-9]{4}$/.test(pin)) {
      toast.error('Enter your 4-digit transaction PIN.');
      return;
    }
    setPaying(true);
    try {
      const { data, error: rpcError } = await (supabase as any).rpc('fund_safepay_payment_link', {
        p_short_code: shortCode, p_pin: pin,
      });
      if (rpcError) throw rpcError;
      if (!data?.success) throw new Error(data?.error || 'Payment could not be completed.');
      setPaid(true);
      setPin('');
      toast.success('Payment secured in SafePay escrow.');
    } catch (e: any) {
      toast.error(e?.message || 'Payment could not be completed.');
    } finally {
      setPaying(false);
    }
  };

  if (loading || authLoading) return <main className="min-h-screen grid place-items-center p-6"><p className="text-sm text-muted-foreground">Loading secure payment…</p></main>;

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 rounded-full bg-primary/10 p-3"><ShieldCheck className="h-7 w-7 text-primary" /></div>
          <CardTitle>NaijaLancers SafePay</CardTitle>
          <CardDescription>Secure escrow payment request</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && !link ? (
            <div className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive flex gap-2"><AlertCircle className="h-5 w-5 shrink-0" />{error}</div>
          ) : link ? (
            <>
              <div className="rounded-xl bg-muted/50 p-4 space-y-2">
                <p className="text-sm text-muted-foreground">Payment requested by</p>
                <p className="font-semibold">{link.seller_name}{link.seller_username ? ` · @${link.seller_username}` : ''}</p>
                <div className="py-2">
                  <p className="text-xs text-muted-foreground">Amount to secure</p>
                  <p className="text-3xl font-bold tabular-nums">{Number(link.amount).toLocaleString()} NC</p>
                </div>
                {link.note && <p className="text-sm whitespace-pre-wrap">{link.note}</p>}
                <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />Expires {new Date(link.expires_at).toLocaleString()}</p>
              </div>
              {paid || link.already_paid ? (
                <div className="rounded-lg bg-emerald-500/10 p-4 text-sm flex gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /><div><p className="font-semibold">Payment secured</p><p className="text-muted-foreground">Funds are held in SafePay. The seller must complete the work and you must approve release.</p></div></div>
              ) : error ? (
                <p className="text-sm text-destructive">{error}</p>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Sign in to your NaijaLancers account to pay securely from your NC wallet.</p>
                  <Button asChild className="w-full"><Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`}>Sign in to continue</Link></Button>
                </div>
              ) : user.id === undefined ? null : (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="payment-pin">Transaction PIN</Label>
                    <Input id="payment-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\\D/g, '').slice(0,4))} placeholder="4-digit PIN" />
                  </div>
                  <Button className="w-full" onClick={pay} disabled={paying || pin.length !== 4}>{paying ? 'Securing payment…' : `Pay ${Number(link.amount).toLocaleString()} NC into escrow`}</Button>
                  <p className="text-xs text-center text-muted-foreground">Your PIN is checked securely by NaijaLancers. It is never stored by this page.</p>
                </div>
              )}
            </>
          ) : null}
          <p className="text-xs text-center text-muted-foreground">Never share your transaction PIN. NaijaLancers will hold funds until the SafePay work is completed and approved.</p>
        </CardContent>
      </Card>
    </main>
  );
}
