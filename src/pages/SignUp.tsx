import React, { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Check, Circle, Eye, EyeOff, Lock, Mail, Sparkles, ShieldCheck, User } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import TurnstileCaptcha, { isTurnstileConfigured } from '@/components/auth/TurnstileCaptcha'

// The server (Supabase Auth) requires all of these. Keep in sync with Authentication > Password requirements.
const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: '6 or more characters', test: v => v.length >= 6 },
  { label: 'A lowercase letter (a-z)', test: v => /[a-z]/.test(v) },
  { label: 'A capital letter (A-Z)', test: v => /[A-Z]/.test(v) },
  { label: 'A number (0-9)', test: v => /[0-9]/.test(v) },
  { label: 'A symbol, like ! @ # $ %', test: v => /[^A-Za-z0-9]/.test(v) },
]

const friendlySignUpError = (message?: string) =>
  message && /Password should contain at least one character/i.test(message)
    ? 'Your password needs a lowercase letter, a capital letter, a number and a symbol (like ! or @). See the checklist under the password box.'
    : message

const SignUp = () => {
  const { user, loading: authLoading, signUp, signInWithGoogle } = useAuth()
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite')
  const partnerSlug = searchParams.get('partner') || (typeof window !== 'undefined' ? localStorage.getItem('nl_partner_slug') : null)
  const referralCode = searchParams.get('ref')?.trim().toUpperCase() || null

  const [formData, setFormData] = useState({ fullName: '', email: '', password: '', confirmPassword: '' })
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetKey, setCaptchaResetKey] = useState(0)

  useEffect(() => {
    if (referralCode && referralCode.length <= 20) {
      localStorage.setItem('nl_pending_referral_code', referralCode)
    }
  }, [referralCode])

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  if (user) return <Navigate to="/home" replace />

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target
    setFormData(previous => ({ ...previous, [name]: value }))
  }

  const getConsent = () => ({
    acceptedTermsAt: new Date().toISOString(),
    termsVersion: '2026-11-28',
    privacyVersion: '2026-11-28',
    telegramNotifications: false,
    marketingUpdates: false,
  })

  const handleEmailSignUp = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')

    if (formData.password !== formData.confirmPassword) {
      setError('Your passwords do not match.')
      return
    }
    if (!acceptTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.')
      return
    }

    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security check before creating your account.')
      return
    }

    setIsLoading(true)
    const consent = getConsent()
    try {
      localStorage.setItem('nl_pending_signup_consent', JSON.stringify({
        acceptedAt: consent.acceptedTermsAt,
        termsVersion: consent.termsVersion,
        privacyVersion: consent.privacyVersion,
        telegramNotifications: false,
        marketingUpdates: false,
      }))
      if (partnerSlug) localStorage.setItem('nl_partner_slug', partnerSlug)
      if (referralCode && referralCode.length <= 20) localStorage.setItem('nl_pending_referral_code', referralCode)
      if (inviteToken) localStorage.setItem('nl_pending_admin_invitation', inviteToken)

      const result = await signUp(
        formData.email.trim(),
        formData.password,
        formData.fullName.trim(),
        partnerSlug,
        consent,
        captchaToken || undefined,
      )
      if (result?.error) {
        setError(friendlySignUpError(result.error.message) || 'We could not create your account. Please try again.')
      }
    } catch (signupError: any) {
      console.error('[SignUp] Email registration failed:', signupError)
      setError(friendlySignUpError(signupError?.message) || 'We could not complete registration. Please try again.')
    } finally {
      setIsLoading(false)
      setCaptchaToken('')
      setCaptchaResetKey(value => value + 1)
    }
  }

  const handleGoogleSignUp = async () => {
    if (!acceptTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.')
      return
    }
    setError('')
    setIsLoading(true)
    const consent = getConsent()
    localStorage.setItem('nl_pending_signup_consent', JSON.stringify({
      acceptedAt: consent.acceptedTermsAt,
      termsVersion: consent.termsVersion,
      privacyVersion: consent.privacyVersion,
      telegramNotifications: false,
      marketingUpdates: false,
    }))
    if (partnerSlug) localStorage.setItem('nl_partner_slug', partnerSlug)
    if (referralCode && referralCode.length <= 20) localStorage.setItem('nl_pending_referral_code', referralCode)
    if (inviteToken) localStorage.setItem('nl_pending_admin_invitation', inviteToken)

    const { error: oauthError } = await signInWithGoogle()
    if (oauthError) {
      localStorage.removeItem('nl_pending_signup_consent')
      localStorage.removeItem('nl_pending_admin_invitation')
      setError(oauthError.message || 'Google sign-up could not be started. Please try again.')
      setIsLoading(false)
    }
    // On success, OAuth navigates away to Google. Keep the loading state.
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/5 flex flex-col">
      <Helmet><meta name="robots" content="noindex,follow" /></Helmet>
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
              Create your free account to find work or hire skilled people.
            </p>
          </div>

          <section className="bg-card border border-border rounded-2xl p-8 shadow-lg space-y-5">
            {inviteToken && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-center text-text-secondary">
                You have an invitation. Use the email address that received the invitation.
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3">
                <p className="text-sm text-destructive text-center">{error}</p>
              </div>
            )}

            <form onSubmit={handleEmailSignUp} className="space-y-4">
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium mb-2 text-text-primary">Full name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input id="fullName" name="fullName" type="text" autoComplete="name" value={formData.fullName}
                    onChange={handleInputChange} placeholder="Your full name"
                    className="w-full pl-10 pr-4 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary" required />
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium mb-2 text-text-primary">Email address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input id="email" name="email" type="email" inputMode="email" autoComplete="email" value={formData.email}
                    onChange={handleInputChange} placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary" required />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium mb-2 text-text-primary">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                    minLength={6} value={formData.password} onChange={handleInputChange} placeholder="Create a password"
                    className="w-full pl-10 pr-12 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary" required />
                  <button type="button" onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary">
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1" aria-label="Password rules">
                  {PASSWORD_RULES.map(rule => {
                    const ok = rule.test(formData.password)
                    return (
                      <li key={rule.label} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-green-600' : 'text-text-secondary'}`}>
                        {ok ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                        {rule.label}
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium mb-2 text-text-primary">Confirm password</label>
                <input id="confirmPassword" name="confirmPassword" type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password" minLength={6} value={formData.confirmPassword}
                  onChange={handleInputChange} placeholder="Enter your password again"
                  className="w-full px-4 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary" required />
              </div>

              <label className="flex items-start gap-3 text-sm text-text-secondary cursor-pointer">
                <input type="checkbox" checked={acceptTerms} onChange={event => setAcceptTerms(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-primary" />
                <span>I agree to the <Link to="/terms" className="text-primary hover:underline" target="_blank">Terms & Conditions</Link> and <Link to="/privacy" className="text-primary hover:underline" target="_blank">Privacy Policy</Link>.</span>
              </label>

              {isTurnstileConfigured && <TurnstileCaptcha key={captchaResetKey} onVerify={setCaptchaToken} />}

              <BrandButton type="submit" className="w-full py-6 text-base font-semibold" disabled={isLoading || (isTurnstileConfigured && !captchaToken)}>
                {isLoading ? 'Creating account...' : 'Create account with email'}
              </BrandButton>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border" /></div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-3 text-text-secondary font-medium">or</span>
              </div>
            </div>

            <div className="space-y-3">
              <BrandButton variant="secondary" className="w-full py-3" onClick={handleGoogleSignUp} disabled={isLoading}>
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A11.96 11.96 0 0 0 1 12c0 1.76.38 3.43 1.18 4.93l3.66-2.84z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </BrandButton>
              <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Your account is protected by secure authentication.
              </p>
            </div>
          </section>

          <div className="mt-8 text-center">
            <p className="text-text-secondary text-sm">
              Already have an account?{' '}
              <Link to="/login" className="text-primary hover:text-primary/80 font-semibold transition-colors">Log In</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}

export default SignUp
