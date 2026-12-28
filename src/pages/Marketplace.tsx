import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Search, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";


const demoExamples = [
  { category: "Electronics", title: "Demo smartphone", description: "Illustrative phone listing with charger and protective case.", price: "Example price: 85 NC" },
  { category: "Electronics", title: "Demo laptop", description: "Illustrative laptop listing for study and everyday work.", price: "Example price: 320 NC" },
  { category: "Fashion", title: "Demo sneakers", description: "Illustrative casual shoes with example size and colour options.", price: "Example price: 28 NC" },
  { category: "Fashion", title: "Demo clothing set", description: "Illustrative everyday clothing and accessories listing.", price: "Example price: 22 NC" },
  { category: "Home", title: "Demo study desk", description: "Illustrative compact desk and home workspace furniture listing.", price: "Example price: 95 NC" },
  { category: "Digital products", title: "Demo CV template pack", description: "Illustrative downloadable templates for job applications and portfolios.", price: "Example price: 8 NC" },
  { category: "Services", title: "Demo logo design service", description: "Illustrative freelancer offer showing how a designer can present a service.", price: "Example price: 40 NC" },
  { category: "Courses", title: "Demo beginner web development course", description: "Illustrative learning opportunity covering HTML, CSS and JavaScript basics.", price: "Example price: 60 NC" },
];

export default function Marketplace() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any>(null);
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
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/marketplace/orders">My orders</Link></Button><Button asChild><Link to="/marketplace/manage">Sell on marketplace</Link></Button></div>
        </div>
        <div className="relative mb-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search items or location..." className="pl-9" />
        </div>
        <section aria-labelledby="demo-marketplace-heading" className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="demo-marketplace-heading" className="text-xl font-bold">Explore example listings</h2>
              <p className="text-sm text-muted-foreground">Examples across electronics, fashion, home, digital products, services and courses.</p>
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
                {item.images?.[0] && <img src={item.images[0]} alt={item.title} loading="lazy" className="h-44 w-full object-cover" />}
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
                <CardFooter className="p-4 pt-1"><Button className="w-full" variant="outline" onClick={() => setSelected(item)}>View item</Button></CardFooter>
              </Card>
            ))}
          </div>}
      </div>
      <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          {selected && <>
            <DialogHeader><DialogTitle>{selected.title}</DialogTitle></DialogHeader>
            {selected.images?.[0] && <img src={selected.images[0]} alt={selected.title} className="max-h-64 w-full rounded-md object-cover" />}
            <p className="text-xl font-bold text-primary">{Number(selected.price).toLocaleString()} {selected.currency || "NC"}</p>
            <p className="whitespace-pre-wrap text-sm">{selected.description}</p>
            <p className="text-sm text-muted-foreground"><MapPin className="mr-1 inline h-4 w-4" />{selected.location_text}</p>
            <p className="text-xs text-muted-foreground">Checkout is not enabled yet. No payment is taken from this page.</p>
          </>}
        </DialogContent>
      </Dialog>
    </main>
  );
}
