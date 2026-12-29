import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, Package, Truck, ShieldAlert, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function MarketplaceOrders() {
  const { user } = useAuth();
  const { toast } = useToast();
  const client = useQueryClient();
  const [dispatchOrder, setDispatchOrder] = useState<string | null>(null);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [disputeOrder, setDisputeOrder] = useState<string | null>(null);
  const [reason, setReason] = useState("Item not received");
  const [details, setDetails] = useState("");
  const [fundingOrder, setFundingOrder] = useState<string | null>(null);
  const [fundingPin, setFundingPin] = useState("");

  const { data: orders = [], isLoading, error } = useQuery({
    queryKey: ["my-goods-orders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("goods_orders")
        .select("id,buyer_id,seller_id,status,currency,total_amount,fulfilment_method,buyer_note,delivery_address,created_at,accepted_at,dispatched_at,delivered_at,completed_at,goods_order_items(title_snapshot,unit_price,quantity,line_total),goods_deliveries(method,status,carrier,tracking_reference,dispatched_at,delivered_at),goods_disputes(id,status,reason,details,admin_response)")
        .or(`buyer_id.eq.${user!.id},seller_id.eq.${user!.id}`)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
    staleTime: 20_000,
    refetchInterval: 30_000,
  });

  const action = useMutation({
    mutationFn: async ({ name, args }: { name: string; args: Record<string, unknown> }) => {
      const { data, error } = await (supabase as any).rpc(name, args);
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error || "The order action was not completed.");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Order updated" });
      client.invalidateQueries({ queryKey: ["my-goods-orders", user?.id] });
      client.invalidateQueries({ queryKey: ["public-goods-listings"] });
      setDispatchOrder(null);
      setDisputeOrder(null);
      setFundingOrder(null);
      setFundingPin("");
      setDetails("");
    },
    onError: (error: any) => toast({ title: "Order action failed", description: error.message, variant: "destructive" }),
  });

  const submitFunding = (event: FormEvent, orderId: string) => {
    event.preventDefault();
    if (!/^\d{4}$/.test(fundingPin)) {
      toast({ title: "Enter your 4-digit transaction PIN", variant: "destructive" });
      return;
    }
    action.mutate({ name: "fund_goods_order", args: { p_order_id: orderId, p_pin: fundingPin } });
  };

  const submitDispatch = (event: FormEvent, orderId: string) => {
    event.preventDefault();
    action.mutate({
      name: "dispatch_goods_order",
      args: { p_order_id: orderId, p_carrier: carrier.trim() || null, p_tracking_reference: tracking.trim() || null, p_evidence: { submitted_by: "seller", submitted_at: new Date().toISOString() } },
    });
  };

  const submitDispute = (event: FormEvent, orderId: string) => {
    event.preventDefault();
    if (details.trim().length < 10) {
      toast({ title: "Add more details", description: "Please describe the issue in at least 10 characters.", variant: "destructive" });
      return;
    }
    action.mutate({
      name: "open_goods_dispute",
      args: { p_order_id: orderId, p_reason: reason, p_details: details.trim(), p_evidence: [] },
    });
  };

  const statusLabel: Record<string, string> = {
    awaiting_payment: "Awaiting payment", paid: "Paid", accepted: "Accepted",
    dispatched: "Dispatched", delivered: "Delivered", completed: "Completed",
    cancelled: "Cancelled", disputed: "Disputed", refunded: "Refunded",
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <Link to="/marketplace" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Marketplace</Link>
        <div className="mb-7"><Badge variant="secondary" className="mb-2">Buyer and seller workspace</Badge><h1 className="text-3xl font-bold">Marketplace orders</h1><p className="mt-2 text-muted-foreground">Track order progress, dispatch details and receipt confirmation.</p></div>
        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading orders...</p> : error ? <Card><CardContent className="py-10 text-center text-muted-foreground">Order tracking will be available after the marketplace database migrations are deployed.</CardContent></Card> : orders.length === 0 ? <Card><CardContent className="py-12 text-center"><Package className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">No marketplace orders yet</p><p className="mt-1 text-sm text-muted-foreground">Your purchases and sales will appear here.</p></CardContent></Card> :
          <div className="space-y-4">{orders.map((order: any) => {
            const isBuyer = order.buyer_id === user?.id;
            const delivery = Array.isArray(order.goods_deliveries) ? order.goods_deliveries[0] : order.goods_deliveries;
            const dispute = Array.isArray(order.goods_disputes) ? order.goods_disputes[0] : order.goods_disputes;
            const items = order.goods_order_items || [];
            return <Card key={order.id}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div><CardTitle className="text-base">{items.map((item: any) => item.title_snapshot).join(", ") || "Marketplace order"}</CardTitle><p className="mt-1 text-xs text-muted-foreground">Order {order.id.slice(0, 8)} · {isBuyer ? "You are the buyer" : "You are the seller"} · {new Date(order.created_at).toLocaleString()}</p></div>
                <Badge variant={order.status === "disputed" ? "destructive" : order.status === "completed" ? "default" : "secondary"}>{statusLabel[order.status] || order.status}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3"><div className="text-lg font-bold">{Number(order.total_amount).toLocaleString()} {order.currency || "NC"}</div><p className="text-sm text-muted-foreground capitalize">{order.fulfilment_method}</p></div>
                {items.map((item: any, i: number) => <div key={i} className="flex justify-between gap-3 border-t pt-2 text-sm"><span>{item.title_snapshot} × {item.quantity}</span><span>{Number(item.line_total).toLocaleString()} NC</span></div>)}
                {order.fulfilment_method === "delivery" && order.delivery_address && <div className="rounded-lg bg-muted/50 p-3 text-sm"><p className="font-medium">Delivery address</p><p className="whitespace-pre-wrap">{order.delivery_address}</p></div>}
                {delivery && <div className="rounded-lg bg-muted/50 p-3 text-sm"><p className="mb-1 flex items-center gap-2 font-medium"><Truck className="h-4 w-4" /> Delivery updates</p><p>Status: {delivery.status}</p>{delivery.carrier && <p>Carrier: {delivery.carrier}</p>}{delivery.tracking_reference && <p>Tracking reference: {delivery.tracking_reference}</p>}{delivery.dispatched_at && <p>Dispatched: {new Date(delivery.dispatched_at).toLocaleString()}</p>}{delivery.delivered_at && <p>Delivered: {new Date(delivery.delivered_at).toLocaleString()}</p>}</div>}
                {dispute && <div className="rounded-lg border border-destructive/30 p-3 text-sm"><p className="font-medium text-destructive">Dispute: {dispute.status}</p><p>{dispute.reason}</p><p className="mt-1 text-muted-foreground">{dispute.details}</p>{dispute.admin_response && <p className="mt-2">Admin response: {dispute.admin_response}</p>}</div>}
                <div className="flex flex-wrap gap-2">
                  {!isBuyer && order.status === "paid" && <Button size="sm" onClick={() => action.mutate({ name: "accept_goods_order", args: { p_order_id: order.id } })} disabled={action.isPending}>Accept order</Button>}
                  {!isBuyer && order.status === "accepted" && <Button size="sm" onClick={() => { setDispatchOrder(order.id); setCarrier(""); setTracking(""); }}>Add dispatch details</Button>}
                  {!isBuyer && order.status === "dispatched" && <Button size="sm" variant="outline" onClick={() => action.mutate({ name: "mark_goods_order_delivered", args: { p_order_id: order.id, p_evidence: { seller_marked_delivered_at: new Date().toISOString() } } })} disabled={action.isPending}>Mark delivered</Button>}
                  {isBuyer && order.status === "delivered" && <Button size="sm" onClick={() => action.mutate({ name: "confirm_goods_order_receipt", args: { p_order_id: order.id, p_evidence: { buyer_confirmed_at: new Date().toISOString() } } })} disabled={action.isPending}><CheckCircle2 className="mr-1 h-4 w-4" /> Confirm receipt</Button>}
                  {isBuyer && order.status === "awaiting_payment" && <>
                    <Button size="sm" onClick={() => { setFundingOrder(order.id); setFundingPin(""); }}>Pay with NC</Button>
                    <Button size="sm" variant="outline" onClick={() => action.mutate({ name: "cancel_unpaid_goods_order", args: { p_order_id: order.id } })} disabled={action.isPending}>Cancel unpaid order</Button>
                  </>}
                  {!["completed", "cancelled", "refunded", "disputed", "awaiting_payment"].includes(order.status) && !dispute && <Button size="sm" variant="destructive" onClick={() => { setDisputeOrder(order.id); setDetails(""); }}><ShieldAlert className="mr-1 h-4 w-4" /> Open dispute</Button>}
                </div>
                {fundingOrder === order.id && <form onSubmit={event => submitFunding(event, order.id)} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"><p className="font-medium sm:col-span-2">Secure {Number(order.total_amount).toLocaleString()} NC in SafePay</p><Input type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="4-digit transaction PIN" value={fundingPin} onChange={e => setFundingPin(e.target.value.replace(/\D/g, "").slice(0, 4))} /><div className="flex gap-2"><Button size="sm" type="submit" disabled={action.isPending || !/^\d{4}$/.test(fundingPin)}>Confirm NC payment</Button><Button size="sm" type="button" variant="outline" onClick={() => setFundingOrder(null)}>Cancel</Button></div><p className="text-xs text-muted-foreground sm:col-span-2">Your NC is held in SafePay until receipt confirmation or dispute resolution. Never share your PIN.</p></form>}
                {dispatchOrder === order.id && <form onSubmit={event => submitDispatch(event, order.id)} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"><p className="font-medium sm:col-span-2">Dispatch information</p><Input placeholder="Carrier (optional)" value={carrier} onChange={e => setCarrier(e.target.value)} maxLength={100} /><Input placeholder="Tracking reference (optional)" value={tracking} onChange={e => setTracking(e.target.value)} maxLength={160} /><div className="flex gap-2 sm:col-span-2"><Button size="sm" type="submit" disabled={action.isPending}>Save dispatch</Button><Button size="sm" type="button" variant="outline" onClick={() => setDispatchOrder(null)}>Cancel</Button></div></form>}
                {disputeOrder === order.id && <form onSubmit={event => submitDispute(event, order.id)} className="grid gap-3 rounded-lg border p-3"><p className="font-medium">Open a dispute</p><select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={reason} onChange={e => setReason(e.target.value)}><option>Item not received</option><option>Item damaged</option><option>Wrong item received</option><option>Item not as described</option><option>Other issue</option></select><Textarea required minLength={10} maxLength={5000} rows={3} placeholder="Explain what happened..." value={details} onChange={e => setDetails(e.target.value)} /><div className="flex gap-2"><Button size="sm" type="submit" disabled={action.isPending}>Submit dispute</Button><Button size="sm" type="button" variant="outline" onClick={() => setDisputeOrder(null)}>Cancel</Button></div></form>}
              </CardContent>
            </Card>;
          })}</div>}
      </div>
    </main>
  );
}
