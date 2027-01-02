import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Rocket, Loader2, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  jobTitle: string;
  currentBoost: number;
  onSuccess?: () => void;
};

export const ExternalJobBoostDialog: React.FC<Props> = ({ open, onOpenChange, jobId, jobTitle, currentBoost, onSuccess }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [amount, setAmount] = useState('500');
  const [duration, setDuration] = useState('7');
  const [loading, setLoading] = useState(false);
  const value = Number(amount);
  const valid = Number.isFinite(value) && value >= 200 && value <= 1000000;

  const submit = async () => {
    if (!user || !valid) return;
    setLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('boost_external_job_listing', {
        p_external_job_id: jobId,
        p_amount: value,
        p_duration_days: Number(duration),
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Promotion could not be completed');
      toast({ title: 'External job promoted', description: 'Your wallet payment was recorded. The vacancy will receive priority in Local Daily Jobs until the promotion expires.' });
      onOpenChange(false);
      onSuccess?.();
    } catch (error: any) {
      toast({ title: 'Promotion failed', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Rocket className="h-5 w-5 text-primary" />Promote external job</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <Card className="space-y-2 p-3">
          <p className="font-medium">{jobTitle}</p>
          <Badge variant="outline">External vacancy · original employer application retained</Badge>
          {currentBoost > 0 && <p className="text-xs text-muted-foreground">Recorded boost: ₦{currentBoost.toLocaleString('en-NG')}</p>}
        </Card>
        <div className="space-y-2">
          <label className="text-sm font-medium">Promotion amount (₦)</label>
          <Input type="number" min={200} max={1000000} value={amount} onChange={e => setAmount(e.target.value)} />
          <div className="flex flex-wrap gap-2">{[200,500,1000,2000,5000].map(n => <Button key={n} size="sm" type="button" variant={value===n?'default':'outline'} onClick={()=>setAmount(String(n))}>₦{n.toLocaleString('en-NG')}</Button>)}</div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Promotion duration</label>
          <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={duration} onChange={e=>setDuration(e.target.value)} disabled={loading}>
            <option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option>
          </select>
        </div>
        <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
          <p className="mb-1 flex items-center gap-2 font-medium text-foreground"><CheckCircle2 className="h-4 w-4 text-primary" />What this promotion does</p>
          Your selected amount is deducted from your existing NaijaLancers wallet. The external vacancy gets priority in Local Daily Jobs. Applications still open on the original employer's website. Promotion does not verify or guarantee the employer.
        </div>
        <Button className="w-full" size="lg" disabled={!valid || loading} onClick={submit}>
          {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Processing...</> : <>Pay ₦{valid ? value.toLocaleString('en-NG') : '—'} & promote</>}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
};
