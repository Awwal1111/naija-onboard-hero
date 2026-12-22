import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Megaphone, BriefcaseBusiness, UserRound, FileText, Store, ExternalLink, Loader2, Clock3, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Gig = { id:string; title:string; boost_amount:number|null; boosted_at:string|null; status:string };
type Draft = { id:string; campaign_name:string; platform:string; status:string; created_at:string; landing_url:string|null };

const MyPromotions = () => {
  const { user } = useAuth();
  const [gigs,setGigs] = useState<Gig[]>([]);
  const [drafts,setDrafts] = useState<Draft[]>([]);
  const [expert,setExpert] = useState<{is_boosted:boolean;boost_expires_at:string|null;is_expert:boolean;verification_status:string}|null>(null);
  const [loading,setLoading] = useState(true);
  const [errors,setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      setLoading(true);
      const [g,d,p] = await Promise.all([
        supabase.from("jobs_services").select("id,title,boost_amount,boosted_at,status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
        supabase.from("ads_campaign_drafts").select("id,campaign_name,platform,status,created_at,landing_url").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
        supabase.from("profiles").select("is_boosted,boost_expires_at,is_expert,verification_status").eq("user_id",user.id).maybeSingle()
      ]);
      if (!alive) return;
      const errs:string[]=[];
      if (g.error) errs.push("Gig promotions: "+g.error.message); else setGigs((g.data||[]) as Gig[]);
      if (d.error) errs.push("Campaign drafts: "+d.error.message); else setDrafts((d.data||[]) as Draft[]);
      if (p.error) errs.push("Expert profile: "+p.error.message); else setExpert(p.data as any);
      setErrors(errs); setLoading(false);
    };
    void load();
    return () => { alive=false; };
  },[user]);

  const activeGigCount = gigs.filter(g=>Number(g.boost_amount||0)>0).length;
  const expertActive = !!expert?.is_boosted && !!expert.boost_expires_at && new Date(expert.boost_expires_at)>new Date();

  return <main className="min-h-screen bg-background pb-24">
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur"><div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
      <Button variant="ghost" size="icon" asChild><Link to="/dashboard"><ArrowLeft className="h-4 w-4"/></Link></Button>
      <div><h1 className="text-lg font-bold">My Promotions</h1><p className="text-xs text-muted-foreground">Track marketplace boosts and external campaign drafts</p></div>
    </div></header>
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Gig listings boosted</p><p className="mt-1 text-2xl font-bold">{loading?"—":activeGigCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Expert profile</p><p className="mt-1 text-2xl font-bold">{loading?"—":expertActive?"Boosted":"Not boosted"}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">External campaign drafts</p><p className="mt-1 text-2xl font-bold">{loading?"—":drafts.length}</p></CardContent></Card>
      </div>
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin"/></div> : <>
        {errors.length>0 && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-muted-foreground"><div className="mb-1 flex items-center gap-2 font-medium text-foreground"><AlertCircle className="h-4 w-4"/>Some promotion data could not be loaded</div>{errors.map(e=><p key={e}>{e}</p>)}</div>}
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Marketplace promotions</h2><Button variant="outline" size="sm" asChild><Link to="/my-gigs">My Gigs</Link></Button></div>
          {gigs.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">No gig listings found yet.</CardContent></Card> : gigs.map(g=><Card key={g.id}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">{g.title}</p><p className="text-xs text-muted-foreground">Gig · {g.status}</p></div><Badge variant={Number(g.boost_amount||0)>0?"default":"secondary"}>{Number(g.boost_amount||0)>0?"Boost amount recorded":"Not boosted"}</Badge><Button variant="outline" size="sm" asChild><Link to={`/promote?gigId=${g.id}`}>Promote</Link></Button></CardContent></Card>)}
          {expert?.is_expert && <Card><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">Expert profile</p><p className="text-xs text-muted-foreground">Profile visibility boost</p></div><Badge variant={expertActive?"default":"secondary"}>{expertActive?"Active until "+new Date(expert!.boost_expires_at!).toLocaleDateString():"Not currently boosted"}</Badge><Button size="sm" variant="outline" asChild><Link to="/experts">Manage expert profile</Link></Button></CardContent></Card>}
        </section>
        <section className="space-y-3"><h2 className="font-semibold">External advertising drafts</h2>
          {drafts.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">No external campaign drafts yet. Saving a draft does not publish an advert or spend money.</CardContent></Card> : drafts.map(d=><Card key={d.id}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">{d.campaign_name}</p><p className="text-xs text-muted-foreground">{d.platform.toUpperCase()} · Saved {new Date(d.created_at).toLocaleDateString()}</p></div><Badge variant="secondary">{d.status}</Badge>{d.landing_url&&<a className="text-sm text-primary underline" href={d.landing_url} target="_blank" rel="noreferrer">Open preview <ExternalLink className="inline h-3 w-3"/></a>}</CardContent></Card>)}
        </section>
      </>}
      <section className="space-y-3"><h2 className="font-semibold">More promotion types</h2><div className="grid gap-3 sm:grid-cols-3">
        {[{name:"Jobs",desc:"Reach more relevant applicants",icon:BriefcaseBusiness},{name:"Posts",desc:"Give marketplace updates more reach",icon:FileText},{name:"Business",desc:"Promote a business profile or listing",icon:Store}].map(item=><Card key={item.name} className="opacity-80"><CardContent className="p-4"><item.icon className="mb-2 h-5 w-5 text-muted-foreground"/><p className="font-medium">{item.name}</p><p className="mt-1 text-xs text-muted-foreground">{item.desc}</p><Badge className="mt-3" variant="outline">Coming in next phase</Badge></CardContent></Card>)}
      </div></section>
      <p className="text-center text-xs text-muted-foreground">Promotion status and reach are shown only where the platform currently records the relevant data. No estimated impressions or clicks are invented.</p>
    </div>
  </main>;
};
export default MyPromotions;
