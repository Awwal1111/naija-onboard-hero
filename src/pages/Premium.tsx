import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import { Crown, Check, MessageSquare, Video, Sparkles, UserRound, Clapperboard } from "lucide-react";
import { BrandButton } from "@/components/ui/brand-button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { PremiumSubscriptionDialog } from "@/components/PremiumSubscriptionDialog";
import { useCurrency } from "@/hooks/useCurrency";
import { useUserMode } from "@/hooks/useUserMode";

export default function Premium() {
  const { user } = useAuth();
  const { currency, formatPreferred, ratesAvailable, rateUpdatedAt } = useCurrency();
  const { mode } = useUserMode();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [balance, setBalance] = useState(0);
  const [isPremium, setIsPremium] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  const loadProfile = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("profiles")
      .select("wallet_balance, is_premium, premium_expires_at")
      .eq("user_id", user.id)
      .maybeSingle();
    if (data) {
      setBalance(Number(data.wallet_balance || 0));
      setIsPremium(Boolean(data.is_premium));
      setExpiresAt(data.premium_expires_at || null);
    }
  };

  useEffect(() => { loadProfile(); }, [user?.id]);

  const monthlyPrice = formatPreferred(2000, false);
  const showFxEstimate = currency !== "NC" && currency !== "NGN";
  const fxEstimateAvailable = !showFxEstimate || ratesAvailable;
  const accountModeLabel = mode === "client" ? "client" : mode === "freelancer" ? "freelancer" : "freelancer and client";
  const premiumHeadline = mode === "client" ? "Hire with confidence." : mode === "both" ? "Grow your work. Hire with confidence." : "Earn more. Get hired faster.";

  const features = [
    { icon: Sparkles, title: "AI Copilot", desc: "Get help with planning, writing, proposals, profile improvements and problem-solving. Premium includes up to 30 AI requests per 24 hours." },
    { icon: UserRound, title: "Professional contact access", desc: "Make available contact options easier for clients to reach you, including WhatsApp, phone, email and Meet where provided." },
    { icon: Video, title: "Profile video introduction", desc: "Add a short video introduction of up to 60 seconds to present yourself to clients." },
    { icon: Clapperboard, title: "Portfolio video showcase", desc: "Showcase up to five videos of your work alongside your portfolio." },
    { icon: MessageSquare, title: "Premium Crown badge", desc: "Display a Premium badge on your profile. It does not replace expert verification." },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-yellow-500/5">
      <Helmet>
        <title>Premium — Unlock Pro Tools on NaijaLancers</title>
        <meta name="description" content="Upgrade to NaijaLancers Premium for AI Copilot, professional contact access, profile video and portfolio showcases, and a Premium badge." />
        <link rel="canonical" href="https://naijalancers.name.ng/premium" />
      </Helmet>

      <div className="max-w-3xl mx-auto px-4 py-8 space-y-8">
        {/* Hero */}
        <header className="text-center space-y-3">
          <Badge className="bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border-yellow-500/30">
            <Crown className="h-3 w-3 mr-1" /> Premium
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            {premiumHeadline}
          </h1>
          <p className="text-muted-foreground max-w-xl mx-auto">
            One subscription gives freelancers and clients practical AI support and professional profile tools. Your current account mode is set to {accountModeLabel}.
          </p>

          {isPremium && expiresAt && (
            <div className="inline-flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-full px-4 py-1.5 text-sm">
              <Check className="h-4 w-4 text-yellow-600" />
              <span>Premium active — renews {new Date(expiresAt).toLocaleDateString()}</span>
            </div>
          )}
        </header>

        {/* Pricing */}
        <Card className="border-yellow-500/30 bg-gradient-to-br from-yellow-500/5 to-amber-500/5">
          <CardContent className="p-6 text-center space-y-4">
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-4xl font-bold">{monthlyPrice}</span>
              <span className="text-muted-foreground">/month</span>
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="block">Platform charge: NC 2,000 (₦2,000 in Nigeria).</span>
              {showFxEstimate && (
                <span className="block mt-1 text-sm font-medium text-foreground">
                  {fxEstimateAvailable ? `Approximately ${monthlyPrice} per month` : "Foreign-currency estimate temporarily unavailable"}
                </span>
              )}
              <span className="block mt-1">Your wallet is charged exactly 2,000 NC per month. Save with 3- or 6-month plans inside.</span>
              {showFxEstimate && ratesAvailable && rateUpdatedAt && (
                <span className="block mt-1">Indicative exchange rate updated {new Date(rateUpdatedAt).toLocaleDateString()} — display estimate only.</span>
              )}
            </p>
            <BrandButton
              size="lg"
              className="w-full sm:w-auto bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-black font-semibold"
              onClick={() => {
                if (!user) { navigate("/login?redirect=/premium"); return; }
                setOpen(true);
              }}
            >
              <Crown className="h-4 w-4 mr-2" />
              {isPremium ? "Extend Premium" : "Subscribe Now"}
            </BrandButton>
            {user && (
              <p className="text-xs text-muted-foreground">Wallet balance: {formatPreferred(balance, false)}{currency !== "NC" ? ` (NC ${balance.toLocaleString()})` : ""}</p>
            )}
          </CardContent>
        </Card>

        {/* Feature grid */}
        <section>
          <h2 className="text-xl font-semibold mb-4">What you unlock</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {features.map((f) => (
              <Card key={f.title} className="border-border/50">
                <CardContent className="p-4 flex gap-3">
                  <div className="h-9 w-9 shrink-0 rounded-lg bg-yellow-500/10 flex items-center justify-center">
                    <f.icon className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="font-medium text-sm">{f.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* FAQ short */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">FAQ</h2>
          <details className="border rounded-lg p-3">
            <summary className="font-medium text-sm cursor-pointer">How is Premium billed?</summary>
            <p className="text-sm text-muted-foreground mt-2">Premium is deducted from your NC wallet balance for the months you choose (1, 3 or 6). No auto-renew — you renew manually when it expires.</p>
          </details>
          <details className="border rounded-lg p-3">
            <summary className="font-medium text-sm cursor-pointer">Can I cancel?</summary>
            <p className="text-sm text-muted-foreground mt-2">Yes. Premium is non-recurring — simply don't renew. Active months remain valid until the expiry date.</p>
          </details>
          <details className="border rounded-lg p-3">
            <summary className="font-medium text-sm cursor-pointer">Do I still pay platform fees on orders?</summary>
            <p className="text-sm text-muted-foreground mt-2">The standard platform fees still apply. Premium does not waive marketplace, course or service fees.</p>
          </details>
        </section>

        {/* Bottom CTA */}
        <div className="text-center pt-2 pb-4">
          <BrandButton
            size="lg"
            className="bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-600 hover:to-amber-600 text-black font-semibold"
            onClick={() => {
              if (!user) { navigate("/login?redirect=/premium"); return; }
              setOpen(true);
            }}
          >
            <Crown className="h-4 w-4 mr-2" />
            {isPremium ? "Extend Premium" : "Get Premium for NC 2,000"}
          </BrandButton>
        </div>
      </div>

      <PremiumSubscriptionDialog
        open={open}
        onOpenChange={setOpen}
        currentBalance={balance}
        isPremium={isPremium}
        premiumExpiresAt={expiresAt}
        onSuccess={loadProfile}
      />
    </div>
  );
}
