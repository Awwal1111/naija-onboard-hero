import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Shield, Info, Loader2, CheckCircle2, Smartphone } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { MfaRecoveryCodes } from '@/components/auth/MfaRecoveryCodes';

type TotpFactor = { id: string; status: string; friendly_name?: string | null };

export const TwoFactorSetup = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [verifiedFactor, setVerifiedFactor] = useState<TotpFactor | null>(null);
  const [pendingFactorId, setPendingFactorId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const refreshFactors = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    const verified = (data?.totp || []).find((factor) => factor.status === 'verified');
    setVerifiedFactor(verified || null);
  };

  useEffect(() => {
    let active = true;
    supabase.auth.mfa.listFactors()
      .then(({ data, error }) => {
        if (error) throw error;
        if (!active) return;
        const verified = (data?.totp || []).find((factor) => factor.status === 'verified');
        setVerifiedFactor(verified || null);
      })
      .catch((error) => {
        console.error('[TwoFactorSetup] Could not read MFA factors:', error);
        if (active) toast({ title: 'Could not check authenticator status', description: 'Please refresh and try again.', variant: 'destructive' });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [toast]);

  const beginEnrollment = async () => {
    setWorking(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'NaijaLancers authenticator',
      });
      if (error) throw error;
      if (!data?.id || !data?.totp?.uri || !data?.totp?.secret) {
        throw new Error('The authenticator setup response was incomplete.');
      }
      const image = await QRCode.toDataURL(data.totp.uri, { width: 220, margin: 2 });
      setPendingFactorId(data.id);
      setSecret(data.totp.secret);
      setQrDataUrl(image);
      toast({ title: 'Authenticator setup started', description: 'Scan the QR code, then enter the six-digit code.' });
    } catch (error) {
      console.error('[TwoFactorSetup] Enrollment failed:', error);
      toast({ title: 'Could not start authenticator setup', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const verifyEnrollment = async () => {
    if (!pendingFactorId || !/^\d{6}$/.test(code)) {
      toast({ title: 'Enter a valid six-digit code', variant: 'destructive' });
      return;
    }
    setWorking(true);
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: pendingFactorId });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: pendingFactorId,
        challengeId: challenge.id,
        code,
      });
      if (verifyError) throw verifyError;
      await refreshFactors();
      setPendingFactorId(null);
      setQrDataUrl(null);
      setSecret(null);
      setCode('');
      toast({ title: 'Authenticator verified', description: 'Your authenticator is now enrolled for account sign-in protection.' });
    } catch (error) {
      console.error('[TwoFactorSetup] Verification failed:', error);
      toast({ title: 'Code not accepted', description: error instanceof Error ? error.message : 'Check your device time and try again.', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Authenticator App (TOTP)
        </CardTitle>
        <CardDescription>Use an authenticator app such as Google Authenticator, Microsoft Authenticator, or 2FAS.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Checking authenticator status…</div>
        ) : verifiedFactor ? (
          <>
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                An authenticator factor is verified on this account. Use the recovery-code section below to create ten one-time codes. Save them before you lose access to your authenticator.
              </AlertDescription>
            </Alert>
            <MfaRecoveryCodes />
          </>
        ) : pendingFactorId && qrDataUrl ? (
          <div className="space-y-4">
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>Scan this QR code in your authenticator app. Keep the setup secret private and never send it to anyone.</AlertDescription>
            </Alert>
            <div className="flex justify-center">
              <img src={qrDataUrl} alt="Authenticator enrollment QR code" className="h-56 w-56 rounded-md border bg-white p-2" />
            </div>
            {secret && (
              <div className="space-y-2">
                <Label htmlFor="totp-secret">Manual setup key</Label>
                <Input id="totp-secret" value={secret} readOnly autoComplete="off" />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="totp-code">Six-digit authenticator code</Label>
              <Input id="totp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" />
            </div>
            <div className="flex gap-2">
              <Button type="button" className="flex-1" onClick={verifyEnrollment} disabled={working || code.length !== 6}>
                {working && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Verify and enable
              </Button>
              <Button type="button" variant="outline" onClick={() => { setPendingFactorId(null); setQrDataUrl(null); setSecret(null); setCode(''); }} disabled={working}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">No verified authenticator is enrolled yet. Enrollment is optional during this preparation phase; withdrawals are not blocked by this screen.</p>
            <Button type="button" onClick={beginEnrollment} disabled={working}>
              {working ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Smartphone className="h-4 w-4 mr-2" />}
              Set up authenticator
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">Do not lose access to your authenticator. Recovery codes and account recovery must be completed and tested before mandatory withdrawal MFA can safely be enabled.</p>
      </CardContent>
    </Card>
  );
};

export default TwoFactorSetup;
