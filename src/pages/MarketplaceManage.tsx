import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, PackagePlus, Pencil, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

type ListingForm = {
  title: string;
  description: string;
  category: string;
  condition: "new" | "used" | "refurbished";
  price: string;
  quantity: string;
  location_text: string;
  images: string;
  accepts_pickup: boolean;
  offers_delivery: boolean;
};

const emptyForm: ListingForm = {
  title: "", description: "", category: "", condition: "new", price: "",
  quantity: "1", location_text: "", images: "", accepts_pickup: true, offers_delivery: false,
};

export default function MarketplaceManage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ListingForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);

  const { data: listings = [], isLoading, error } = useQuery({
    queryKey: ["my-goods-listings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("goods_listings")
        .select("id,title,description,category,condition,price,currency,quantity,location_text,images,accepts_pickup,offers_delivery,status,moderation_status,moderation_note,created_at")
        .eq("seller_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please sign in to manage listings.");
      const price = Number(form.price);
      const quantity = Number(form.quantity);
      if (!Number.isSafeInteger(price) || price <= 0) throw new Error("Enter a whole-number price in NC.");
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100000) throw new Error("Enter a valid stock quantity.");
      if (!form.accepts_pickup && !form.offers_delivery) throw new Error("Choose pickup or delivery.");
      const images = form.images.split(",").map(value => value.trim()).filter(Boolean).slice(0, 10);
      const values = {
        p_title: form.title.trim(),
        p_description: form.description.trim(),
        p_category: form.category.trim(),
        p_condition: form.condition,
        p_price: price,
        p_quantity: quantity,
        p_location_text: form.location_text.trim(),
        p_images: images,
        p_accepts_pickup: form.accepts_pickup,
        p_offers_delivery: form.offers_delivery,
      };
      if (editingId) {
        const { data, error } = await (supabase as any).rpc("update_goods_listing", {
          p_listing_id: editingId,
          ...values,
        });
        if (error) throw error;
        return data;
      }
      const { data, error } = await (supabase as any).from("goods_listings").insert({
        seller_id: user.id,
        title: values.p_title,
        description: values.p_description,
        category: values.p_category,
        condition: values.p_condition,
        price: values.p_price,
        currency: "NC",
        quantity: values.p_quantity,
        location_text: values.p_location_text,
        images,
        accepts_pickup: values.p_accepts_pickup,
        offers_delivery: values.p_offers_delivery,
        status: "draft",
        moderation_status: "pending",
      }).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast({ title: editingId ? "Listing updated" : "Listing submitted", description: "Your listing is saved as a draft and requires approval before it appears publicly." });
      queryClient.invalidateQueries({ queryKey: ["my-goods-listings", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["public-goods-listings"] });
      setForm(emptyForm);
      setEditingId(null);
      setFormOpen(false);
    },
    onError: (error: any) => toast({ title: "Could not save listing", description: error.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("goods_listings").delete().eq("id", id).eq("seller_id", user!.id).eq("status", "draft");
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Draft deleted" });
      queryClient.invalidateQueries({ queryKey: ["my-goods-listings", user?.id] });
    },
    onError: (error: any) => toast({ title: "Could not delete draft", description: error.message, variant: "destructive" }),
  });

  const uploadProductImages = async (files: FileList | null) => {
    if (!user || !files?.length) return;
    const existing = form.images.split(",").map(value => value.trim()).filter(Boolean);
    const selected = Array.from(files);
    if (existing.length + selected.length > 10) {
      toast({ title: "Maximum 10 product images", description: "Remove an image or select fewer files.", variant: "destructive" });
      return;
    }
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    const invalid = selected.find(file => !allowed.has(file.type) || file.size > 5 * 1024 * 1024);
    if (invalid) {
      toast({ title: "Unsupported image", description: "Use JPEG, PNG, WebP or AVIF images, each no larger than 5 MB.", variant: "destructive" });
      return;
    }
    setUploadingImages(true);
    const uploaded: string[] = [];
    try {
      for (const file of selected) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-100) || "product-image";
        const path = user.id + "/" + crypto.randomUUID() + "-" + safeName;
        const { error } = await supabase.storage.from("goods-images").upload(path, file, {
          cacheControl: "31536000",
          contentType: file.type,
          upsert: false,
        });
        if (error) throw error;
        const { data } = supabase.storage.from("goods-images").getPublicUrl(path);
        uploaded.push(data.publicUrl);
      }
      setForm(value => ({ ...value, images: [...value.images.split(",").map(url => url.trim()).filter(Boolean), ...uploaded].join(", ") }));
      toast({ title: "Product images uploaded", description: uploaded.length + " image(s) added to this listing." });
    } catch (error: any) {
      toast({ title: "Image upload stopped", description: error.message + (uploaded.length ? " " + uploaded.length + " image(s) were uploaded and added." : ""), variant: "destructive" });
      if (uploaded.length) {
        setForm(value => ({ ...value, images: [...value.images.split(",").map(url => url.trim()).filter(Boolean), ...uploaded].join(", ") }));
      }
    } finally {
      setUploadingImages(false);
    }
  };

  const openEdit = (listing: any) => {
    setEditingId(listing.id);
    setForm({
      title: listing.title || "", description: listing.description || "", category: listing.category || "",
      condition: listing.condition || "new", price: String(listing.price ?? ""), quantity: String(listing.quantity ?? 1),
      location_text: listing.location_text || "", images: (listing.images || []).join(", "),
      accepts_pickup: !!listing.accepts_pickup, offers_delivery: !!listing.offers_delivery,
    });
    setFormOpen(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveMutation.mutate();
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <Link to="/marketplace" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to marketplace</Link>
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><Badge variant="secondary" className="mb-2">Seller workspace</Badge><h1 className="text-3xl font-bold">Manage your listings</h1><p className="mt-2 text-muted-foreground">Add products, update stock and track moderation status. New or edited listings return to draft review.</p></div>
          <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/marketplace/orders">Orders</Link></Button><Button onClick={() => { setEditingId(null); setForm(emptyForm); setFormOpen(value => !value); }}><PackagePlus className="mr-2 h-4 w-4" /> Add a product</Button></div>
        </div>
        {formOpen && <Card className="mb-7"><CardHeader><CardTitle>{editingId ? "Edit product" : "New product listing"}</CardTitle><p className="text-sm text-muted-foreground">All marketplace prices are whole-unit NC. This is not a naira or USDT amount.</p></CardHeader>
          <CardContent><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><label className="text-sm font-medium">Product title</label><Input required minLength={3} maxLength={140} value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Category</label><Input required minLength={2} maxLength={80} placeholder="e.g. Electronics" value={form.category} onChange={e => setForm(v => ({ ...v, category: e.target.value }))} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Condition</label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.condition} onChange={e => setForm(v => ({ ...v, condition: e.target.value as ListingForm["condition"] }))}><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select></div>
            <div className="space-y-2"><label className="text-sm font-medium">Price (NC)</label><Input required type="number" min="1" step="1" value={form.price} onChange={e => setForm(v => ({ ...v, price: e.target.value }))} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Quantity available</label><Input required type="number" min="0" max="100000" step="1" value={form.quantity} onChange={e => setForm(v => ({ ...v, quantity: e.target.value }))} /></div>
            <div className="space-y-2"><label className="text-sm font-medium">Location</label><Input required minLength={2} maxLength={160} placeholder="Town, state" value={form.location_text} onChange={e => setForm(v => ({ ...v, location_text: e.target.value }))} /></div>
            <div className="space-y-2 sm:col-span-2"><label className="text-sm font-medium">Description</label><Textarea required minLength={10} maxLength={10000} rows={4} value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} /></div>
            <div className="space-y-2 sm:col-span-2">
              <label className="text-sm font-medium">Product photos (up to 10)</label>
              <Input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple disabled={uploadingImages || saveMutation.isPending || form.images.split(",").filter(Boolean).length >= 10} onChange={e => { void uploadProductImages(e.target.files); e.currentTarget.value = ""; }} />
              <p className="text-xs text-muted-foreground">JPEG, PNG, WebP or AVIF · maximum 5 MB per image. Images are publicly viewable on approved listings; only you can upload or remove files in your seller folder.</p>
              {uploadingImages && <p className="text-sm text-muted-foreground">Uploading product photos...</p>}
              <div className="flex flex-wrap gap-3">
                {form.images.split(",").map(url => url.trim()).filter(Boolean).map(url => <div key={url} className="relative">
                  <img src={url} alt="Product preview" className="h-20 w-20 rounded-md border object-cover" />
                  <button type="button" aria-label="Remove image from listing" className="absolute -right-2 -top-2 rounded-full bg-background px-2 py-1 text-xs shadow" onClick={() => setForm(v => ({ ...v, images: v.images.split(",").map(item => item.trim()).filter(item => item && item !== url).join(", ") }))}>×</button>
                </div>)}
              </div>
            </div>
            <div className="flex items-center gap-2"><Checkbox checked={form.accepts_pickup} onCheckedChange={value => setForm(v => ({ ...v, accepts_pickup: value === true }))} /><label className="text-sm">Pickup available</label></div>
            <div className="flex items-center gap-2"><Checkbox checked={form.offers_delivery} onCheckedChange={value => setForm(v => ({ ...v, offers_delivery: value === true }))} /><label className="text-sm">Delivery available</label></div>
            <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={saveMutation.isPending || uploadingImages}>{uploadingImages ? "Uploading images..." : saveMutation.isPending ? "Saving..." : editingId ? "Save changes" : "Submit listing"}</Button><Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button></div>
          </form></CardContent></Card>}
        {isLoading ? <p className="py-10 text-center text-muted-foreground">Loading your listings...</p> : error ? <Card><CardContent className="py-10 text-center"><p className="font-medium">Seller listings are not available yet</p><p className="mt-1 text-sm text-muted-foreground">The marketplace database migrations must be deployed before sellers can manage products.</p></CardContent></Card> :
          listings.length === 0 ? <Card><CardContent className="py-10 text-center text-muted-foreground">You have not added any products yet.</CardContent></Card> :
          <div className="grid gap-4 md:grid-cols-2">{listings.map((item: any) => <Card key={item.id}><CardContent className="flex gap-4 p-4">
            {item.images?.[0] && <img src={item.images[0]} alt={item.title} className="h-24 w-24 rounded-md object-cover" />}
            <div className="min-w-0 flex-1"><h2 className="font-semibold">{item.title}</h2><p className="text-sm font-bold text-primary">{Number(item.price).toLocaleString()} NC</p><p className="text-xs text-muted-foreground">{item.quantity} in stock · {item.location_text}</p><div className="mt-2 flex flex-wrap gap-2"><Badge variant="outline">{item.status}</Badge><Badge variant="secondary">{item.moderation_status}</Badge></div>{item.moderation_note && <p className="mt-2 text-xs text-muted-foreground">{item.moderation_note}</p>}
              <div className="mt-3 flex gap-2"><Button size="sm" variant="outline" onClick={() => openEdit(item)}><Pencil className="mr-1 h-3 w-3" /> Edit</Button>{item.status === "draft" && <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(item.id)} disabled={deleteMutation.isPending}><Trash2 className="mr-1 h-3 w-3" /> Delete draft</Button>}</div>
            </div></CardContent></Card>)}</div>}
      </div>
    </main>
  );
}
