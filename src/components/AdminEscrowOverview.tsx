import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, ShieldAlert, Wallet } from "lucide-react";
import { format } from "date-fns";

type EscrowRow = {
  id: string; buyer_id: string; seller_id: string; amount: number; status: string;
  created_at: string; updated_at: string; expires_at: string | null;
  released_at: string | null; disputed_at: string | null; dispute_reason: string | null;
  admin_ruling: string | null;
  buyer?: string; seller?: string;
};

const statusTone = (status: string) => {
  if (status === "released") return "default";
  if (status === "disputed") return "destructive";
  if (status === "cancelled" || status === "refunded") return "secondary";
  return "outline";
};

export function AdminEscrowOverview() {
  const [rows, setRows] = useState<EscrowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from("safepay_transactions")
        .select("id,buyer_id,seller_id,amount,status,created_at,updated_at,expires_at,released_at,disputed_at,dispute_reason,admin_ruling")
        .order("created_at", { ascending: false })
        .limit(200);
      if (queryError) throw queryError;

      const transactions = data || [];
      const ids = [...new Set(transactions.flatMap(row => [row.buyer_id, row.seller_id]).filter(Boolean))];
      const { data: profiles, error: profileError } = ids.length
        ? await supabase.from("profiles").select("user_id,full_name").in("user_id", ids)
        : { data: [], error: null };
      if (profileError) throw profileError;

      const names = new Map((profiles || []).map(profile => [profile.user_id, profile.full_name || "Unnamed user"]));
      setRows(transactions.map(row => ({
        ...row,
        buyer: names.get(row.buyer_id) || "Unknown buyer",
        seller: names.get(row.seller_id) || "Unknown seller",
      })) as EscrowRow[]);
    } catch (err: any) {
      setError(err?.message || "Could not load escrow records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const active = rows.filter(row => !["released", "cancelled", "refunded"].includes(row.status));
  const disputed = rows.filter(row => row.status === "disputed" || !!row.disputed_at);
  const released = rows.filter(row => row.status === "released");
  const formatAmount = (amount: number) => `₦${Number(amount || 0).toLocaleString()}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">SafePay Escrows</h3>
          <p className="text-sm text-muted-foreground">Read-only overview of existing SafePay records.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total records</p><p className="text-2xl font-bold">{rows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Active / awaiting</p><p className="text-2xl font-bold">{active.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Disputed</p><p className="text-2xl font-bold">{disputed.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Released</p><p className="text-2xl font-bold">{released.length}</p></CardContent></Card>
      </div>

      {error && <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
      {loading ? <div className="py-10 text-center text-muted-foreground">Loading escrow records…</div> :
        rows.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">No SafePay records found.</CardContent></Card> :
        <div className="space-y-3">
          {rows.map(row => (
            <Card key={row.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-muted-foreground" /><span className="font-medium">{formatAmount(row.amount)}</span><Badge variant={statusTone(row.status) as any}>{row.status}</Badge></div>
                  <span className="text-xs text-muted-foreground">{format(new Date(row.created_at), "PPp")}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <div><span className="text-muted-foreground">Buyer: </span>{row.buyer}</div>
                  <div><span className="text-muted-foreground">Seller: </span>{row.seller}</div>
                </div>
                <div className="rounded-md bg-muted/50 p-2 text-xs space-y-1">
                  <p><span className="text-muted-foreground">Source:</span> SafePay</p>
                  <p><span className="text-muted-foreground">Escrow ID:</span> {row.id}</p>
                  <p><span className="text-muted-foreground">Funding reference:</span> Not stored in the current SafePay record</p>
                  <p><span className="text-muted-foreground">Originating order / link:</span> Not recorded — legacy source requires investigation</p>
                  {row.dispute_reason && <p className="text-destructive"><ShieldAlert className="inline h-3 w-3 mr-1" />Dispute: {row.dispute_reason}</p>}
                  {row.admin_ruling && <p><span className="text-muted-foreground">Admin ruling:</span> {row.admin_ruling}</p>}
                  {row.released_at && <p><span className="text-muted-foreground">Released:</span> {format(new Date(row.released_at), "PPp")}</p>}
                  {row.expires_at && <p><span className="text-muted-foreground">Expires:</span> {format(new Date(row.expires_at), "PPp")}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>}
    </div>
  );
}
