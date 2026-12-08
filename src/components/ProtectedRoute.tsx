import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthContext } from '@/contexts/AuthContext'
import { detectMiniPaySync } from '@/lib/minipay'
import { emergencyHeal } from '@/utils/cacheHealer'
import { RefreshCw, WifiOff, Loader2, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/integrations/supabase/client'
import { getFactorRequiringChallenge } from '@/lib/mfa'

const isMiniPayEnv = detectMiniPaySync().isMiniPay

interface ProtectedRouteProps {
  children: React.ReactNode
  redirectTo?: string
}

/**
 * ProtectedRoute - Uses centralized AuthContext (NOT useAuth hook)
 * 
 * CRITICAL FIX: Now shows recovery UI if auth loading times out,
 * instead of showing "Loading..." forever. Users can retry auth
 * or clear cache to recover.
 */
export const ProtectedRoute = ({ 
  children, 
  redirectTo = '/login'
}: ProtectedRouteProps) => {
  const { user, session, loading, authTimedOut, retryAuth } = useAuthContext()
  const [mfaState, setMfaState] = useState<'checking' | 'clear' | 'required' | 'error'>('checking')
  const [mfaRetryCount, setMfaRetryCount] = useState(0)

  useEffect(() => {
    if (loading || !user || !session) return

    let active = true
    setMfaState('checking')

    const checkMfa = async () => {
      try {
        const [assuranceResult, factorsResult] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ])
        if (assuranceResult.error) throw assuranceResult.error
        if (factorsResult.error) throw factorsResult.error
        if (!active) return

        setMfaState(getFactorRequiringChallenge(assuranceResult.data, factorsResult.data) ? 'required' : 'clear')
      } catch {
        if (active) setMfaState('error')
      }
    }

    void checkMfa()
    return () => { active = false }
  }, [loading, user?.id, session?.access_token, mfaRetryCount])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className={`animate-spin rounded-full ${isMiniPayEnv ? 'h-6 w-6' : 'h-8 w-8'} border-b-2 border-primary mx-auto mb-4`}></div>
          {!isMiniPayEnv && <p className="text-muted-foreground">Loading...</p>}
        </div>
      </div>
    )
  }

  // Auth timed out - show recovery UI instead of redirecting to login
  if (authTimedOut && !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center max-w-sm space-y-4">
          <div className="mx-auto w-14 h-14 bg-muted rounded-full flex items-center justify-center">
            <WifiOff className="h-7 w-7 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold">Connection Issue</h2>
          <p className="text-sm text-muted-foreground">
            We couldn't verify your login. This usually happens due to a slow connection or a stale cache.
          </p>
          <div className="space-y-2">
            <Button onClick={retryAuth} className="w-full" size="lg">
              <RefreshCw className="h-4 w-4 mr-2" />
              Try Again
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                try {
                  // Only clear auth-related storage, not everything
                  sessionStorage.removeItem('appMounted')
                  sessionStorage.removeItem('lastRoute')
                } catch { /* Storage may be unavailable in private browsing. */ }
                window.location.href = '/login'
              }}
            >
              Go to Login
            </Button>
            <Button
              variant="ghost"
              className="w-full text-xs text-muted-foreground"
              onClick={async () => {
                await emergencyHeal()
              }}
            >
              Clear cache & refresh
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!user && !session) {
    return <Navigate to={redirectTo} replace />
  }

  if (mfaState === 'required') {
    return <Navigate to="/login" replace />
  }

  if (mfaState === 'checking') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />Checking account security…
        </div>
      </div>
    )
  }

  if (mfaState === 'error') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-4 text-center">
          <h2 className="text-lg font-semibold">Security check unavailable</h2>
          <p className="text-sm text-muted-foreground">We couldn’t confirm your authenticator status. Try again, or sign out and log in again.</p>
          <Button className="w-full" onClick={() => setMfaRetryCount((count) => count + 1)}>
            <RefreshCw className="mr-2 h-4 w-4" />Try again
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => { void supabase.auth.signOut() }}>
            <LogOut className="mr-2 h-4 w-4" />Sign out
          </Button>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
