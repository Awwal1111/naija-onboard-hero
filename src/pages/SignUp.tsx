import React, { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { Checkbox } from '@/components/ui/checkbox'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Sparkles, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'

const SignUp = () => {
  const { user, loading: authLoading, signInWithGoogle } = useAuth()
  const { toast } = useToast()
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite')
  const partnerSlug = searchParams.get('partner') || (typeof window !== 'undefined' ? localStorage.getItem('nl_partner_slug') : null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const invitationHandled = useRef(false)

  // Google OAuth returns to this page so invitation links can be accepted
  // only after Supabase has established the authenticated Google session.
  useEffect(() => {
    if (!user || !inviteToken || invitationHandled.current) return
    invitationHandled.current = true
    supabase.rpc('accept_admin_invitation', { p_token: inviteToken })
      .then(({ data, error }) => {
        if (error || !data?.success) {
          toast({
            title: 'Invitation could not be accepted',
            description: data?.error || error?.message || 'Please contact the person who invited you.',
            variant: 'destructive'
          })
          return
        }
        toast({ title: 'Invitation accepted', description: `You have been assigned the ${data.role} role.` })
      })
      .catch((error) => {
        console.error('[SignUp] Invitation acceptance failed:', error)
        toast({ title: 'Invitation could not be accepted', description: 'Please contact the person who invited you.', variant: 'destructive' })
      })
  }, [user, inviteToken, toast])

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  if (user) return <Navigate to="/main-feed" replace />

  const handleGoogleSignUp = async () => {
    if (!acceptedTerms) {
      toast({
        title: 'Please accept the terms',
        description: 'You must agree to the Terms & Conditions and Privacy Policy before creating an account.',
        variant: 'destructive'
      })
      return
    }

    setIsLoading(true)
    localStorage.setItem('nl_pending_signup_consent', JSON.stringify({
      acceptedAt: new Date().toISOString(),
      termsVersion: '2026-11-28',
      privacyVersion: '2026-11-28',
      telegramNotifications: false,
      marketingUpdates: false
    }))
    if (partnerSlug) localStorage.setItem('nl_partner_slug', partnerSlug)

    const redirectUrl = `${window.location.origin}/signup${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ''}`
    const { error } = await signInWithGoogle(redirectUrl)
    if (error) {
      localStorage.removeItem('nl_pending_signup_consent')
      setIsLoading(false)
    }
    // On success, OAuth navigates away to Google. Do not reset the loading state.
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/5 flex flex-col">
      <nav className="flex items-center justify-between p-6">
        <Link to="/" className="transition-transform hover:scale-105">
          <Logo />
        </Link>
      </nav>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="text-center mb-8 space-y-3">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Sparkles className="h-6 w-6 text-primary" />
              <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                Join NaijaLancers
              </h1>
            </div>
            <p className="text-text-secondary text-sm">
              One secure step to find work or hire skilled people.
            </p>
          </div>

          <section className="bg-card border border-border rounded-2xl p-8 shadow-lg space-y-6">
            {inviteToken && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-center text-text-secondary">
                You have an invitation. Continue with the Google account linked to your invited email address.
              </div>
            )}

            <div className="flex items-center justify-center gap-2 text-sm text-text-secondary">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <span>Secure sign-up with your Google account</span>
            </div>

            <div className="rounded-lg border border-border p-4">
              <Checkbox
                id="terms"
                checked={acceptedTerms}
                onCheckedChange={(checked) => setAcceptedTerms(!!checked)}
              />
              <label htmlFor="terms" className="ml-3 inline text-sm text-text-secondary leading-relaxed">
                I agree to the{' '}
                <Link to="/terms-conditions" className="text-primary underline font-medium">Terms & Conditions</Link>
                {' '}and{' '}
                <Link to="/privacy-policy" className="text-primary underline font-medium">Privacy Policy</Link>.
              </label>
            </div>

            <BrandButton
              className="w-full py-6 text-base font-semibold"
              onClick={handleGoogleSignUp}
              disabled={isLoading || !acceptedTerms}
              type="button"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin">⚪</span>
                  Connecting to Google...
                </span>
              ) : (
                <>
                  <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Continue with Google
                </>
              )}
            </BrandButton>

            <p className="text-xs text-center text-muted-foreground">
              No password or email confirmation form needed. Google securely verifies the account.
            </p>
          </section>

          <div className="mt-8 text-center">
            <p className="text-text-secondary text-sm">
              Already have an account?{' '}
              <Link to="/login" className="text-primary hover:text-primary/80 font-semibold transition-colors">
                Log In
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}

export default SignUp
