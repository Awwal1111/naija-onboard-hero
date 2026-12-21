import { useCallback } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useNavigate } from 'react-router-dom'
import { useToast } from '@/hooks/use-toast'
import { useAuthContext } from '@/contexts/AuthContext'
import { useLoginLogger } from '@/hooks/useLoginLogger'
import { throttleCheck, throttleRecord, throttleReset, formatWait } from '@/lib/authThrottle'
import { checkPwnedPassword } from '@/lib/pwnedPassword'


/**
 * useAuth - provides auth state from the centralized AuthProvider
 * plus action methods (signIn, signUp, signOut, etc.)
 *
 * CRITICAL: Auth state (user, session, loading) comes from AuthContext
 * which has exactly ONE onAuthStateChange subscription for the entire app.
 * This prevents the 14+ duplicate INITIAL_SESSION events that were causing
 * infinite loading and navigation conflicts on refresh.
 */
export const useAuth = () => {
  const { user, session, loading } = useAuthContext()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { logLogin, resetLogger } = useLoginLogger()

  const authPaths = ['/login', '/signup', '/forgot-password', '/reset-password']

  const checkProfileAndRedirect = useCallback(async (authUser: any, isSignup: boolean = false) => {
    try {
      await new Promise(resolve => setTimeout(resolve, 500))

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, profession, country_code, state_name, user_mode, onboarding_completed, created_at')
        .eq('user_id', authUser.id)
        .maybeSingle()

      if (!profile) {
        navigate('/onboarding')
        return
      }

      const country = String(profile.country_code || '').trim().toLowerCase()
      const isNigeria = country === 'nigeria' || country === 'ng' || country === 'nga'
      const mode = String(profile.user_mode || '').trim().toLowerCase()
      const hasRole = ['freelancer', 'client', 'both'].includes(mode)
      const needsProfession = mode === 'freelancer' || mode === 'both'
      const createdAt = profile.created_at ? new Date(profile.created_at).getTime() : 0
      const isRecentSignup = createdAt > 0 && Date.now() - createdAt < 14 * 24 * 60 * 60 * 1000

      // Recent signups must complete the current onboarding flow. Older accounts
      // predate these fields, so validate what they have without forcing them to
      // backfill country or the onboarding flag. LGA is never required.
      const isOnboardingComplete = Boolean(
        profile.full_name?.trim() &&
        hasRole &&
        (!needsProfession || profile.profession?.trim()) &&
        (!country || !isNigeria || profile.state_name?.trim()) &&
        (!isRecentSignup || (profile.onboarding_completed === true && country))
      )

      if (isSignup) {
        navigate(isOnboardingComplete ? '/home' : '/onboarding')
        return
      }

      navigate(isOnboardingComplete ? '/home' : '/onboarding')
    } catch (error) {
      console.error('Error checking profile:', error)
      navigate('/onboarding')
    }
  }, [navigate])

  // Handle initial redirect when user lands on auth pages while logged in
  const handleInitialRedirect = useCallback(() => {
    if (!user) return
    const currentPath = window.location.pathname
    // AuthRedirectHandler already runs this once per page load. Do not also gate it on a
    // per-tab flag: a flag left over from an earlier login would stop a later Google
    // sign-in from ever leaving the front page.
    if (currentPath === '/' || currentPath === '/index' || currentPath === '/index.html' || authPaths.includes(currentPath)) {
      checkProfileAndRedirect(user)
    }
  }, [user, checkProfileAndRedirect])

  // Screen passwords locally using HIBP's k-anonymity range API.
  // The password itself and the full hash are never sent to the service.
  const validatePasswordAgainstBreaches = useCallback(async (password: string) => {
    const result = await checkPwnedPassword(password)
    if (result.status === 'compromised') {
      const error = { message: 'This password has appeared in known data breaches. Please choose a different password.' }
      toast({
        title: 'Choose a safer password',
        description: 'This password has been exposed in previous data breaches. Please use a new, unique password.',
        variant: 'destructive',
      })
      return { error }
    }
    if (result.status === 'unavailable') {
      const error = { message: 'We could not verify this password securely. Please try again shortly.' }
      toast({
        title: 'Password security check unavailable',
        description: 'We could not complete the breach check. Your password has not been submitted; please try again.',
        variant: 'destructive',
      })
      return { error }
    }
    return { error: null }
  }, [toast])

  const signUp = useCallback(async (email: string, password: string, fullName?: string, partnerSlug?: string | null, consent?: { acceptedTermsAt: string; termsVersion: string; privacyVersion: string; telegramNotifications: boolean; marketingUpdates: boolean }, captchaToken?: string) => {
    if (!email || !email.trim()) {
      const error = { message: "Email is required" }
      toast({ title: "Sign up failed", description: "Email is required", variant: "destructive" })
      return { error }
    }

    if (!password || password.length < 6) {
      const error = { message: "Password must be at least 6 characters" }
      toast({ title: "Sign up failed", description: "Password must be at least 6 characters", variant: "destructive" })
      return { error }
    }

    // Check the local signup throttle before making any external breach-check request.
    const signupLock = throttleCheck('signup', email)
    if (signupLock > 0) {
      const error = { message: "Too many sign-up attempts" }
      toast({
        title: "Please slow down",
        description: `Too many sign-up attempts from this device. Try again in ${formatWait(signupLock)}.`,
        variant: "destructive",
      })
      return { error }
    }

    const passwordCheck = await validatePasswordAgainstBreaches(password)
    if (passwordCheck.error) return passwordCheck

    try {
      const { error, data } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName || '', ...(partnerSlug ? { partner_slug: partnerSlug } : {}), ...(consent ? { accepted_terms_at: consent.acceptedTermsAt, terms_version: consent.termsVersion, privacy_version: consent.privacyVersion, telegram_notifications_opt_in: consent.telegramNotifications, marketing_updates_opt_in: consent.marketingUpdates } : {}) }, ...(captchaToken ? { captchaToken } : {}) }
      })

      if (error) {
        throttleRecord('signup', email)
        toast({ title: "Sign up failed", description: error.message, variant: "destructive" })
        return { error }
      }

      // A successful registration must not consume the failed-attempt allowance.
      throttleReset('signup', email)

      if (data.user && !data.session) {
        // Email confirmation is enabled: do not immediately attempt password sign-in.
        // That always fails with "Email not confirmed" and incorrectly reports signup as failed.
        toast({
          title: "Check your email",
          description: `We sent a confirmation link to ${email.trim()}. Confirm your email, then log in.`,
        })
        return { error: null, needsEmailConfirmation: true }
      }

      toast({ title: "Account created", description: "Welcome! Your account has been created successfully." })
      if (data.user) {
        setTimeout(() => checkProfileAndRedirect(data.user, true), 100)
      }
      return { error: null }
    } catch (err: any) {
      throttleRecord('signup', email)
      const error = { message: err.message || "An unexpected error occurred" }
      toast({ title: "Sign up failed", description: error.message, variant: "destructive" })
      return { error }
    }
  }, [checkProfileAndRedirect, toast, validatePasswordAgainstBreaches])

  const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
    if (!email || !email.trim()) {
      const error = { message: "Email is required" }
      toast({ title: "Login failed", description: "Please enter your email address", variant: "destructive" })
      return { error }
    }
    if (!password) {
      const error = { message: "Password is required" }
      toast({ title: "Login failed", description: "Please enter your password", variant: "destructive" })
      return { error }
    }

    const locked = throttleCheck('login', email)
    if (locked > 0) {
      const error = { message: "Too many attempts" }
      toast({
        title: "Too many login attempts",
        description: `For your security, sign-in is paused for ${formatWait(locked)}. You can reset your password instead.`,
        variant: "destructive",
      })
      return { error }
    }

    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, ...(captchaToken ? { options: { captchaToken } } : {}) })

    if (error) {
      throttleRecord('login', email)
      let errorMessage = error.message
      if (error.message.includes('Invalid login credentials')) {
        errorMessage = "The email or password you entered is incorrect. Please check and try again."
      } else if (error.message.includes('Email not confirmed')) {
        errorMessage = "Please check your email and click the confirmation link before signing in."
      }
      toast({ title: "Login failed", description: errorMessage, variant: "destructive" })
    } else {
      throttleReset('login', email)
      toast({ title: "Welcome back!", description: "You've been signed in successfully." })
      // Fire and forget - non-blocking
      logLogin('email')
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          // Explicit navigation after login (don't rely solely on React re-render)
          setTimeout(() => checkProfileAndRedirect(data.user), 100)
        }
      })
    }
    return { error }

  }, [logLogin, toast, checkProfileAndRedirect])

  const signInWithGoogle = useCallback(async (redirectTo?: string) => {
    const hostname = window.location.hostname.toLowerCase()
    const isProductionDomain = hostname === 'naijalancers.name.ng' || hostname === 'www.naijalancers.name.ng'
    const primaryOrigin = 'https://naijalancers.name.ng'

    // OAuth's PKCE verifier is stored against the origin that starts sign-in.
    // Keep the apex domain canonical so the verifier and callback share one origin.
    // Move www visitors to the apex domain before creating that verifier, then
    // automatically resume the Google flow there (see Login).
    if (isProductionDomain && hostname !== 'naijalancers.name.ng') {
      window.location.replace(primaryOrigin + '/login?startGoogle=1')
      return { error: null, redirectingToCanonicalDomain: true }
    }

    const origin = isProductionDomain ? primaryOrigin : window.location.origin
    const requestedPath = redirectTo ? new URL(redirectTo, origin).pathname : '/'
    const redirectUrl = origin + requestedPath

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl }
    })
    if (error) {
      toast({ title: "Google sign in failed", description: error.message, variant: "destructive" })
    }
    return { error }
  }, [toast])

  const resetPassword = useCallback(async (email: string, captchaToken?: string) => {
    const redirectUrl = window.location.hostname === 'localhost'
      ? `${window.location.origin}/reset-password`
      : `${window.location.protocol}//${window.location.host}/reset-password`

    const locked = throttleCheck('reset', email)
    if (locked > 0) {
      // Generic response — never reveal whether the address exists.
      toast({
        title: "Check your email",
        description: `If an account exists for that address, a reset link is on its way. You can request another in ${formatWait(locked)}.`,
      })
      return { error: null }
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl, ...(captchaToken ? { captchaToken } : {}) })
    throttleRecord('reset', email)

    // Always show the same message so the form cannot be used to discover
    // which email addresses are registered.
    toast({
      title: "Check your email",
      description: "If an account exists for that address, we've sent a password reset link.",
    })
    if (error) console.warn('[auth] reset request issue')
    return { error: null }
  }, [toast])


  const updatePassword = useCallback(async (password: string) => {
    const passwordCheck = await validatePasswordAgainstBreaches(password)
    if (passwordCheck.error) return passwordCheck

    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      toast({ title: "Password update failed", description: error.message, variant: "destructive" })
    } else {
      toast({ title: "Password updated", description: "Your password has been successfully updated." })
      navigate('/home')
    }
    return { error }
  }, [toast, navigate, validatePasswordAgainstBreaches])

  const signOut = useCallback(async () => {
    resetLogger()
    const { error } = await supabase.auth.signOut()
    if (error) {
      toast({ title: "Sign out failed", description: error.message, variant: "destructive" })
    } else {
      toast({ title: "Signed out", description: "You have been successfully signed out." })
      navigate('/login')
    }
    return { error }
  }, [toast, navigate])

  return {
    user,
    session,
    loading,
    signUp,
    signIn,
    signInWithGoogle,
    signOut,
    resetPassword,
    updatePassword,
    handleInitialRedirect,
  }
}
