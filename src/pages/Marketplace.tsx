import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Search, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext as useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Marketplace() {
 const { user } = useAuth();
 const { toast } = useToast();
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<any>(null);
 const [quantity,setQuantity]=useState("1");
 const [fulfilment,setFulfilment]=useState<"pickup"|"delivery">("pickup");
 const [address,setAddress]=useState("");
 const [note,setNote]=useState("");
 const [busy,setBusy]=useState(false);
 const {data:listings=[],isLoading,error,refetch}=useQuery({
  queryKey:["public-goods-listings"],
  queryFn:async()=>{const {data,error}=await (supabase as any).from("goods_listings").select("id,title,description,category,condition,price,currency,quantity,location_text,images,accepts_pickup,offers_delivery").eq("status","active").eq("moderation_status","approved").gt("quantity",0).order("created_at",{ascending:false}).limit(100);if(error)throw error;return data||[];},
  staleTime:30000,retry:false
 });
 const filtered=useMemo(()=>listings.filter((x:any)=>`${x.title} ${x.description} ${x.category} ${x.location_text}`.toLowerCase().includes(search.toLowerCase())),[listings,search]);
 const requestOrder=async()=>{
  if(!user){toast({title:"Sign in to request this item"});return;}
  if(!Number.isInteger(Number(quantity))||Number(quantity)<1||Number(quantity)>selected.quantity){toast({title:"Check quantity",variant:"destructive"});return;}
  if(fulfilment==="delivery"&&address.trim().length<8){toast({title:"Enter a complete delivery address",variant:"destructive"});return;}
  setBusy(true);
  try{
   const {data,error}=await (supabase as any).rpc("create_goods_order",{p_listing_id:selected.id,p_quantity:Number(quantity),p_fulfilment_method:fulfilment,p_buyer_note:note.trim()||null,p_delivery_address:fulfilment==="delivery"?address.trim():null});
   if(error)throw error;
   toast({title:"Request sent to seller",description:"No payment was taken or requested. The seller will respond in your marketplace orders."});
   setSelected(null);setNote("");setAddress("");await refetch();
  }catch(e:any){toast({title:"Could not send request",description:e.message,variant:"destructive"});}
  finally{setBusy(false);}
 };
 return <main className="min-h-screen bg-background"><div className="container mx-auto max-w-6xl px-4 py-8">
  <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4"/>Home</Link>
  <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Badge variant="secondary" className="mb-2">NaijaLancers Marketplace</Badge><h1 className="text-3xl font-bold">Buy and sell physical goods</h1><p className="mt-2 max-w-2xl text-muted-foreground">Discover products from local sellers. Send an order request and agree directly with the seller on payment and fulfilment outside this marketplace. NaijaLancers does not collect or hold money for these orders.</p></div><div className="flex gap-2">{user&&<Button asChild variant="outline"><Link to="/marketplace/orders">My requests</Link></Button>}<Button asChild><Link to="/marketplace/manage">{user?"Manage listings":"Sign in to sell"}</Link></Button></div></div>
  <div className="relative mb-6 max-w-xl"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products, category or location..." className="pl-9"/></div>
  {isLoading?<p className="py-12 text-center text-muted-foreground">Loading marketplace...</p>:error?<Card><CardContent className="py-10 text-center text-muted-foreground">Marketplace catalogue is temporarily unavailable.</CardContent></Card>:filtered.length===0?<Card><CardContent className="py-12 text-center"><Store className="mx-auto mb-3 h-10 w-10 text-muted-foreground"/><p className="font-medium">No approved listings found</p><p className="mt-1 text-sm text-muted-foreground">Try another search or check back later.</p></CardContent></Card>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((item:any)=><Card key={item.id} className="overflow-hidden">{item.images?.[0]&&<img src={item.images[0]} alt={item.title} loading="lazy" className="h-48 w-full bg-muted object-cover"/>}<CardHeader className="space-y-2 p-4 pb-2"><div className="flex justify-between gap-2"><Badge variant="outline" className="capitalize">{item.condition}</Badge><Badge variant="secondary">{item.category}</Badge></div><h2 className="font-semibold">{item.title}</h2><p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p></CardHeader><CardContent className="space-y-2 px-4 py-2">{item.price!==null&&<p className="text-lg font-bold">{Number(item.price).toLocaleString()} NGN <span className="text-xs font-normal text-muted-foreground">listed price</span></p>}<p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3"/>{item.location_text}</p><p className="text-xs text-muted-foreground">{item.quantity} available · {[item.accepts_pickup&&"Pickup",item.offers_delivery&&"Delivery"].filter(Boolean).join(" · ")}</p></CardContent><CardFooter className="p-4 pt-1"><Button className="w-full" variant="outline" onClick={()=>{setSelected(item);setQuantity("1");setFulfilment(item.accepts_pickup?"pickup":"delivery");setAddress("");setNote("");}}>View and request</Button></CardFooter></Card>)}</div>}
 </div>
 <Dialog open={!!selected} onOpenChange={open=>!open&&setSelected(null)}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">{selected&&<><DialogHeader><DialogTitle>{selected.title}</DialogTitle></DialogHeader>{selected.images?.length>0&&<div className="flex gap-2 overflow-x-auto">{selected.images.map((url:string)=><img key={url} src={url} alt={selected.title} className="h-36 min-w-36 rounded-md object-cover"/>)}</div>}{selected.price!==null&&<p className="text-xl font-bold">{Number(selected.price).toLocaleString()} NGN <span className="text-xs font-normal text-muted-foreground">seller's listed price</span></p>}<p className="whitespace-pre-wrap text-sm">{selected.description}</p><p className="text-sm text-muted-foreground"><MapPin className="mr-1 inline h-4 w-4"/>{selected.location_text}</p><div className="mt-3 space-y-3 border-t pt-4"><p className="font-semibold">Send an order request</p><p className="text-xs text-muted-foreground">This only sends a request. No payment is collected, reserved or processed by NaijaLancers. Agree on any payment directly with the seller and use your own judgement.</p>{!user?<Button asChild className="w-full"><Link to="/login">Sign in to request</Link></Button>:<><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Quantity<Input type="number" min="1" max={selected.quantity} step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><label className="space-y-1 text-sm">Fulfilment<select className="h-10 w-full rounded-md border bg-background px-3" value={fulfilment} onChange={e=>setFulfilment(e.target.value as any)}><option value="pickup" disabled={!selected.accepts_pickup}>Pickup</option><option value="delivery" disabled={!selected.offers_delivery}>Delivery</option></select></label></div>{fulfilment==="delivery"&&<label className="block space-y-1 text-sm">Delivery address<Textarea rows={2} minLength={8} maxLength={500} value={address} onChange={e=>setAddress(e.target.value)} placeholder="Town, street and delivery details"/></label>}<label className="block space-y-1 text-sm">Message to seller (optional)<Textarea rows={2} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ask a question or add details"/></label><Button className="w-full" disabled={busy} onClick={requestOrder}>{busy?"Sending request...":"Send order request"}</Button></>}</div></>}</DialogContent></Dialog>
 </main>;
}