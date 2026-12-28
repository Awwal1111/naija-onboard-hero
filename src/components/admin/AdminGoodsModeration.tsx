import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, PackageCheck, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";

export function AdminGoodsModeration() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data: listings = [], isLoading, error } = useQuery({
    queryKey: ["admin-goods-moderation-queue"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_goods_moderation_queue");
      if (error) throw error;
      return data || [];
    },
    retry: false,
    staleTime: 15_000,
  });

  const moderate = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: "approve" | "reject" }) => {
      const { data, error } = await (supabase as any).rpc("moderate_goods_listing", {
        p_listing_id: id,
        p_decision: decision,
        p_note: notes[id]?.trim() || null,
      });
      if (error) throw error;
      if (data?.success === false) throw new Error(data.error || "Moderation was not completed.");
      return decision;
    },
    onSuccess: (decision) => {
      toast({ title: decision === "approve" ? "Listing approved" : "Listing rejected" });
      queryClient.invalidateQueries({ queryKey: ["admin-goods-moderation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["public-goods-listings"] });
    },
    onError: (error: any) => toast({ title: "Moderation failed", description: error.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><PackageCheck className="h-5 w-5" /> Physical goods moderation</CardTitle><p className="text-sm text-muted-foreground">Only approved listings appear in the public marketplace. Approval and rejection are checked again by the database.</p></CardHeader>
        <CardContent>
          {isLoading ? <p className="py-8 text-center text-muted-foreground">Loading moderation queue...</p>
          : error ? <div className="rounded-lg border border-destructive/30 p-4 text-sm"><p className="font-medium text-destructive">Unable to load the moderation queue</p><p className="mt-1 text-muted-foreground">{error.message}. Admin permissions and the goods migrations must be active.</p></div>
          : listings.length === 0 ? <div className="py-10 text-center"><CheckCircle2 className="mx-auto mb-3 h-9 w-9 text-muted-foreground" /><p className="font-medium">No listings awaiting review</p><p className="mt-1 text-sm text-muted-foreground">New seller submissions will appear here.</p></div>
          : <div className="space-y-4">{listings.map((item: any) => <Card key={item.id} className="border-border/70">
              <CardContent className="grid gap-4 p-4 md:grid-cols-[1fr_auto]">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{item.title}</h3><Badge variant="secondary"><Clock className="mr-1 h-3 w-3" /> Pending review</Badge></div>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>Category: {item.category}</span><span>Condition: {item.condition}</span><span>Stock: {item.quantity}</span><span>Location: {item.location_text}</span><span>Seller: {String(item.seller_id).slice(0, 8)}…</span></div>
                  <p className="font-semibold text-primary">{Number(item.price).toLocaleString()} NC</p>
                  {item.images?.length > 0 && <div className="flex flex-wrap gap-2">{item.images.slice(0, 4).map((url: string, index: number) => <img key={index} src={url} alt={item.title} className="h-16 w-16 rounded-md object-cover" loading="lazy" />)}</div>}
                  <Textarea rows={2} maxLength={2000} placeholder="Optional moderation note for the seller" value={notes[item.id] || ""} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} />
                </div>
                <div className="flex gap-2 md:flex-col md:items-stretch">
                  <Button size="sm" onClick={() => moderate.mutate({ id: item.id, decision: "approve" })} disabled={moderate.isPending}><CheckCircle2 className="mr-1 h-4 w-4" /> Approve</Button>
                  <Button size="sm" variant="destructive" onClick={() => moderate.mutate({ id: item.id, decision: "reject" })} disabled={moderate.isPending}><XCircle className="mr-1 h-4 w-4" /> Reject</Button>
                </div>
              </CardContent>
            </Card>)}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
