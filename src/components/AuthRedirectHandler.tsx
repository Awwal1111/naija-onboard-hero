import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'

/**
 * Owns the single profile-aware redirect for authenticated users who arrive
 * at a public entry or auth page. This component is rendered inside the
 * global MFA gate, so it cannot redirect until the security check releases
 * the application.
 */
const AuthRedirectHandler = () => {
  const { user, loading, handleInitialRedirect } = useAuth()
  const location = useLocation()
  const lastRedirectPath = useRef<string | null>(null)

  useEffect(() => {
    const eligiblePath = ['/', '/index', '/index.html', '/login', '/signup', '/forgot-password', '/reset-password']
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
