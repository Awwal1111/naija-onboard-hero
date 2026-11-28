import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams, useLocation, Navigate } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { Checkbox } from '@/components/ui/checkbox'
import { Logo } from '@/components/ui/logo'
import { BrandButton } from '@/components/ui/brand-button'
import { Eye, EyeOff, User, Mail, Lock, Sparkles } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'
import { useMiniPayContext } from '@/components/MiniPayAuthWrapper'

const SignUp = () => {
  // ALL HOOKS MUST BE AT THE TOP - before any conditional returns
  const { isMiniPay, walletAddress, isConnecting } = useMiniPayContext()
  const { user, loading: authLoading, signUp, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite')
  const partnerSlug = searchParams.get('partner') || (typeof window !== 'undefined' ? localStorage.getItem('nl_partner_slug') : null)
  
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    acceptedTerms: false,
    telegramNotifications: false,
    marketingUpdates: false
  })
  const [invitationRole, setInvitationRole] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [emailConfirmationSent, setEmailConfirmationSent] = useState(false)

  useEffect(() => {
    if (inviteToken) {
      // Verify invitation and pre-fill email
      supabase
        .from('admin_invitations')
        .select('email, role, status, expires_at')
        .eq('invitation_token', inviteToken)
        .single()
        .then(({ data, error }) => {
          if (error || !data) {
            toast({
              title: "Invalid Invitation",
              description: "This invitation link is invalid or has expired",
              variant: "destructive"
            })
            return
          }

          if (data.status !== 'pending') {
            toast({
              title: "Invitation Already Used",
              description: "This invitation has already been accepted",
              variant: "destructive"
            })
            return
          }

          if (new Date(data.expires_at) < new Date()) {
            toast({
              title: "Invitation Expired",
              description: "This invitation has expired",
              variant: "destructive"
            })
            return
          }

          setFormData(prev => ({ ...prev, email: data.email }))
          setInvitationRole(data.role)
          toast({
            title: "Invitation Found",
            description: `You've been invited as ${data.role}. Please complete your registration.`,
          })
        })
    }
  }, [inviteToken, toast])


  // CONDITIONAL RETURNS AFTER ALL HOOKS
  // Show loading spinner while determining auth state to prevent flickering
  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }
  
  // If user is already authenticated, redirect to feed
  if (user) {
    return <Navigate to="/main-feed" replace />
  }
  

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.acceptedTerms) {
      toast({
        title: "Terms Required",
        description: "Please accept the Terms & Conditions to continue",
        variant: "destructive"
      })
      return
    }
    
    if (!formData.fullName.trim()) {
      toast({ title: "Name required", description: "Please enter your full name.", variant: "destructive" })
      return
    }

    if (!formData.email.trim()) {
      toast({ title: "Email required", description: "Please enter a valid email address.", variant: "destructive" })
      return
    }

    if (formData.password.length < 8) {
      toast({
        title: "Password too short",
        description: "Use at least 8 characters for your password.",
        variant: "destructive"
      })
      return
    }

    setIsLoading(true)
    
    const signupResult = await signUp(
      formData.email || '',
      formData.password || '',
      formData.fullName || 'User',
      partnerSlug,
      {
        acceptedTermsAt: new Date().toISOString(),
        termsVersion: '2026-11-26',
        privacyVersion: '2026-11-26',
        telegramNotifications: formData.telegramNotifications,
        marketingUpdates: formData.marketingUpdates
      }
    )
    const { error } = signupResult

    if ('needsEmailConfirmation' in signupResult && signupResult.needsEmailConfirmation) {
      setEmailConfirmationSent(true)
      setIsLoading(false)
      return
    }

    if (!error && inviteToken) {
      // Accept invitation after successful signup
      try {
        const { data, error: inviteError } = await supabase.rpc('accept_admin_invitation', {
          p_token: inviteToken
        }) as { data: any; error: any }

        if (inviteError || !data?.success) {
          toast({
            title: "Invitation Error",
            description: data?.error || "Failed to accept invitation",
            variant: "destructive"
          })
        } else {
          toast({
            title: "Role Assigned",
            description: `You've been assigned the ${data.role} role`,
          })
        }
      } catch (error: any) {
        console.error('Error accepting invitation:', error)
      }
    }
    
    setIsLoading(false)
    
    if (!error) {
      if (partnerSlug) localStorage.removeItem('nl_partner_slug')
      navigate('/onboarding')
    }
  }

  const handleResendConfirmation = async () => {
    setIsLoading(true)
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: formData.email.trim(),
    })
    setIsLoading(false)
    if (error) {
      toast({ title: "Couldn't resend the email", description: error.message, variant: "destructive" })
      return
    }
    toast({ title: "Confirmation email sent", description: "Check your inbox and spam folder." })
  }

  const handleGoogleSignUp = async () => {
    if (!formData.acceptedTerms) {
      toast({ title: 'Terms Required', description: 'Please accept the Terms & Conditions and Privacy Policy before continuing.', variant: 'destructive' })
      return
    }
    setIsLoading(true)
    localStorage.setItem('nl_pending_signup_consent', JSON.stringify({
      acceptedAt: new Date().toISOString(), termsVersion: '2026-11-26', privacyVersion: '2026-11-26',
      telegramNotifications: formData.telegramNotifications, marketingUpdates: formData.marketingUpdates
    }))
    const { error } = await signInWithGoogle()
    if (error) localStorage.removeItem('nl_pending_signup_consent')
    setIsLoading(false)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/5 flex flex-col">
      {/* Navigation */}
      <nav className="flex items-center justify-between p-6">
        <Link to="/" className="transition-transform hover:scale-105">
          <Logo />
        </Link>
      </nav>

      {/* Sign Up Form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {/* Header */}
          <div className="text-center mb-8 space-y-3">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Sparkles className="h-6 w-6 text-primary animate-pulse" />
              <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                Join NaijaLancers
              </h1>
            </div>
            <p className="text-text-secondary text-sm">
              Find work or hire skilled people. It's free to join.
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-card border border-border rounded-2xl p-8 shadow-lg">
            {emailConfirmationSent ? (
              <div className="space-y-4 text-center py-4">
                <Mail className="h-10 w-10 text-primary mx-auto" />
                <h2 className="text-xl font-semibold text-text-primary">Check your email</h2>
                <p className="text-sm text-text-secondary">
                  We sent a confirmation link to <strong>{formData.email}</strong>. Open it to activate your account, then log in.
                </p>
                <BrandButton className="w-full" onClick={handleResendConfirmation} disabled={isLoading} type="button">
                  {isLoading ? "Sending..." : "Resend confirmation email"}
                </BrandButton>
                <p className="text-sm text-text-secondary">
                  Already confirmed? <Link to="/login" className="text-primary font-semibold underline">Log in</Link>
                </p>
              </div>
            ) : (
              <>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium mb-2 text-text-primary">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input
                    id="fullName"
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    placeholder="John Doe"
                    className="w-full pl-10 pr-4 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium mb-2 text-text-primary">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input
                    id="email"
                    type="email"
                    name="email"
                    autoComplete="username"
                    inputMode="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                    disabled={!!inviteToken}
                  />

                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm font-medium text-text-primary">
                    Password
                  </label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-text-secondary" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="At least 8 characters"
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full pl-10 pr-12 py-3 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Use 8 or more characters. You can show your password to check it.</p>
              </div>

              {/* Terms & Conditions Checkbox */}
              <div className="flex items-start gap-3 p-4 bg-accent/30 rounded-lg border border-border/50">
                <Checkbox 
                  id="terms"
                  checked={formData.acceptedTerms}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, acceptedTerms: !!checked }))}
                  className="mt-1"
                />
                <label htmlFor="terms" className="text-sm text-text-secondary leading-relaxed">
                  I agree to the{' '}
                  <Link to="/terms-conditions" className="text-primary hover:text-primary/80 underline font-medium">
                    Terms & Conditions
                  </Link>
                  {' '}and{' '}
                  <Link to="/privacy-policy" className="text-primary hover:text-primary/80 underline font-medium">
                    Privacy Policy
                  </Link>
                </label>
              </div>

              <details className="rounded-lg border border-border px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-text-secondary">Optional notification preferences</summary>
                <div className="mt-3 space-y-3">
                  <label className="flex items-start gap-3 text-sm text-text-secondary">
                    <Checkbox checked={formData.telegramNotifications} onCheckedChange={(checked) => setFormData(prev => ({ ...prev, telegramNotifications: !!checked }))} className="mt-1" />
                    <span><strong className="text-text-primary">Telegram notifications</strong><br />Receive account, order, message and payment alerts after connecting the NaijaLancers bot. You can change this anytime in Settings.</span>
                  </label>
                  <label className="flex items-start gap-3 text-sm text-text-secondary">
                    <Checkbox checked={formData.marketingUpdates} onCheckedChange={(checked) => setFormData(prev => ({ ...prev, marketingUpdates: !!checked }))} className="mt-1" />
                    <span><strong className="text-text-primary">Product news and offers</strong><br />Receive occasional announcements. You can unsubscribe anytime.</span>
                  </label>
                </div>
              </details>

              <BrandButton 
                type="submit" 
                className="w-full py-6 text-base font-semibold" 
                disabled={isLoading || !formData.acceptedTerms}
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="animate-spin">⚪</span>
                    Creating Account...
                  </span>
                ) : (
                  'Create Account'
                )}
              </BrandButton>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-3 text-text-secondary font-medium">or continue with</span>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-center text-muted-foreground">After creating your account, you can connect Telegram from Settings → Alerts.</p>
              
              <BrandButton 
                variant="secondary" 
                className="w-full py-3" 
                onClick={handleGoogleSignUp}
                disabled={isLoading || !formData.acceptedTerms}
                type="button"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </BrandButton>
            </div>
              </>
            )}
          </div>

          {/* Login Link */}
          <div className="mt-8 text-center">
            <p className="text-text-secondary text-sm">
              Already have an account?{' '}
              <Link 
                to="/login" 
                className="text-primary hover:text-primary/80 font-semibold transition-colors"
              >
                Log In
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SignUp