import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Search, ShoppingBag, Star, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatNCDisplay } from "@/components/CurrencyDisplay";
import { useAuthContext as useAuth } from "@/contexts/AuthContext";

const demoProducts = [
  { id: "demo-cv-template", category: "template", title: "Example CV template pack", description: "A sample set of editable CV layouts for job applications and professional profiles.", price: "Example price: 500 NC" },
  { id: "demo-ebook", category: "ebook", title: "Example small-business ebook", description: "A sample digital guide showing how an ebook listing is presented to buyers.", price: "Example price: 800 NC" },
  { id: "demo-design-kit", category: "document", title: "Example social media design kit", description: "A sample collection of planning sheets and content templates for creators.", price: "Example price: 650 NC" },
  { id: "demo-learning-notes", category: "pdf", title: "Example web development study notes", description: "A sample PDF resource covering introductory HTML, CSS and JavaScript topics.", price: "Example price: 400 NC" },
];

export default function PublicDigitalProducts() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ["public-digital-products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("digital_products")
        .select("id, title, description, category, price, average_rating, review_count, is_verified")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data || [];
    },
    staleTime: 60_000,
  });

  const showExamples = products.length === 0;
  const filteredProducts = useMemo(() => products.filter((product: any) =>
    `${product.title} ${product.description} ${product.category}`.toLowerCase().includes(search.toLowerCase())
  ), [products, search]);
  const filteredExamples = useMemo(() => demoProducts.filter(product =>
    `${product.title} ${product.description} ${product.category}`.toLowerCase().includes(search.toLowerCase())
  ), [search]);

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
            <p className="mt-2 max-w-2xl text-muted-foreground">Browse ebooks, templates, documents and other digital resources. Everyone can explore; sign in to create products, purchase or manage your downloads.</p>
          </div>
          <Button asChild variant="outline"><Link to="/digital-products/manage">{user ? "Manage my products" : "Sign in to sell"}</Link></Button>
        </div>
        <div className="relative mb-6 max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search digital products..." className="pl-9" />
        </div>

        {isLoading ? <p className="py-12 text-center text-muted-foreground">Loading products...</p> : null}
        {error && <p className="mb-4 text-sm text-muted-foreground">Live listings could not be loaded. You can still explore these clearly marked examples.</p>}

        {!isLoading && (showExamples ? (
          <section aria-labelledby="digital-demo-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="digital-demo-heading" className="text-xl font-semibold">Example products</h2>
                <p className="text-sm text-muted-foreground">A small preview of how seller listings will appear.</p>
              </div>
              <Badge variant="destructive">DEMO / EXAMPLE — NOT FOR SALE</Badge>
            </div>
            {filteredExamples.length === 0 ? (
              <Card><CardContent className="py-10 text-center text-muted-foreground">No examples match your search.</CardContent></Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredExamples.map(product => (
                  <Card key={product.id} className="border-dashed">
                    <CardHeader className="space-y-2 p-4 pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="capitalize">{product.category}</Badge>
                        <Badge variant="destructive">DEMO</Badge>
                      </div>
                      <h3 className="font-semibold">{product.title}</h3>
                      <p className="text-sm text-muted-foreground">{product.description}</p>
                    </CardHeader>
                    <CardContent className="px-4 py-2">
                      <p className="font-semibold text-primary">{product.price}</p>
                      <p className="mt-2 text-xs font-medium text-destructive">DEMO / EXAMPLE — NOT FOR SALE</p>
                    </CardContent>
                    <CardFooter className="p-4 pt-1">
                      <Button className="w-full" variant="outline" disabled>Example only</Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </section>
        ) : (
          filteredProducts.length === 0 ? (
            <Card><CardContent className="py-12 text-center"><ShoppingBag className="mx-auto mb-3 h-10 w-10 text-muted-foreground" /><p className="font-medium">No products match your search</p><p className="mt-1 text-sm text-muted-foreground">Try another search term.</p></CardContent></Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product: any) => (
                <Card key={product.id}>
                  <CardHeader className="space-y-2 p-4 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="capitalize">{product.category}</Badge>
                      {product.is_verified && <Badge variant="secondary">Verified</Badge>}
                    </div>
                    <h2 className="font-semibold">{product.title}</h2>
                    <p className="text-sm text-muted-foreground">{product.description}</p>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between px-4 py-2">
                    <span className="font-bold text-primary">{formatNCDisplay(Number(product.price || 0))}</span>
                    {Number(product.average_rating) > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />{Number(product.average_rating).toFixed(1)} ({product.review_count || 0})</span>}
                  </CardContent>
                  <CardFooter className="p-4 pt-1">
                    <Button asChild className="w-full"><Link to={`/products/${product.id}`}>View product</Link></Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )
        ))}
      </div>
    </main>
  );
}
