import React, { useEffect, useState } from 'react';
import { Shield, Clock, Monitor, Smartphone, Tablet, LogOut, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';

interface LoginRecord {
  id: string;
  ip_address: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  login_method: string | null;
  created_at: string;
}

export const LoginHistoryCard: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [history, setHistory] = useState<LoginRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const fetchHistory = async () => {
    if (!user) {
      setHistory([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('login_history')
      .select('id, ip_address, device_type, browser, os, login_method, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error) {
      console.error('[LoginHistoryCard] Could not load login history:', error);
      toast({ title: 'Could not load login history', description: 'Please try again.', variant: 'destructive' });
    } else {
      setHistory(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchHistory();
  }, [user?.id]);

  const signOutAllDevices = async () => {
    if (!user || signingOut) return;
    const confirmed = window.confirm(
      'This will sign your account out on every device, including this one. You will need to sign in again. Continue?'
    );
    if (!confirmed) return;

    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'global' });
      if (error) throw error;
      toast({ title: 'All sessions signed out', description: 'Sign in again to continue using NaijaLancers.' });
      navigate('/auth', { replace: true });
    } catch (error) {
      console.error('[LoginHistoryCard] Global sign-out failed:', error);
      toast({
        title: 'Could not sign out all devices',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSigningOut(false);
    }
  };

  const DeviceIcon = ({ type }: { type: string | null }) => {
    if (type === 'mobile') return <Smartphone className="h-4 w-4 text-muted-foreground" />;
    if (type === 'tablet') return <Tablet className="h-4 w-4 text-muted-foreground" />;
    return <Monitor className="h-4 w-4 text-muted-foreground" />;
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return 'Unknown date';
    const now = new Date();
    const diffMs = Math.max(0, now.getTime() - d.getTime());
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Login History & Session Safety
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertDescription className="text-xs">
            This is a history of recorded sign-ins, not a live list of active sessions. You can revoke all sessions below; individual-session revocation is not currently available.
          </AlertDescription>
        </Alert>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-sm text-muted-foreground">Your 10 most recent recorded sign-ins.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void fetchHistory()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button type="button" variant="destructive" size="sm" onClick={signOutAllDevices} disabled={signingOut || !user}>
              <LogOut className="h-4 w-4 mr-2" />
              {signingOut ? 'Signing out…' : 'Sign out all devices'}
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="animate-pulse space-y-3">
            {[1, 2, 3].map(i => <div key={i} className="h-12 bg-muted rounded" />)}
          </div>
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No login history yet</p>
        ) : (
          <div className="space-y-2">
            {history.map((record, idx) => (
              <div key={record.id} className={`flex items-center gap-3 p-3 rounded-lg ${idx === 0 ? 'bg-primary/5 border border-primary/20' : 'bg-muted/30'}`}>
                <DeviceIcon type={record.device_type} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{record.browser || 'Unknown'} on {record.os || 'Unknown'}</p>
                  <p className="text-xs text-muted-foreground">
                    {record.ip_address ? `IP: ${record.ip_address.substring(0, 12)}***` : 'IP hidden'} • {record.login_method || 'email'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end">
                    <Clock className="h-3 w-3" />
                    {formatDate(record.created_at)}
                  </p>
                  {idx === 0 && <span className="text-[10px] text-primary font-medium">Latest sign-in</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default LoginHistoryCard;
