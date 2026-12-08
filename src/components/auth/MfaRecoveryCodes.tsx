import { useState } from 'react';
import { Copy, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const raw = [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');
  return raw.match(/.{1,4}/g)!.join('-');
}

async function hashCode(code: string) {
  const bytes = new TextEncoder().encode(code.toUpperCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const MfaRecoveryCodes = () => {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const generate = async () => {
    setWorking(true);
    setError('');
    setCodes(null);
    try {
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;
      if (assurance?.currentLevel !== 'aal2') {
        throw new Error('Verify your authenticator first, then generate recovery codes.');
      }
      const nextCodes = Array.from({ length: 10 }, makeRecoveryCode);
      const hashes = await Promise.all(nextCodes.map(hashCode));
      const { error: saveError } = await supabase.rpc('replace_mfa_recovery_codes' as any, {
        p_code_hashes: hashes,
      });
      if (saveError) throw saveError;
      setCodes(nextCodes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create recovery codes.');
    } finally {
      setWorking(false);
    }
  };

  const copyAll = async () => {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
    } catch {
      setError('Clipboard access was blocked. Select and copy the codes manually.');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" />Authenticator recovery codes</CardTitle>
        <CardDescription>Use one of these codes if you lose access to your authenticator app. Each code works once.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Alert><ShieldCheck className="h-4 w-4" /><AlertDescription>Codes are shown only once. Save them somewhere private and separate from your phone. Generating a new set invalidates every previous code.</AlertDescription></Alert>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {codes ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm">
              {codes.map((code) => <div key={code}>{code}</div>)}
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={copyAll}><Copy className="h-4 w-4 mr-2" />Copy all codes</Button>
            <p className="text-xs text-muted-foreground">Close this screen only after you have saved the codes. They cannot be displayed again.</p>
          </div>
        ) : (
          <Button type="button" variant="outline" onClick={generate} disabled={working}>
            {working ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <KeyRound className="h-4 w-4 mr-2" />}
            {working ? 'Generating…' : 'Generate / replace recovery codes'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};

export default MfaRecoveryCodes;
