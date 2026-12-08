import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'

/**
 * Owns profile-aware redirects for authenticated users on public entry pages.
 * Login handles its own MFA check so it can keep the challenge on the login screen.
 */
const AuthRedirectHandler = () => {
  const { user, loading, handleInitialRedirect } = useAuth()
  const location = useLocation()
  const lastRedirectPath = useRef<string | null>(null)

  useEffect(() => {
    const eligiblePath = ['/', '/index', '/index.html', '/signup', '/forgot-password', '/reset-password']
    if (!eligiblePath.includes(location.pathname)) {
      lastRedirectPath.current = null
      return
    }
    if (loading || !user || lastRedirectPath.current === location.pathname) return

    lastRedirectPath.current = location.pathname
    handleInitialRedirect()
  }, [user, loading, location.pathname, handleInitialRedirect])

  return null
}

export default AuthRedirectHandler
