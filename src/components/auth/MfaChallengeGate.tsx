import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, ShieldCheck, LogOut } from 'lucide-react';

type VerifiedTotpFactor = { id: string; friendly_name?: string | null };

export const MfaChallengeGate = ({ children }: { children: ReactNode }) => {
  const { user, session } = useAuthContext();
  const [checking, setChecking] = useState(true);
  const [required, setRequired] = useState(false);
  const [factor, setFactor] = useState<VerifiedTotpFactor | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [inspectionFailed, setInspectionFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const inspectSession = async () => {
      if (!user || !session) {
        if (active) {
          setRequired(false);
          setFactor(null);
          setChallengeId(null);
          setChecking(false);
        }
        return;
      }

      setChecking(true);
      setError('');
      setInspectionFailed(false);
      try {
        const [{ data: assurance, error: assuranceError }, { data: factors, error: factorsError }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ]);
        if (assuranceError) throw assuranceError;
        if (factorsError) throw factorsError;
        if (!active) return;

        const verifiedTotp = (factors?.totp || []).find((item) => item.status === 'verified');
        const needsStepUp = Boolean(verifiedTotp && assurance?.nextLevel === 'aal2' && assurance?.currentLevel !== 'aal2');
        if (!needsStepUp || !verifiedTotp) {
          setRequired(false);
          setFactor(null);
          setChallengeId(null);
          return;
        }

        setRequired(true);
        setFactor({ id: verifiedTotp.id, friendly_name: verifiedTotp.friendly_name });
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: verifiedTotp.id });
        if (challengeError) throw challengeError;
        if (active) setChallengeId(challenge.id);
      } catch (err) {
        console.error('[MfaChallengeGate] Could not prepare MFA challenge:', err);
        if (active) {
          setInspectionFailed(true);
          setError('We could not verify your authenticator requirement. Refresh the page or sign in again.');
        }
      } finally {
        if (active) setChecking(false);
      }
    };

    void inspectSession();
    return () => { active = false; };
  }, [user?.id, session?.access_token]);

  const verify = async () => {
    if (!factor || !challengeId || !/^\d{6}$/.test(code)) return;
    setWorking(true);
    setError('');
    try {
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId,
        code,
      });
      if (verifyError) throw verifyError;
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (assurance?.currentLevel !== 'aal2') throw new Error('The session did not reach the required security level.');
      setRequired(false);
      setFactor(null);
      setChallengeId(null);
      setCode('');
    } catch (err) {
      console.error('[MfaChallengeGate] Verification failed:', err);
      setError(err instanceof Error ? err.message : 'That code was not accepted. Check your authenticator and try again.');
      // A challenge is single-use; request a fresh one after a failed verification.
      if (factor) {
        const { data: nextChallenge } = await supabase.auth.mfa.challenge({ factorId: factor.id });
        if (nextChallenge?.id) setChallengeId(nextChallenge.id);
      }
    } finally {
      setWorking(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  if (checking) {
    return <div className="min-h-screen flex items-center justify-center bg-background"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Checking account security…</div></div>;
  }

  if (inspectionFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-md">
          <CardHeader><CardTitle>Security check unavailable</CardTitle><CardDescription>NaijaLancers could not confirm your authenticator status, so this session cannot continue yet.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
            <Button className="w-full" onClick={() => window.location.reload()}>Retry security check</Button>
            <Button variant="ghost" className="w-full" onClick={signOut}><LogOut className="h-4 w-4 mr-2" />Sign out</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (required) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4 py-8">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" />Verify it's you</CardTitle>
            <CardDescription>Enter the six-digit code from your authenticator app to finish signing in to NaijaLancers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <div className="space-y-2">
              <Label htmlFor="signin-totp-code">Authenticator code</Label>
              <Input id="signin-totp-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" />
            </div>
            <Button className="w-full" onClick={verify} disabled={working || code.length !== 6 || !challengeId}>
              {working && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Verify and continue
            </Button>
            {!challengeId && <p className="text-xs text-muted-foreground">A secure challenge could not be prepared. Please retry.</p>}
            <Button variant="ghost" className="w-full" onClick={signOut}><LogOut className="h-4 w-4 mr-2" />Sign out</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};

export default MfaChallengeGate;
