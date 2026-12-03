import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, ExternalLink, FileText, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { BottomNavBar } from '@/components/BottomNavBar';

type PaymentLink = {
  id: string; short_code: string; amount: number; currency: string; note: string | null;
  title: string | null; status: string; expires_at: string | null; created_at: string;
  seller_id: string; payer_id: string | null; safepay_id: string | null; kind: 'SafePay' | 'Standard';
};
type EscrowRow = {
  id: string; amount: number; status: string; created_at: string;
  buyer_id?: string; seller_id?: string; title?: string;
  context: 'SafePay' | 'Job escrow' | 'Gig order' | 'Hire contract';
  job_id?: string;
};

const statusClass = (status: string) => {
  if (['released', 'completed', 'funded', 'complete', 'paid'].includes(status)) return 'bg-green-100 text-green-800';
  if (status === 'disputed') return 'bg-amber-100 text-amber-800';
  if (['cancelled', 'expired', 'refunded'].includes(status)) return 'bg-muted text-muted-foreground';
  return 'bg-blue-100 text-blue-800';
};
const prettyStatus = (status: string) => status === 'funded' ? 'Paid' : status.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const money = (amount: number) => `NC ${Number(amount || 0).toLocaleString()}`;
const dateLabel = (date: string) => new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function PaymentsEscrowHub() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [escrows, setEscrows] = useState<EscrowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    try {
      const [safeLinksRes, standardLinksRes, safePayRes, legacyEscrowRes, gigsRes, contractsRes] = await Promise.all([
        supabase.from('safepay_payment_links').select('id,short_code,amount,currency,note,title,status,expires_at,created_at,seller_id,payer_id,safepay_id')
          .or(`seller_id.eq.${user.id},payer_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100),
        supabase.from('payment_requests').select('id,short_code,amount,note,status,expires_at,created_at,creator_user_id,paid_by_user_id,paid_at,paid_amount')
          .eq('creator_user_id', user.id).order('created_at', { ascending: false }).limit(100),
        supabase.from('safepay_transactions').select('id,amount,status,created_at,buyer_id,seller_id')
          .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100),
        supabase.from('escrow_payments').select('id,job_id,amount,status,created_at,client_id,expert_id')
          .or(`client_id.eq.${user.id},expert_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100),
        supabase.from('gig_orders').select('id,title,amount,status,created_at,buyer_id,seller_id')
          .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100),
        supabase.from('hire_contracts').select('id,title,escrow_held,status,created_at,client_id,expert_id')
          .or(`client_id.eq.${user.id},expert_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(100),
      ]);
      const errors = [safeLinksRes.error, standardLinksRes.error, safePayRes.error, legacyEscrowRes.error, gigsRes.error, contractsRes.error].filter(Boolean);
      if (errors.length) console.warn('[payments-hub] Some sources could not be loaded:', errors);

      const safeLinks = (safeLinksRes.data || []).map((r: any) => ({ ...r, kind: 'SafePay' as const }));
      const standardLinks = (standardLinksRes.data || []).map((r: any) => ({
        ...r, currency: 'NC', title: r.note || 'Payment request', seller_id: r.creator_user_id,
        payer_id: r.paid_by_user_id, safepay_id: null, kind: 'Standard' as const,
      }));
      setLinks([...safeLinks, ...standardLinks].sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ) as PaymentLink[]);

      const safe = (safePayRes.data || []).map((r: any) => ({ ...r, context: 'SafePay' as const }));
      const legacyEscrows = (legacyEscrowRes.data || []).map((r: any) => ({
        ...r, buyer_id: r.client_id, seller_id: r.expert_id, context: 'Job escrow' as const,
      }));
      const gigs = (gigsRes.data || []).map((r: any) => ({ ...r, context: 'Gig order' as const }));
      const contracts = (contractsRes.data || []).map((r: any) => ({
        ...r, amount: Number(r.escrow_held || 0), context: 'Hire contract' as const,
      }));
      setEscrows([...safe, ...legacyEscrows, ...gigs, ...contracts].sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ));
    } catch (error) {
      console.error('[payments-hub] Load failed:', error);
      toast.error('Could not load all payment records. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const visibleLinks = useMemo(() => links.filter(link => activeTab === 'all' || activeTab === 'links' || (activeTab === 'safepay' && link.kind === 'SafePay')), [links, activeTab]);
  const visibleEscrows = useMemo(() => escrows.filter(row => {
    if (activeTab === 'all') return true;
    if (activeTab === 'safepay') return row.context === 'SafePay';
    if (activeTab === 'gigs') return row.context === 'Gig order';
    if (activeTab === 'contracts') return row.context === 'Hire contract';
    return false;
  }), [escrows, activeTab]);

  const linkUrl = (link: PaymentLink) => `${window.location.origin}${link.kind === 'Standard' ? '/pay/req/' : '/escrow/pay/'}${link.short_code}`;
  const copyLink = async (link: PaymentLink) => {
    try { await navigator.clipboard.writeText(linkUrl(link)); toast.success('Payment link copied'); }
    catch { toast.error('Could not copy link. Open it and copy from your browser.'); }
  };
  const openEscrow = (row: EscrowRow) => {
    if (row.context === 'Job escrow' && row.job_id) navigate(`/jobs/${row.job_id}`);
    else if (row.context === 'Gig order') navigate(`/orders/${row.id}`);
    else if (row.context === 'Hire contract') navigate(`/contracts/${row.id}`);
    else {
      const other = row.buyer_id === user?.id ? row.seller_id : row.buyer_id;
      if (other) navigate(`/chat/${other}`);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Go back"><ArrowLeft className="h-5 w-5" /></Button>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold">Payments & Escrow</h1>
            <p className="text-sm text-muted-foreground">Manage payment requests and track money held for your work</p>
          </div>
          <Button variant="outline" size="icon" onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Payment links</p><p className="text-2xl font-bold">{links.length}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Escrow records</p><p className="text-2xl font-bold">{escrows.length}</p></CardContent></Card>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/wallet')}><Wallet className="h-4 w-4 mr-2" />Wallet</Button>
          <Button variant="outline" onClick={() => navigate('/activity-log')}><FileText className="h-4 w-4 mr-2" />Transaction history</Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full grid grid-cols-3 h-auto">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="links">Payment links</TabsTrigger>
            <TabsTrigger value="safepay">SafePay</TabsTrigger>
          </TabsList>
          <div className="mt-2 flex gap-2 flex-wrap">
            <Button size="sm" variant={activeTab === 'gigs' ? 'default' : 'outline'} onClick={() => setActiveTab('gigs')}>Gig escrow</Button>
            <Button size="sm" variant={activeTab === 'contracts' ? 'default' : 'outline'} onClick={() => setActiveTab('contracts')}>Contracts</Button>
          </div>
          <TabsContent value={activeTab} className="space-y-3 mt-4">
            {loading ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading your payment records…</CardContent></Card> : (
              <>
                {visibleLinks.map(link => {
                  const expired = link.status === 'pending' && !!link.expires_at && new Date(link.expires_at) <= new Date();
                  const linkStatus = expired ? 'expired' : link.status;
                  return (
                  <Card key={`link-${link.id}`}>
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="rounded-full bg-primary/10 p-2"><ExternalLink className="h-4 w-4 text-primary" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm">{link.title || link.note || 'Payment request'}</p>
                          <Badge variant="outline">{link.kind}</Badge>
                          <Badge className={statusClass(linkStatus)}>{prettyStatus(linkStatus)}</Badge>
                        </div>
                        <p className="text-sm font-medium mt-1">{money(link.amount)}</p>
                        <p className="text-xs text-muted-foreground">Created {dateLabel(link.created_at)}{link.expires_at ? ` · Expires ${dateLabel(link.expires_at)}` : ''}</p>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Button size="icon" variant="outline" onClick={() => copyLink(link)} aria-label="Copy payment link"><Copy className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => window.open(linkUrl(link), '_self')} aria-label="Open payment link"><ExternalLink className="h-4 w-4" /></Button>
                      </div>
                    </CardContent>
                  </Card>
                  );
                })}
                {visibleEscrows.map(row => (
                  <Card key={`${row.context}-${row.id}`}>
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="rounded-full bg-primary/10 p-2"><ShieldCheck className="h-4 w-4 text-primary" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap"><p className="font-semibold text-sm">{row.title || row.context}</p><Badge className={statusClass(row.status)}>{prettyStatus(row.status)}</Badge></div>
                        <p className="text-xs text-muted-foreground mt-1">{row.context} · {dateLabel(row.created_at)}</p>
                        <p className="text-sm font-medium mt-1">{money(row.amount)}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openEscrow(row)}>Open</Button>
                    </CardContent>
                  </Card>
                ))}
                {visibleLinks.length === 0 && visibleEscrows.length === 0 && (
                  <Card><CardHeader><CardTitle className="text-base">Nothing here yet</CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">Payment links and escrow activity will appear here when you create or participate in them.</CardContent></Card>
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      </div>
      <BottomNavBar />
    </div>
  );
}
