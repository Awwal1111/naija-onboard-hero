import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Megaphone, Chrome, Loader2, Save, ShieldCheck, ExternalLink, Users, Search, CheckCircle2, Image as ImageIcon, ArrowUpRight, Rocket } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ShareButtons } from "@/components/ShareButtons";
import { GigBoostDialog } from "@/components/GigBoostDialog";

type Gig = {
  id: string;
  title: string;
  description: string;
  price: number | null;
  status: string;
  photo_urls?: string[] | null;
  boost_amount?: number | null;
};
type Provider = "google" | "meta";
type Connection = { provider: Provider; connected: boolean; accountName?: string | null };
type GoogleConfiguration = { googleOAuth: boolean; tokenEncryption: boolean; googleDeveloperToken: boolean };
type Destination = "choose" | "marketplace" | "google";

const PromoteServices = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [gigs, setGigs] = useState<Gig[]>([]);
  const [selectedGig, setSelectedGig] = useState("");
  const [destination, setDestination] = useState<Destination>("choose");
  const [showBoostDialog, setShowBoostDialog] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [adText, setAdText] = useState("");
  const [dailyBudget, setDailyBudget] = useState("1500");
  const [connections, setConnections] = useState<Connection[]>([
    { provider: "google", connected: false },
    { provider: "meta", connected: false },
  ]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [googleConfiguration, setGoogleConfiguration] = useState<GoogleConfiguration>({ googleOAuth: false, tokenEncryption: false, googleDeveloperToken: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState<Provider | null>(null);
  const [googleAccounts, setGoogleAccounts] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [publishingDraft, setPublishingDraft] = useState(false);

  const gig = useMemo(() => gigs.find((item) => item.id === selectedGig), [gigs, selectedGig]);
  const publicUrl = gig ? `https://naijalancers.name.ng/p/gig/${gig.id}` : "https://naijalancers.name.ng/p/gigs";
  const googleConnected = !!connections.find((item) => item.provider === "google")?.connected;

  useEffect(() => {
    if (!user) return;
    void loadData();
    const connectedProvider = params.get("connected");
    if (connectedProvider) {
      toast({ title: "Advertising account connected", description: `${connectedProvider === "google" ? "Google Ads" : "Meta Ads"} is now linked to your NaijaLancers account.` });
      setDestination("google");
    }
    if (params.get("ads_error")) {
      toast({ title: "Could not connect account", description: params.get("ads_error") || "Please try again.", variant: "destructive" });
      setDestination("google");
    }
  }, [user]);

  useEffect(() => {
    if (!gig) return;
    setCampaignName(`Promote: ${gig.title}`);
    setAdText(gig.description?.slice(0, 500) || gig.title);
  }, [selectedGig, gig?.title]);

  const loadData = async () => {
    setLoading(true);
    const [gigResult, draftResult, statusResult] = await Promise.all([
      supabase.from("jobs_services").select("id,title,description,price,status,photo_urls,boost_amount").eq("user_id", user!.id).eq("status", "active").order("created_at", { ascending: false }),
      supabase.from("ads_campaign_drafts").select("*").eq("user_id", user!.id).order("created_at", { ascending: false }),
      supabase.functions.invoke("ads-oauth", { body: { action: "status" } }),
    ]);
    if (!gigResult.error) {
      const ownedGigs = (gigResult.data || []) as Gig[];
      setGigs(ownedGigs);
      const requestedGig = params.get("gigId");
      if (ownedGigs.length) {
        setSelectedGig((current) => current || (requestedGig && ownedGigs.some((item) => item.id === requestedGig) ? requestedGig : ownedGigs[0].id));
      }
    }
    if (!draftResult.error) setDrafts(draftResult.data || []);
    if (!statusResult.error && statusResult.data?.connections) setConnections(statusResult.data.connections);
    if (!statusResult.error && statusResult.data?.configuration) setGoogleConfiguration(statusResult.data.configuration);
    setLoading(false);
  };

  const connectGoogle = async () => {
    setConnecting("google");
    try {
      const { data, error } = await supabase.functions.invoke("ads-oauth", { body: { action: "start", provider: "google" } });
      if (error) throw error;
      if (!data?.authorizationUrl) throw new Error(data?.error || "Google Ads connection is not configured yet.");
      window.location.assign(data.authorizationUrl);
    } catch (error: any) {
      toast({ title: "Google Ads connection not ready", description: error.message || "Please try again later.", variant: "destructive" });
    } finally {
      setConnecting(null);
    }
  };

  const loadGoogleAccounts = async () => {
    setLoadingAccounts(true);
    const { data, error } = await supabase.functions.invoke("google-ads", { body: { action: "accounts" } });
    setLoadingAccounts(false);
    if (error || data?.error) { toast({ title: "Could not load Google Ads accounts", description: data?.error || error?.message || "Try again.", variant: "destructive" }); return; }
    const rows = data?.accounts || []; setGoogleAccounts(rows);
    if (rows.length) setSelectedCustomer((current) => current || rows.find((a: any) => !a.manager)?.customer_id || "");
    if (!rows.length) toast({ title: "No client accounts found", description: "This Google login has no accessible non-manager Ads account." });
  };

  const publishDraft = async (draft: any) => {
    if (!selectedCustomer) { toast({ title: "Choose a Google Ads account", description: "Load and select an account before continuing.", variant: "destructive" }); return; }
    const confirmed = window.confirm("Create this campaign in your selected Google Ads account as PAUSED? Google billing is controlled by Google Ads, not your NaijaLancers wallet.");
    if (!confirmed) return;
    setPublishingDraft(true);
    const { data, error } = await supabase.functions.invoke("google-ads", { body: { action: "create", draftId: draft.id, customerId: selectedCustomer, dailyBudget: Number(draft.daily_budget_ngn || 0) / 100 } });
    setPublishingDraft(false);
    if (error || data?.error) { toast({ title: "Google campaign was not created", description: data?.error || error?.message || "Try again.", variant: "destructive" }); return; }
    toast({ title: "Campaign created as paused", description: "Google has created the campaign. Review its ads and billing in Google Ads before enabling it." });
    await loadData();
  };

  const saveDraft = async () => {
    if (!user || !gig || !campaignName.trim() || !adText.trim()) {
      toast({ title: "Complete your campaign", description: "Choose a gig and add a campaign name and advert text.", variant: "destructive" });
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
      platform: "google",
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
    toast({ title: "Google campaign draft saved", description: "It is not live yet. Choose your Google Ads account below to create it paused for review." });
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" onClick={() => destination === "choose" ? navigate("/my-gigs") : setDestination("choose")}><ArrowLeft className="h-4 w-4" /></Button>
          <div><h1 className="font-bold text-lg">Promote Gig</h1><p className="text-xs text-muted-foreground">Choose where customers should discover your service</p></div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {gigs.length > 1 && (
          <Card>
            <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
              <div className="flex-1"><Label htmlFor="promotion-gig">Gig to promote</Label><p className="text-xs text-muted-foreground">You can change the gig before choosing a promotion channel.</p></div>
              <select id="promotion-gig" className="h-10 rounded-md border bg-background px-3 text-sm sm:w-1/2" value={selectedGig} onChange={(event) => setSelectedGig(event.target.value)}>
                {gigs.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </CardContent>
          </Card>
        )}

        {!gig ? (
          <Card><CardContent className="p-8 text-center space-y-3">
            <Megaphone className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="font-semibold">Publish a gig before promoting</h2>
            <p className="text-sm text-muted-foreground">You need an active gig to start a promotion.</p>
            <Button onClick={() => navigate("/post-gig")}>Create a gig</Button>
          </CardContent></Card>
        ) : (
          <>
            {destination === "choose" && (
              <section className="space-y-4">
                <div className="space-y-1"><h2 className="text-xl font-bold">Where should people see your gig?</h2><p className="text-sm text-muted-foreground">Choose a promotion channel. You will see a preview and the cost before confirming anything.</p></div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <button type="button" onClick={() => setDestination("marketplace")} className="group text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <Card className="h-full overflow-hidden transition-all group-hover:border-primary group-hover:shadow-md">
                      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-100 via-teal-50 to-background p-4 dark:from-emerald-950 dark:via-teal-950">
                        <div className="w-full max-w-xs rounded-xl border bg-card p-3 shadow-lg">
                          <div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10"><Users className="h-5 w-5 text-primary" /></div><div className="min-w-0 flex-1"><div className="text-xs font-semibold">NaijaLancers marketplace</div><div className="text-[10px] text-muted-foreground">People looking for services</div></div><Badge className="text-[9px]">Featured</Badge></div>
                          <div className="mt-3 flex gap-3">{gig.photo_urls?.[0] ? <img src={gig.photo_urls[0]} alt="" className="h-14 w-16 rounded-md object-cover" /> : <div className="flex h-14 w-16 items-center justify-center rounded-md bg-muted"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>}<div className="min-w-0 flex-1"><div className="line-clamp-2 text-xs font-medium">{gig.title}</div><div className="mt-1 text-[10px] text-muted-foreground">Your service can appear in relevant listings</div></div></div>
                        </div>
                      </div>
                      <CardHeader className="space-y-2">
                        <div className="flex items-center justify-between"><CardTitle className="text-lg">Inside NaijaLancers</CardTitle><Badge variant="secondary">Marketplace</Badge></div>
                        <CardDescription>Reach people already browsing NaijaLancers for services like yours.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3 pt-0">
                        <ul className="space-y-2 text-xs text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />Extra visibility in relevant marketplace placements</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />Pay with your NaijaLancers wallet</li></ul>
                        <div className="flex items-center justify-between border-t pt-3"><span className="text-sm font-semibold">View marketplace boost</span><ArrowUpRight className="h-4 w-4" /></div>
                      </CardContent>
                    </Card>
                  </button>

                  <button type="button" onClick={() => setDestination("google")} className="group text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <Card className="h-full overflow-hidden transition-all group-hover:border-primary group-hover:shadow-md">
                      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-blue-100 via-sky-50 to-background p-4 dark:from-blue-950 dark:via-sky-950">
                        <div className="w-full max-w-xs rounded-xl border bg-card p-3 shadow-lg">
                          <div className="mb-2 flex items-center gap-2 text-xs"><Chrome className="h-4 w-4 text-blue-500" /><span className="font-semibold">Google Search preview</span></div>
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400">Sponsored · naijalancers.name.ng</div>
                          <div className="mt-1 line-clamp-1 text-sm font-medium text-blue-700 dark:text-blue-300">{gig.title}</div>
                          <div className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{gig.description || "Discover this service on NaijaLancers."}</div>
                          <div className="mt-2 flex items-center gap-2">{gig.photo_urls?.[0] ? <img src={gig.photo_urls[0]} alt="" className="h-8 w-9 rounded object-cover" /> : <div className="flex h-8 w-9 items-center justify-center rounded bg-muted"><Search className="h-4 w-4" /></div>}<span className="text-[10px] text-muted-foreground">Illustrative preview only</span></div>
                        </div>
                      </div>
                      <CardHeader className="space-y-2">
                        <div className="flex items-center justify-between"><CardTitle className="text-lg">On Google</CardTitle><Badge variant="secondary">External ads</Badge></div>
                        <CardDescription>Reach people searching Google for services like yours, including people who do not use NaijaLancers yet.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3 pt-0">
                        <ul className="space-y-2 text-xs text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />Use your own Google Ads account</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 text-primary" />You approve any campaign before it can go live</li></ul>
                        <div className="flex items-center justify-between border-t pt-3"><span className="text-sm font-semibold">Prepare Google promotion</span><ArrowUpRight className="h-4 w-4" /></div>
                      </CardContent>
                    </Card>
                  </button>
                  <Card className="h-full overflow-hidden border-dashed">
                    <div className="flex h-44 items-center justify-center bg-muted/40 p-4">
                      <div className="w-full max-w-xs rounded-xl border bg-card p-4 text-center shadow-sm">
                        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted"><Megaphone className="h-5 w-5 text-muted-foreground" /></div>
                        <p className="font-semibold">Facebook & Instagram</p>
                        <Badge variant="outline" className="mt-2">Coming soon</Badge>
                        <p className="mt-2 text-xs text-muted-foreground">Meta advertising will be added after the Google-first flow is ready.</p>
                      </div>
                    </div>
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between"><CardTitle className="text-lg">On Facebook & Instagram</CardTitle><Badge variant="outline">Coming soon</Badge></div>
                      <CardDescription>Meta campaign creation and publishing are not available yet.</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0"><Button className="w-full" variant="outline" disabled>Coming soon</Button></CardContent>
                  </Card>
                </div>
                <p className="text-center text-xs text-muted-foreground">Previews are illustrative. Actual placement and reach depend on relevance, availability and the advertising platform.</p>
              </section>
            )}

            {destination === "marketplace" && (
              <section className="space-y-4">
                <div className="flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-3"><Users className="h-6 w-6 text-primary" /></div><div><h2 className="text-xl font-bold">Promote inside NaijaLancers</h2><p className="text-sm text-muted-foreground">Give your gig extra visibility in the marketplace.</p></div></div>
                <Card><CardContent className="flex flex-col gap-3 p-4 sm:flex-row">
                  {gig.photo_urls?.[0] ? <img src={gig.photo_urls[0]} alt={gig.title} className="h-24 w-full rounded-lg object-cover sm:w-32" /> : <div className="flex h-24 w-full items-center justify-center rounded-lg bg-muted sm:w-32"><ImageIcon className="h-8 w-8 text-muted-foreground" /></div>}
                  <div className="min-w-0 flex-1"><Badge variant="secondary">Your gig preview</Badge><h3 className="mt-2 font-semibold">{gig.title}</h3><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{gig.description}</p><p className="mt-2 text-sm font-semibold text-primary">₦{Number(gig.price || 0).toLocaleString("en-NG")}</p></div>
                </CardContent></Card>
                <Card><CardContent className="space-y-3 p-4"><h3 className="font-semibold">How marketplace promotion works</h3><p className="text-sm text-muted-foreground">Your boost is applied through NaijaLancers' existing wallet-based gig promotion. The boost can improve your gig's position in its category, but does not guarantee views or orders.</p><div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><Badge variant="outline">Wallet payment</Badge><Badge variant="outline">Existing boost system</Badge><Badge variant="outline">No external ad account</Badge></div><Button className="w-full" onClick={() => setShowBoostDialog(true)}><Rocket className="mr-2 h-4 w-4" />Choose boost amount</Button></CardContent></Card>
                <div className="rounded-lg border p-4"><p className="mb-2 text-sm font-medium">Share your gig for free too</p><ShareButtons title={gig.title} text={gig.description || gig.title} url={publicUrl} showLabels /></div>
              </section>
            )}

            {destination === "google" && (
              <section className="space-y-4">
                <div className="flex items-center gap-3"><div className="rounded-xl bg-blue-500/10 p-3"><Chrome className="h-6 w-6 text-blue-500" /></div><div><h2 className="text-xl font-bold">Promote on Google</h2><p className="text-sm text-muted-foreground">Prepare an advert that sends interested people to your gig.</p></div></div>
                <Card><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="font-semibold">Google Ads access</p>{googleConnected ? <Badge><ShieldCheck className="mr-1 h-3 w-3" />Linked</Badge> : <Badge variant="secondary">Not linked</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">This links Google Ads API access. Campaigns are created in your own Google Ads account and billed by Google. NaijaLancers does not collect the Google ad spend.</p></div>
                  {!googleConnected && <Button onClick={connectGoogle} disabled={!!connecting || !googleConfiguration.googleOAuth || !googleConfiguration.tokenEncryption}>{connecting === "google" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Chrome className="mr-2 h-4 w-4" />}Connect Google Ads</Button>}
                  {!googleConfiguration.googleOAuth || !googleConfiguration.tokenEncryption ? <div className="w-full rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">Google connection setup is incomplete. The site administrator must configure the Google OAuth client ID, client secret and 32-byte token encryption key in Supabase Edge Function secrets. Secret values are never shown here.</div> : !googleConfiguration.googleDeveloperToken ? <div className="w-full rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground">Account linking can be tested, but publishing through the Google Ads API remains unavailable until the administrator configures an approved Google Ads developer token.</div> : null}
                </CardContent></Card>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card><CardHeader><CardTitle className="text-base">Your advert preview</CardTitle><CardDescription>This is a draft preview, not a live Google placement.</CardDescription></CardHeader><CardContent><div className="rounded-lg border p-4"><p className="text-xs text-emerald-700 dark:text-emerald-400">Sponsored · naijalancers.name.ng</p><h3 className="mt-1 text-lg font-medium text-blue-700 dark:text-blue-300">{campaignName || gig.title}</h3><p className="mt-2 text-sm text-muted-foreground">{adText || gig.description}</p><a className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400" href={publicUrl} target="_blank" rel="noreferrer">naijalancers.name.ng <ExternalLink className="h-3 w-3" /></a></div><div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">{gig.photo_urls?.[0] ? <img src={gig.photo_urls[0]} alt="" className="h-12 w-14 rounded object-cover" /> : <ImageIcon className="h-6 w-6" />}Your gig image may be used where supported by the campaign format.</div></CardContent></Card>
                  <Card><CardHeader><CardTitle className="text-base">Campaign details</CardTitle><CardDescription>Save a draft, choose your Google Ads account, then create it paused for review.</CardDescription></CardHeader><CardContent className="space-y-3">
                    <div className="space-y-1"><Label>Campaign name</Label><Input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} placeholder="e.g. Web design services" /></div>
                    <div className="space-y-1"><Label>Advert text</Label><Textarea value={adText} onChange={(event) => setAdText(event.target.value)} rows={4} maxLength={500} /><p className="text-right text-xs text-muted-foreground">{adText.length}/500</p></div>
                    <div className="space-y-1"><Label>Daily budget (account currency)</Label><Input type="number" min="500" max="1000000" value={dailyBudget} onChange={(event) => setDailyBudget(event.target.value)} /><p className="text-xs text-muted-foreground">Google bills the selected Ads account in its own currency. Check the currency before creating the campaign.</p></div>
                    <Button className="w-full" onClick={saveDraft} disabled={saving}><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Google campaign draft"}</Button>
                  </CardContent></Card>
                </div>
                <Card><CardHeader><CardTitle className="text-base">Google Ads account</CardTitle><CardDescription>Choose a client account you own or are authorized to manage.</CardDescription></CardHeader><CardContent className="space-y-3"><Button variant="outline" onClick={loadGoogleAccounts} disabled={!googleConnected || loadingAccounts || !googleConfiguration.googleDeveloperToken}>{loadingAccounts ? "Loading accounts..." : "Load Google Ads accounts"}</Button>{googleAccounts.length > 0 && <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedCustomer} onChange={(e) => setSelectedCustomer(e.target.value)}><option value="">Select an Ads account</option>{googleAccounts.filter((a) => !a.manager).map((a) => <option key={a.customer_id} value={a.customer_id}>{a.descriptive_name} · {a.customer_id} · {a.currency_code}</option>)}</select>}<p className="text-xs text-muted-foreground">New campaigns are created PAUSED. Google Ads billing stays in your selected Google account; this does not charge your NaijaLancers wallet.</p></CardContent></Card>
              </section>
            )}
          </>
        )}

        {drafts.length > 0 && destination === "google" && (
          <Card><CardHeader><CardTitle className="text-base">Your Google campaign drafts</CardTitle><CardDescription>Drafts are private to your account and are not live advertisements.</CardDescription></CardHeader><CardContent className="space-y-3">{drafts.map((draft) => <div key={draft.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center"><div className="flex-1"><p className="font-medium">{draft.campaign_name}</p><p className="text-xs text-muted-foreground">{String(draft.platform).toUpperCase()} · ₦{(Number(draft.daily_budget_ngn) / 100).toLocaleString("en-NG")} daily · Saved {new Date(draft.created_at).toLocaleDateString()}</p></div><Badge variant={draft.google_campaign_id ? "default" : "secondary"}>{draft.google_campaign_id ? "Created · " + (draft.status || "paused") : "Draft only"}</Badge>{!draft.google_campaign_id && <Button size="sm" variant="outline" onClick={() => publishDraft(draft)} disabled={publishingDraft || !googleConnected || !googleConfiguration.googleDeveloperToken}>{publishingDraft ? "Creating..." : "Create paused campaign"}</Button>}<a className="text-sm text-primary underline" href={draft.landing_url} target="_blank" rel="noreferrer">Preview gig <ExternalLink className="inline h-3 w-3" /></a></div>)}</CardContent></Card>
        )}
        <p className="text-center text-xs text-muted-foreground">NaijaLancers will not publish an external advert or spend an advertising budget without your explicit approval.</p>
      </div>

      {gig && <GigBoostDialog open={showBoostDialog} onOpenChange={setShowBoostDialog} gigId={gig.id} gigTitle={gig.title} currentBoost={Number(gig.boost_amount || 0)} onSuccess={loadData} />}
    </main>
  );
};

export default PromoteServices;
