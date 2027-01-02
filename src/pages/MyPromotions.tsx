import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Loader2, AlertCircle, Image as ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PostBoostDialog from "@/components/PostBoostDialog";

type Gig = { id:string; title:string; boost_amount:number|null; boosted_at:string|null; status:string };
type Post = { id:string; title:string|null; content:string; media_urls:string[]|null; boost_amount:number|null; boosted_at:string|null; status:string };
type JobPost = { id:string; title:string; status:string; moderation_status:string; boost_amount:number|null; boosted_at:string|null; boost_expires_at:string|null };
type Draft = { id:string; campaign_name:string; platform:string; status:string; created_at:string; landing_url:string|null; google_customer_id:string|null; google_campaign_id:string|null; currency_code:string|null; impressions:number; clicks:number; cost_micros:number; last_metrics_sync_at:string|null };

const MyPromotions = () => {
  const { user } = useAuth();
  const [gigs,setGigs] = useState<Gig[]>([]);
  const [posts,setPosts] = useState<Post[]>([]);
  const [jobs,setJobs] = useState<JobPost[]>([]);
  const [drafts,setDrafts] = useState<Draft[]>([]);
  const [expert,setExpert] = useState<{is_boosted:boolean;boost_expires_at:string|null;is_expert:boolean;verification_status:string}|null>(null);
  const [loading,setLoading] = useState(true);
  const [errors,setErrors] = useState<string[]>([]);
  const [selectedPost,setSelectedPost] = useState<Post|null>(null);\n  const [syncingAds,setSyncingAds] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const [g,po,d,p,j] = await Promise.all([
      supabase.from("jobs_services").select("id,title,boost_amount,boosted_at,status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
      supabase.from("posts").select("id,title,content,media_urls,boost_amount,boosted_at,status").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
      supabase.from("ads_campaign_drafts").select("id,campaign_name,platform,status,created_at,landing_url,google_customer_id,google_campaign_id,currency_code,impressions,clicks,cost_micros,last_metrics_sync_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50),
      supabase.from("profiles").select("is_boosted,boost_expires_at,is_expert,verification_status").eq("user_id",user.id).maybeSingle(),
      (supabase as any).from("job_posts").select("id,title,status,moderation_status,boost_amount,boosted_at,boost_expires_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50)
    ]);
    const errs:string[]=[];
    if (g.error) errs.push("Gig promotions: "+g.error.message); else setGigs((g.data||[]) as Gig[]);
    if (po.error) errs.push("Post promotions: "+po.error.message); else setPosts((po.data||[]) as Post[]);
    if (d.error) errs.push("Campaign drafts: "+d.error.message); else setDrafts((d.data||[]) as Draft[]);
    if (p.error) errs.push("Expert profile: "+p.error.message); else setExpert(p.data as any);
    if (j.error) errs.push("Job promotions: "+j.error.message); else setJobs((j.data||[]) as JobPost[]);
    setErrors(errs);
    setLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const run = async () => { await load(); };
    void run();
    return () => { alive=false; };
  },[user]);

  const syncGoogleMetrics = async () => {\n    const customerIds = [...new Set(drafts.map(d => d.google_customer_id).filter(Boolean))] as string[];\n    if (!customerIds.length) return;\n    setSyncingAds(true);\n    for (const customerId of customerIds) {\n      const { data, error } = await supabase.functions.invoke("google-ads", { body: { action: "syncMetrics", customerId } });\n      if (error || data?.error) { setErrors(current => [...current, "Google Ads metrics: " + (data?.error || error?.message || "Could not refresh")]); break; }\n    }\n    await load();\n    setSyncingAds(false);\n  };\n\n  const setGoogleCampaignStatus = async (draft: Draft, status: "active" | "paused") => {\n    if (!draft.google_campaign_id) return;\n    const confirmed = window.confirm(status === "active" ? "Enable this campaign in Google Ads? Google may begin charging your connected Ads account." : "Pause this campaign in Google Ads?");\n    if (!confirmed) return;\n    const { data, error } = await supabase.functions.invoke("google-ads", { body: { action: "setStatus", campaignId: draft.google_campaign_id, status } });\n    if (error || data?.error) { setErrors(current => [...current, "Google Ads campaign: " + (data?.error || error?.message || "Action failed")]); return; }\n    await load();\n  };\n\n  const activeGigCount = gigs.filter(g=>Number(g.boost_amount||0)>0).length;
  const activePostCount = posts.filter(p=>Number(p.boost_amount||0)>0).length;
  const activeJobCount = jobs.filter(j=>!!j.boost_expires_at && new Date(j.boost_expires_at)>new Date()).length;
  const expertActive = !!expert?.is_boosted && !!expert.boost_expires_at && new Date(expert.boost_expires_at)>new Date();

  return <main className="min-h-screen bg-background pb-24">
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur"><div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
      <Button variant="ghost" size="icon" asChild><Link to="/dashboard"><ArrowLeft className="h-4 w-4"/></Link></Button>
      <div><h1 className="text-lg font-bold">My Promotions</h1><p className="text-xs text-muted-foreground">Manage marketplace boosts and external campaign drafts</p></div>
    </div></header>
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div className="grid gap-3 sm:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Gig boosts</p><p className="mt-1 text-2xl font-bold">{loading?"—":activeGigCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Post boosts</p><p className="mt-1 text-2xl font-bold">{loading?"—":activePostCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Job boosts</p><p className="mt-1 text-2xl font-bold">{loading?"—":activeJobCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Expert profile</p><p className="mt-1 text-2xl font-bold">{loading?"—":expertActive?"Boosted":"Not boosted"}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Google campaigns</p><p className="mt-1 text-2xl font-bold">{loading?"—":drafts.filter(d=>!!d.google_campaign_id).length}</p></CardContent></Card>
      </div>
      {loading ? <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin"/></div> : <>
        {errors.length>0 && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-muted-foreground"><div className="mb-1 flex items-center gap-2 font-medium text-foreground"><AlertCircle className="h-4 w-4"/>Some promotion data could not be loaded</div>{errors.map(e=><p key={e}>{e}</p>)}</div>}
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Gig promotions</h2><Button variant="outline" size="sm" asChild><Link to="/my-gigs">My Gigs</Link></Button></div>
          {gigs.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">No gig listings found yet.</CardContent></Card> : gigs.map(g=><Card key={g.id}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">{g.title}</p><p className="text-xs text-muted-foreground">Gig · {g.status}</p></div><Badge variant={Number(g.boost_amount||0)>0?"default":"secondary"}>{Number(g.boost_amount||0)>0?"Boost amount recorded":"Not boosted"}</Badge><Button variant="outline" size="sm" asChild><Link to={`/promote?gigId=${g.id}`}>Promote</Link></Button></CardContent></Card>)}
          {expert?.is_expert && <Card><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">Expert profile</p><p className="text-xs text-muted-foreground">Verified expert profile visibility boost</p></div><Badge variant={expertActive?"default":"secondary"}>{expertActive?"Active until "+new Date(expert.boost_expires_at!).toLocaleDateString():"Not currently boosted"}</Badge><Button size="sm" variant="outline" asChild><Link to="/experts">Manage expert profile</Link></Button></CardContent></Card>}
        </section>
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Job promotions</h2><Button size="sm" variant="outline" asChild><Link to="/jobs">Browse jobs</Link></Button></div>
          {jobs.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">You have no job posts to promote yet.</CardContent></Card> : jobs.map(job=>{const active=!!job.boost_expires_at && new Date(job.boost_expires_at)>new Date();return <Card key={job.id}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">{job.title}</p><p className="text-xs text-muted-foreground">Job · {job.status} · {job.moderation_status} moderation</p>{active&&<p className="text-xs text-muted-foreground">Priority until {new Date(job.boost_expires_at!).toLocaleDateString()}</p>}</div><Badge variant={active?"default":"secondary"}>{active?"Promoted":Number(job.boost_amount||0)>0?"Boost expired":"Not boosted"}</Badge><Button size="sm" variant="outline" asChild><Link to={`/jobs/${job.id}`}>Open job</Link></Button></CardContent></Card>;})}
        </section>
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Your feed posts</h2><Button size="sm" variant="outline" asChild><Link to="/home">Open feed</Link></Button></div>
          {posts.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">You have no posts to promote yet.</CardContent></Card> : posts.map(post=><Card key={post.id}><CardContent className="flex items-center gap-3 p-4">
            {post.media_urls?.[0] ? <img src={post.media_urls[0]} alt="" className="h-14 w-14 rounded-md object-cover"/> : <div className="flex h-14 w-14 items-center justify-center rounded-md bg-muted"><ImageIcon className="h-5 w-5 text-muted-foreground"/></div>}
            <div className="min-w-0 flex-1"><p className="font-medium line-clamp-1">{post.title||post.content}</p><p className="text-xs text-muted-foreground">Post · {post.status} · Boost ₦{Number(post.boost_amount||0).toLocaleString()}</p></div>
            <Badge variant={Number(post.boost_amount||0)>0?"default":"secondary"}>{Number(post.boost_amount||0)>0?"Boosted":"Not boosted"}</Badge>
            <Button size="sm" variant="outline" onClick={()=>setSelectedPost(post)}>Boost</Button>
          </CardContent></Card>)}
        </section>
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Google Ads campaigns</h2><Button size="sm" variant="outline" onClick={syncGoogleMetrics} disabled={syncingAds || !drafts.some(d=>!!d.google_campaign_id)}>{syncingAds ? "Refreshing..." : "Refresh results"}</Button></div>
          {drafts.length===0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">No Google Ads campaigns or drafts yet. Start from Promote Gig to prepare your first campaign.</CardContent></Card> : drafts.map(d=><Card key={d.id}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-medium">{d.campaign_name}</p><p className="text-xs text-muted-foreground">{d.platform.toUpperCase()} · Saved {new Date(d.created_at).toLocaleDateString()}</p></div><div className="text-xs text-muted-foreground">{d.google_campaign_id ? `${Number(d.impressions||0).toLocaleString()} impressions · ${Number(d.clicks||0).toLocaleString()} clicks · ${(Number(d.cost_micros||0)/1000000).toLocaleString()} ${d.currency_code||""} spend` : "Not sent to Google yet"}</div><Badge variant={d.google_campaign_id ? "default" : "secondary"}>{d.google_campaign_id ? d.status : "Draft"}</Badge>{d.google_campaign_id && <Button size="sm" variant="outline" onClick={()=>setGoogleCampaignStatus(d,d.status==="active"?"paused":"active")}>{d.status==="active"?"Pause":"Enable"}</Button>}{d.landing_url&&<a className="text-sm text-primary underline" href={d.landing_url} target="_blank" rel="noreferrer">Open preview <ExternalLink className="inline h-3 w-3"/></a>}</CardContent></Card>)}
        </section>
      </>}
      <section className="space-y-3"><h2 className="font-semibold">Promotion types coming later</h2><div className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-4"><p className="font-medium">Business promotions</p><p className="mt-1 text-xs text-muted-foreground">A business listing and ownership model has not yet been verified in the connected project. This will stay off until the correct listing and permissions are confirmed.</p><Badge className="mt-3" variant="outline">Needs schema verification</Badge></CardContent></Card>
        <Card><CardContent className="p-4"><p className="font-medium">Facebook & Instagram Ads</p><p className="mt-1 text-xs text-muted-foreground">Meta account connection, campaign creation and publishing are not available yet.</p><Badge className="mt-3" variant="outline">Coming soon</Badge></CardContent></Card>
      </div></section>
      <p className="text-center text-xs text-muted-foreground">Marketplace boosts use the existing NaijaLancers wallet. Google Ads spend is billed directly by Google to the user’s connected Ads account.</p>
    </div>
    {selectedPost && <PostBoostDialog open={!!selectedPost} onOpenChange={open=>{if(!open){setSelectedPost(null);void load();}}} postId={selectedPost.id} postTitle={selectedPost.title||selectedPost.content.slice(0,100)} currentBoost={Number(selectedPost.boost_amount||0)} onSuccess={()=>void load()}/>}
  </main>;
};
export default MyPromotions;
