import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Search, ShoppingBag, Star, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatPriceForDisplay } from "@/components/CurrencyDisplay";
import { useUserCountry } from "@/hooks/useUserCountry";

export default function PublicDigitalProducts() {
  const [search, setSearch] = useState("");
  const { isNigerian } = useUserCountry();
  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ["public-digital-products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("digital_products")
        .select("id, title, description, category, price, preview_url, average_rating, review_count, is_verified")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
  });

  const filtered = useMemo(() => products.filter((product: any) =>
    `${product.title} ${product.description} ${product.category}`.toLowerCase().includes(search.toLowerCase())
  ), [products, search]);

  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge variant="secondary" className="mb-2">NaijaLancers Store</Badge>
            <h1 className="text-3xl font-bold">Digital Products</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">Discover ebooks, templates, documents, media and other digital resources. Browse freely; sign in only when you are ready to purchase or download.</p>
          </div>
          <Button asChild variant="outline"><Link to="/digital-products/manage">Sign in to sell</Link></Button>
        </div>
        <div className="relative mb-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search digital products..." className="pl-9" />
        </div>
        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading products...</p> :
          error ? <Card><CardContent className="py-10 text-center text-muted-foreground">The public product catalogue is temporarily unavailable. Please try again later.</CardContent></Card> :
          filtered.length === 0 ? <Card><CardContent className="py-12 text-center"><ShoppingBag className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">No digital products found</p><p className="mt-1 text-sm text-muted-foreground">Try another search or check back soon.</p></CardContent></Card> :
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((product: any) => (
              <Card key={product.id} className="overflow-hidden">
                {product.preview_url && <img src={product.preview_url} alt={product.title} loading="lazy" className="h-40 w-full object-cover" />}
                <CardHeader className="space-y-2 p-4 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="capitalize">{product.category}</Badge>
                    {product.is_verified && <Badge variant="secondary">Verified</Badge>}
                  </div>
                  <h2 className="line-clamp-2 font-semibold">{product.title}</h2>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{product.description}</p>
                </CardHeader>
                <CardContent className="flex items-center justify-between px-4 py-2">
                  <span className="font-bold text-primary">{formatPriceForDisplay(product.price, isNigerian)}</span>
                  {Number(product.average_rating) > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />{Number(product.average_rating).toFixed(1)} ({product.review_count || 0})</span>}
                </CardContent>
                <CardFooter className="p-4 pt-1">
                  <Button asChild className="w-full"><Link to={`/products/${product.id}`}>View product</Link></Button>
                </CardFooter>
              </Card>
            ))}
          </div>}
      </div>
    </main>
  );
}
