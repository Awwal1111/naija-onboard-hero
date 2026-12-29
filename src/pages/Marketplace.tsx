import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Search, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuthContext as useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";


const demoExamples = [
  { category: "Electronics", title: "Demo smartphone", description: "Illustrative phone listing with charger and protective case.", price: "Example price: 85 NC" },
  { category: "Fashion", title: "Demo sneakers", description: "Illustrative casual shoes with example size and colour options.", price: "Example price: 28 NC" },
  { category: "Home", title: "Demo study desk", description: "Illustrative compact desk and home workspace furniture listing.", price: "Example price: 95 NC" },
  { category: "Digital products", title: "Demo CV template pack", description: "Illustrative downloadable templates for job applications and portfolios.", price: "Example price: 8 NC" },
];

export default function Marketplace() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [checkoutQuantity, setCheckoutQuantity] = useState("1");
  const [fulfilmentMethod, setFulfilmentMethod] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const [transactionPin, setTransactionPin] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const { data: listings = [], isLoading, error } = useQuery({
    queryKey: ["public-goods-listings"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("goods_listings")
        .select("id, title, description, category, condition, price, currency, quantity, location_text, images, accepts_pickup, offers_delivery, created_at")
        .eq("status", "active")
        .eq("moderation_status", "approved")
        .gt("quantity", 0)
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
    retry: false,
  });
  const filtered = useMemo(() => listings.filter((item: any) =>
    `${item.title} ${item.description} ${item.category} ${item.location_text}`.toLowerCase().includes(search.toLowerCase())
  ), [listings, search]);

  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link>
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge variant="secondary" className="mb-2">NaijaLancers Marketplace</Badge>
            <h1 className="text-3xl font-bold">Buy and sell physical goods</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">Browse approved listings from sellers. Viewing products is open to everyone. Sign in when you are ready to sell, manage orders or take part in a transaction.</p>
          </div>
          <div className="flex flex-wrap gap-2">{user && <Button asChild variant="outline"><Link to="/marketplace/orders">My orders</Link></Button>}<Button asChild><Link to="/marketplace/manage">{user ? "Manage my listings" : "Sign in to sell"}</Link></Button></div>
        </div>
        <div className="relative mb-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search items or location..." className="pl-9" />
        </div>
        <section aria-labelledby="demo-marketplace-heading" className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="demo-marketplace-heading" className="text-xl font-bold">Explore example listings</h2>
              <p className="text-sm text-muted-foreground">A few simple text-only examples. Real seller listings appear below.</p>
            </div>
            <Badge variant="destructive">DEMO / EXAMPLE — NOT FOR SALE</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {demoExamples.filter(item => `${item.title} ${item.category} ${item.description}`.toLowerCase().includes(search.toLowerCase())).map(item => (
              <Card key={item.title} className="h-full border-dashed">
                <CardHeader className="space-y-2 p-4 pb-2">
                  <Badge variant="outline" className="w-fit">{item.category}</Badge>
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </CardHeader>
                <CardContent className="space-y-2 p-4 pt-2">
                  <p className="font-semibold">{item.price}</p>
                  <p className="text-xs font-bold text-destructive">DEMO / EXAMPLE — NOT FOR SALE</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading marketplace...</p> :
          error ? <Card><CardContent className="py-10 text-center"><Store className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">Marketplace listings are not available yet</p><p className="mt-1 text-sm text-muted-foreground">The catalogue will appear after its database setup is deployed.</p></CardContent></Card> :
          filtered.length === 0 ? <Card><CardContent className="py-12 text-center"><Store className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">No listings found</p><p className="mt-1 text-sm text-muted-foreground">Try another search or check back soon.</p></CardContent></Card> :
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item: any) => (
              <Card key={item.id} className="overflow-hidden">
                {Array.isArray(item.images) && item.images[0] && <img src={item.images[0]} alt={item.title} loading="lazy" className="h-48 w-full bg-muted object-cover" />}
                <CardHeader className="space-y-2 p-4 pb-2">
                  <div className="flex items-center justify-between gap-2"><Badge variant="outline" className="capitalize">{item.condition}</Badge><Badge variant="secondary">{item.category}</Badge></div>
                  <h2 className="line-clamp-2 font-semibold">{item.title}</h2>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                </CardHeader>
                <CardContent className="space-y-2 px-4 py-2">
                  <p className="text-lg font-bold text-primary">{Number(item.price).toLocaleString()} {item.currency || "NC"}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{item.location_text}</p>
                  <p className="text-xs text-muted-foreground">{item.quantity} available · {item.accepts_pickup ? "Pickup" : ""}{item.accepts_pickup && item.offers_delivery ? " · " : ""}{item.offers_delivery ? "Delivery" : ""}</p>
                </CardContent>
                <CardFooter className="p-4 pt-1"><Button className="w-full" variant="outline" onClick={() => { setSelected(item); setCheckoutQuantity("1"); setFulfilmentMethod(item.accepts_pickup ? "pickup" : "delivery"); setDeliveryAddress(""); setBuyerNote(""); setTransactionPin(""); }}>View item</Button></CardFooter>
              </Card>
            ))}
          </div>}
      </div>
      <Dialog open={!!selected} onOpenChange={open => { if (!open) { setSelected(null); setTransactionPin(""); } }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          {selected && <>
            <DialogHeader><DialogTitle>{selected.title}</DialogTitle></DialogHeader>
            {Array.isArray(selected.images) && selected.images.length > 0 && <div className="flex gap-2 overflow-x-auto">{selected.images.map((url: string) => <img key={url} src={url} alt={selected.title} className="h-40 min-w-40 rounded-md bg-muted object-cover" />)}</div>}
            <p className="text-xl font-bold text-primary">{Number(selected.price).toLocaleString()} {selected.currency || "NC"}</p>
            <p className="whitespace-pre-wrap text-sm">{selected.description}</p>
            <p className="text-sm text-muted-foreground"><MapPin className="mr-1 inline h-4 w-4" />{selected.location_text}</p>
            <div className="mt-4 space-y-3 border-t pt-4">
              <p className="font-semibold">Place an order with NC</p>
              {!user ? <div className="space-y-2"><p className="text-sm text-muted-foreground">Sign in before ordering. Your NC balance is not touched until you confirm with your transaction PIN.</p><Button asChild className="w-full"><Link to="/login">Sign in to buy</Link></Button></div> : <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm"><span className="font-medium">Quantity</span><Input type="number" min="1" max={selected.quantity} step="1" value={checkoutQuantity} onChange={e => setCheckoutQuantity(e.target.value)} /></label>
                  <label className="space-y-1 text-sm"><span className="font-medium">Fulfilment</span><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={fulfilmentMethod} onChange={e => setFulfilmentMethod(e.target.value as "pickup" | "delivery")}><option value="pickup" disabled={!selected.accepts_pickup}>Pickup</option><option value="delivery" disabled={!selected.offers_delivery}>Delivery</option></select></label>
                </div>
                {fulfilmentMethod === "delivery" && <label className="block space-y-1 text-sm"><span className="font-medium">Delivery address</span><Textarea required minLength={8} maxLength={500} rows={2} placeholder="Full delivery address, town and state" value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} /></label>}
                <label className="block space-y-1 text-sm"><span className="font-medium">Note to seller (optional)</span><Textarea maxLength={2000} rows={2} value={buyerNote} onChange={e => setBuyerNote(e.target.value)} placeholder="Any useful order details..." /></label>
                <label className="block space-y-1 text-sm"><span className="font-medium">4-digit transaction PIN</span><Input type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="Enter PIN to lock NC in SafePay" value={transactionPin} onChange={e => setTransactionPin(e.target.value.replace(/\D/g, "").slice(0, 4))} /></label>
                <p className="text-xs text-muted-foreground">Total: {(Number(selected.price) * Math.max(0, Number(checkoutQuantity) || 0)).toLocaleString()} NC. Funds are held in SafePay; the seller receives them only after you confirm receipt or a dispute is resolved. A 30-minute unpaid order reserves stock.</p>
                <Button className="w-full" disabled={checkingOut || !/^\d{4}$/.test(transactionPin) || !Number.isInteger(Number(checkoutQuantity)) || Number(checkoutQuantity) < 1 || Number(checkoutQuantity) > Number(selected.quantity) || (fulfilmentMethod === "delivery" && deliveryAddress.trim().length < 8)} onClick={async () => {
                  setCheckingOut(true);
                  let createdOrderId: string | null = null;
                  try {
                    const { data: created, error: createError } = await (supabase as any).rpc("create_goods_order", {
                      p_listing_id: selected.id,
                      p_quantity: Number(checkoutQuantity),
                      p_fulfilment_method: fulfilmentMethod,
                      p_buyer_note: buyerNote.trim() || null,
                      p_delivery_address: fulfilmentMethod === "delivery" ? deliveryAddress.trim() : null,
                    });
                    if (createError) throw createError;
                    if (!created?.success || !created?.order_id) throw new Error("The order could not be created.");
                    createdOrderId = created.order_id;
                    const { data: funded, error: fundError } = await (supabase as any).rpc("fund_goods_order", {
                      p_order_id: createdOrderId,
                      p_pin: transactionPin,
                    });
                    if (fundError) throw fundError;
                    if (funded?.success !== true) throw new Error(funded?.error || "NC funding was not completed.");
                    toast({ title: "NC secured in SafePay", description: "Your order is funded. Follow its progress in Marketplace orders." });
                    setSelected(null);
                    navigate("/marketplace/orders");
                  } catch (error: any) {
                    if (createdOrderId) {
                      toast({ title: "Order created but not funded", description: error.message + " Your stock reservation remains unpaid for 30 minutes. Open My orders to retry payment or cancel it.", variant: "destructive" });
                      setSelected(null);
                      navigate("/marketplace/orders");
                    } else {
                      toast({ title: "Could not place order", description: error.message, variant: "destructive" });
                    }
                  } finally {
                    setCheckingOut(false);
                  }
                }}>{checkingOut ? "Securing NC..." : "Confirm and secure NC"}</Button>
                <p className="text-xs text-muted-foreground">Never share your PIN with the seller. If you have not set a transaction PIN, set it in Settings first.</p>
              </>}
            </div>
          </>}
        </DialogContent>
      </Dialog>
    </main>
  );
}
