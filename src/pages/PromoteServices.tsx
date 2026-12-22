import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Megaphone, Facebook, Chrome, Link2, Loader2, Save, ShieldCheck, Sparkles, ExternalLink } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ShareButtons } from "@/components/ShareButtons";

type Gig = { id: string; title: string; description: string; price: number | null; status: string };
type Provider = "google" | "meta";
type Connection = { provider: Provider; connected: boolean; accountName?: string | null };

const PromoteServices = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [selectedGig, setSelectedGig] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [adText, setAdText] = useState("");
  const [dailyBudget, setDailyBudget] = useState("1500");
  const [platform, setPlatform] = useState<"google" | "meta" | "both">("meta");
  const [connections, setConnections] = useState<Connection[]>([
    { provider: "google", connected: false },
    { provider: "meta", connected: false },
  ]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState<Provider | null>(null);

  const gig = useMemo(() => gigs.find((item) => item.id === selectedGig), [gigs, selectedGig]);
  const publicUrl = gig ? `https://naijalancers.name.ng/p/gig/${gig.id}` : "https://naijalancers.name.ng/profile";

  useEffect(() => {
    if (!user) return;
    void loadData();
    if (params.get("connected")) {
      toast({ title: "Advertising account connected", description: `${params.get("connected") === "google" ? "Google Ads" : "Meta Ads"} is now linked to your NaijaLancers account.` });
    }
    if (params.get("ads_error")) {
      toast({ title: "Could not connect account", description: params.get("ads_error") || "Please try again.", variant: "destructive" });
    }
  }, [user]);

  useEffect(() => {
    if (!gig) return;
    setCampaignName(`Promote: ${gig.title}`);
    setAdText(gig.description?.slice(0, 500) || gig.title);
  }, [selectedGig]);

  const loadData = async () => {
    setLoading(true);
    const [gigResult, draftResult, statusResult] = await Promise.all([
      supabase.from("jobs_services").select("id,title,description,price,status").eq("user_id", user!.id).eq("status", "active").order("created_at", { ascending: false }),
      supabase.from("ads_campaign_drafts").select("*").eq("user_id", user!.id).order("created_at", { ascending: false }),
      supabase.functions.invoke("ads-oauth", { body: { action: "status" } }),
    ]);
    if (!gigResult.error) {
      const ownedGigs = (gigResult.data || []) as Gig[];
      setGigs(ownedGigs);
      if (ownedGigs.length) setSelectedGig((current) => current || ownedGigs[0].id);
    }
    if (!draftResult.error) setDrafts(draftResult.data || []);
    if (!statusResult.error && statusResult.data?.connections) setConnections(statusResult.data.connections);
    setLoading(false);
  };

  const connectProvider = async (provider: Provider) => {
    setConnecting(provider);
    try {
      const { data, error } = await supabase.functions.invoke("ads-oauth", { body: { action: "start", provider } });
      if (error) throw error;
      if (!data?.authorizationUrl) throw new Error(data?.error || "Advertising connection is not configured yet.");
      window.location.assign(data.authorizationUrl);
    } catch (error: any) {
      toast({ title: "Connection not ready", description: error.message || "Please try again later.", variant: "destructive" });
    } finally {
      setConnecting(null);
    }
  };

  const saveDraft = async () => {
    if (!user || !gig || !campaignName.trim() || !adText.trim()) {
      toast({ title: "Complete your campaign", description: "Choose a service and add a campaign name and advert text.", variant: "destructive" });
      return;
    }
    const budget = Number(dailyBudget);
    if (!Number.isFinite(budget) || budget < 500 || budget > 1000000) {
      toast({ title: "Check your daily budget", description: "Enter an amount between ₦500 and ₦1,000,000.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.from("ads_campaign_drafts").insert({
      user_id: user.id,
      gig_id: gig.id,
      platform,
      campaign_name: campaignName.trim(),
      ad_text: adText.trim(),
      landing_url: publicUrl,
      daily_budget_ngn: Math.round(budget * 100),
      status: "draft",
    }).select().single();
    setSaving(false);
    if (error) {
      toast({ title: "Could not save draft", description: error.message, variant: "destructive" });
      return;
    }
    setDrafts((current) => [data, ...current]);
    toast({ title: "Campaign draft saved", description: "Nothing has been published or charged. Review it before connecting an ad account." });
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard")}><ArrowLeft className="h-4 w-4" /></Button>
          <div><h1 className="font-bold text-lg">Promote My Services</h1><p className="text-xs text-muted-foreground">Find clients beyond the NaijaLancers marketplace</p></div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <Card className="border-primary/20 bg-gradient-to-br from-primary/10 to-background">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
            <div className="rounded-xl bg-primary/10 p-3"><Megaphone className="h-7 w-7 text-primary" /></div>
            <div className="flex-1"><h2 className="font-semibold text-lg">Put your skills in front of more clients</h2><p className="text-sm text-muted-foreground">Share your existing gigs for free, or prepare paid campaigns that run from your own Google or Meta advertising account.</p></div>
            <Badge variant="secondary">You control your budget</Badge>
          </CardContent>
        </Card>

        <section className="space-y-3">
          <div><h2 className="font-semibold text-lg">Connect your advertising accounts</h2><p className="text-sm text-muted-foreground">Authorize NaijaLancers securely. Your advertising spend is billed by the provider, not NaijaLancers.</p></div>
          <div className="grid gap-3 md:grid-cols-2">
            <Card><CardContent className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-muted p-3"><Chrome className="h-6 w-6" /></div><div className="flex-1"><p className="font-medium">Google Ads</p><p className="text-xs text-muted-foreground">Search and display campaigns</p></div>
              {connections.find((c) => c.provider === "google")?.connected ? <Badge><ShieldCheck className="mr-1 h-3 w-3" />Connected</Badge> : <Button size="sm" onClick={() => connectProvider("google")} disabled={!!connecting}>{connecting === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect"}</Button>}
            </CardContent></Card>
            <Card><CardContent className="flex items-center gap-3 p-4">
              <div className="rounded-lg bg-muted p-3"><Facebook className="h-6 w-6" /></div><div className="flex-1"><p className="font-medium">Meta Ads</p><p className="text-xs text-muted-foreground">Facebook and Instagram campaigns</p></div>
              {connections.find((c) => c.provider === "meta")?.connected ? <Badge><ShieldCheck className="mr-1 h-3 w-3" />Connected</Badge> : <Button size="sm" onClick={() => connectProvider("meta")} disabled={!!connecting}>{connecting === "meta" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect"}</Button>}
            </CardContent></Card>
          </div>
          <p className="text-xs text-muted-foreground">Account connection becomes available after the platform app credentials and API approvals are configured by NaijaLancers.</p>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Link2 className="h-4 w-4" />Free promotion</CardTitle><CardDescription>Share your existing service with potential clients.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {gigs.length ? <><Label>Select a service</Label><Select value={selectedGig} onValueChange={setSelectedGig}><SelectTrigger><SelectValue placeholder="Choose your service" /></SelectTrigger><SelectContent>{gigs.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}</SelectContent></Select>
                {gig && <div className="rounded-lg border p-3"><p className="font-medium">{gig.title}</p><p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{gig.description}</p><div className="mt-3"><ShareButtons title={gig.title} text={gig.description || gig.title} url={publicUrl} showLabels /></div></div>}
              </> : <p className="text-sm text-muted-foreground">You have not published a service yet. Create a gig first, then return here to promote it.</p>}
              <Button variant="outline" className="w-full" onClick={() => navigate("/post-gig")}>Create a service</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4" />Prepare a paid campaign</CardTitle><CardDescription>Use your existing AI writing tools to improve the advert, then save it for review.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label>Service to promote</Label><Select value={selectedGig} onValueChange={setSelectedGig}><SelectTrigger><SelectValue placeholder="Choose your service" /></SelectTrigger><SelectContent>{gigs.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><Label>Campaign name</Label><Input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} placeholder="e.g. Lagos web design leads" /></div>
              <div className="space-y-1"><Label>Advert text</Label><Textarea value={adText} onChange={(e) => setAdText(e.target.value)} rows={4} maxLength={500} placeholder="Describe the service and why clients should contact you." /><p className="text-right text-xs text-muted-foreground">{adText.length}/500</p></div>
              <div className="space-y-1"><Label>Advertising platform</Label><Select value={platform} onValueChange={(v: "google" | "meta" | "both") => setPlatform(v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="google">Google Ads</SelectItem><SelectItem value="meta">Facebook & Instagram (Meta)</SelectItem><SelectItem value="both">Both platforms</SelectItem></SelectContent></Select></div>
              <div className="space-y-1"><Label>Daily budget (NGN)</Label><Input type="number" min="500" max="1000000" value={dailyBudget} onChange={(e) => setDailyBudget(e.target.value)} /><p className="text-xs text-muted-foreground">Draft only. No payment is taken by NaijaLancers.</p></div>
              <Button className="w-full" onClick={saveDraft} disabled={saving || !gig}><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save campaign draft"}</Button>
            </CardContent>
          </Card>
        </section>

        <Card><CardHeader><CardTitle className="text-base">Your campaign drafts</CardTitle><CardDescription>Saved ideas are not live ads. Publishing will only be enabled after provider approval and account setup.</CardDescription></CardHeader>
          <CardContent className="space-y-3">{drafts.length ? drafts.map((draft) => <div key={draft.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center"><div className="flex-1"><p className="font-medium">{draft.campaign_name}</p><p className="text-xs text-muted-foreground">{draft.platform.toUpperCase()} · ₦{(Number(draft.daily_budget_ngn) / 100).toLocaleString("en-NG")} daily · Saved {new Date(draft.created_at).toLocaleDateString()}</p></div><Badge variant="secondary">Draft</Badge><a className="text-sm text-primary underline" href={draft.landing_url} target="_blank" rel="noreferrer">Preview service <ExternalLink className="inline h-3 w-3" /></a></div>) : <p className="text-sm text-muted-foreground">No campaign drafts yet.</p>}</CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">Safety: NaijaLancers will never publish an advert or spend your advertising budget without your confirmation.</p>
      </div>
    </main>
  );
};

export default PromoteServices;
