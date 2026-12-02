import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAdminRole } from "@/hooks/useAdminRole";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, ShieldAlert, Wallet } from "lucide-react";
import { format } from "date-fns";

type EscrowRow = {
  id: string; buyer_id: string; seller_id: string; amount: number; status: string;
  created_at: string; updated_at: string; expires_at: string | null;
  released_at: string | null; disputed_at: string | null; dispute_reason: string | null;
  admin_ruling: string | null; buyer?: string; seller?: string;
};
const PAGE_SIZE = 200;
const statusTone = (status: string) => status === "disputed" ? "destructive" : (status === "released" || status === "complete") ? "default" : (status === "cancelled" || status === "refunded") ? "secondary" : "outline";
const safeDate = (value: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : format(date, "PPp");
};

export function AdminEscrowOverview() {
  const { loading: roleLoading, hasAccess } = useAdminRole();
  const authorized = hasAccess("admin");
  const [rows, setRows] = useState<EscrowRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (roleLoading) return;
    if (!authorized) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const { data, error: queryError, count } = await supabase.from("safepay_transactions")
        .select("id,buyer_id,seller_id,amount,status,created_at,updated_at,expires_at,released_at,disputed_at,dispute_reason,admin_ruling", { count: "exact" })
        .order("created_at", { ascending: false }).range(0, PAGE_SIZE - 1);
      if (queryError) throw queryError;
      const transactions = data || [];
      const ids = [...new Set(transactions.flatMap(row => [row.buyer_id, row.seller_id]).filter(Boolean))];
      const { data: profiles, error: profileError } = ids.length
        ? await supabase.from("profiles").select("user_id,full_name").in("user_id", ids)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const names = new Map((profiles || []).map(profile => [profile.user_id, profile.full_name || "Unnamed user"]));
      setRows(transactions.map(row => ({ ...row, buyer: names.get(row.buyer_id) || "Unknown buyer", seller: names.get(row.seller_id) || "Unknown seller" })) as EscrowRow[]);
      setTotalCount(count ?? transactions.length);
    } catch (err: any) { setError(err?.message || "Could not load escrow records."); }
    finally { setLoading(false); }
  }, [authorized, roleLoading]);

  useEffect(() => { void load(); }, [load]);
  if (roleLoading) return <Card><CardContent className="py-10 text-center text-muted-foreground">Checking admin access…</CardContent></Card>;
  if (!authorized) return <Alert><ShieldAlert className="h-4 w-4" /><AlertDescription>Admin access is required to view escrow records.</AlertDescription></Alert>;
  if (loading) return <Card><CardContent className="py-10 text-center text-muted-foreground">Loading escrow records…</CardContent></Card>;

  const active = rows.filter(row => !["released", "complete", "cancelled", "refunded"].includes(row.status));
  const disputed = rows.filter(row => row.status === "disputed" || !!row.disputed_at);
  const released = rows.filter(row => row.status === "released" || row.status === "complete");

  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">SafePay Escrows</h3><p className="text-sm text-muted-foreground">Read-only view. No release, refund or balance controls.</p></div>
      <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button></div>
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">All records</p><p className="text-2xl font-bold">{totalCount.toLocaleString()}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Active in latest {PAGE_SIZE}</p><p className="text-2xl font-bold">{active.length}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Disputed in latest {PAGE_SIZE}</p><p className="text-2xl font-bold">{disputed.length}</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Released in latest {PAGE_SIZE}</p><p className="text-2xl font-bold">{released.length}</p></CardContent></Card>
    </div>
    <p className="text-xs text-muted-foreground">Showing {rows.length.toLocaleString()} newest records out of {totalCount.toLocaleString()} total. Status counts apply only to displayed records.</p>
    {rows.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No SafePay records found.</CardContent></Card> :
      <div className="space-y-3">{rows.map(row => <Card key={row.id}><CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-muted-foreground" /><span className="font-medium">₦{Number(row.amount || 0).toLocaleString()}</span><Badge variant={statusTone(row.status) as any}>{row.status}</Badge></div><span className="text-xs text-muted-foreground">{safeDate(row.created_at)}</span></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm"><div><span className="text-muted-foreground">Buyer: </span>{row.buyer}</div><div><span className="text-muted-foreground">Seller: </span>{row.seller}</div></div>
        <div className="rounded-md bg-muted/50 p-2 text-xs space-y-1 break-all">
          <p><span className="text-muted-foreground">Source:</span> SafePay</p><p><span className="text-muted-foreground">Escrow ID:</span> {row.id}</p>
          <p><span className="text-muted-foreground">Funding reference:</span> Not stored in the current SafePay record</p><p><span className="text-muted-foreground">Originating order / link:</span> Not recorded — legacy source requires investigation</p>
          {row.dispute_reason && <p className="text-destructive"><ShieldAlert className="inline h-3 w-3 mr-1" />Dispute: {row.dispute_reason}</p>}
          {row.admin_ruling && <p><span className="text-muted-foreground">Admin ruling:</span> {row.admin_ruling}</p>}
          {row.released_at && <p><span className="text-muted-foreground">Released:</span> {safeDate(row.released_at)}</p>}
          {row.expires_at && <p><span className="text-muted-foreground">Expires:</span> {safeDate(row.expires_at)}</p>}
        </div>
      </CardContent></Card>)}</div>}
  </div>;
}
