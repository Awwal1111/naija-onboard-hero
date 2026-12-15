import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const money = (value: unknown) =>
  "₦" + Number(value || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });

export default function PartnerPortal() {
  const { slug = "" } = useParams();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { data: result, error: rpcError } = await supabase.rpc("verify_partner_portal", {
      p_slug: slug,
      p_pin: pin,
    });
    setLoading(false);
    if (rpcError || !result?.success) {
      setError(result?.error || rpcError?.message || "Unable to verify PIN");
      return;
    }
    setData(result);
  };

  if (!data) {
    return (
      <main className="min-h-screen grid place-items-center p-5">
        <Card className="w-full max-w-md">
          <CardHeader><CardTitle>Partner activities portal</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={unlock} className="space-y-4">
              <p className="text-muted-foreground">Enter your organization access PIN.</p>
              <div><Label>Access PIN</Label><Input value={pin} onChange={e => setPin(e.target.value)} autoComplete="one-time-code" required /></div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button className="w-full" disabled={loading}>{loading ? "Verifying…" : "Unlock dashboard"}</Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  const stats = data.stats || {};
  const fellows = data.fellows || [];
  const metrics = [
    ["Fellows registered", stats.students_registered],
    ["Job applications", stats.applications_submitted],
    ["Fellows hired", stats.fellows_hired],
    ["Completed projects", stats.completed_projects],
    ["Verified fellow earnings", money(stats.fellow_earnings)],
    ["Gross work volume", money(stats.gross_volume)],
    ["Partner commission earned", money(stats.total_earned)],
    ["Partner paid out", money(stats.total_paid_out)],
    ["Partner unpaid balance", money(stats.unpaid_balance)],
  ];

  return (
    <main className="min-h-screen p-4 md:p-8 bg-background">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div><p className="text-sm text-primary">NaijaLancers Partner Portal</p><h1 className="text-2xl font-bold">{data.partner_name}</h1></div>
          <Button variant="outline" onClick={() => { setData(null); setPin(""); }}>Lock portal</Button>
        </div>

        <section>
          <h2 className="text-lg font-semibold mb-3">Fellow outcomes</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {metrics.slice(0, 6).map(([label, value]) => (
              <Card key={String(label)}><CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-xl font-semibold">{value ?? 0}</p>
              </CardContent></Card>
            ))}
          </div>
        </section>

        <Card>
          <CardHeader><CardTitle>Fellow-level outcomes</CardTitle></CardHeader>
          <CardContent>
            {fellows.length === 0 ? <p className="text-muted-foreground">No fellows have registered through this partner link yet.</p> : (
              <div className="space-y-3">
                {fellows.map((fellow: any, index: number) => (
                  <div key={index} className="grid grid-cols-2 md:grid-cols-5 gap-2 border-b pb-3 text-sm">
                    <div className="col-span-2 md:col-span-1">
                      <p className="font-medium">{fellow.name}</p>
                      <p className="text-xs text-muted-foreground">{fellow.profession || "Fellow"}</p>
                    </div>
                    <div><p className="text-xs text-muted-foreground">Applications</p><strong>{fellow.applications}</strong></div>
                    <div><p className="text-xs text-muted-foreground">Hired</p><strong>{fellow.hired}</strong></div>
                    <div><p className="text-xs text-muted-foreground">Completed projects</p><strong>{fellow.completed_projects}</strong></div>
                    <div><p className="text-xs text-muted-foreground">Verified earnings</p><strong>{money(fellow.verified_earnings)}</strong></div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-4">Application counts come from submitted job applications. Completed projects and earnings are counted from completed work and recorded settlement entries linked to registered fellows.</p>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {metrics.slice(6).map(([label, value]) => (
            <Card key={String(label)}><CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold">{value ?? 0}</p>
            </CardContent></Card>
          ))}
        </div>

        <Card>
          <CardHeader><CardTitle>Recent completed work</CardTitle></CardHeader>
          <CardContent>
            {(data.recent_deals || []).length === 0 ? <p className="text-muted-foreground">No completed partner-attributed work yet.</p> : (
              <div className="space-y-3">
                {data.recent_deals.map((deal: any) => (
                  <div key={deal.id} className="flex justify-between border-b pb-2 text-sm">
                    <div><p className="font-medium">{deal.deal_type === "hire_contract" ? "Hire contract" : "Gig order"}</p><p className="text-muted-foreground">{new Date(deal.created_at).toLocaleDateString()}</p></div>
                    <strong>{money(deal.commission_amount)} commission</strong>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
