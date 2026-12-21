import React, { useEffect, useRef, useState } from 'react'

// Public Cloudflare Turnstile site key. It is safe to expose in the browser.
// A deployment environment variable can override this default when needed.
const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || '0x4AAAAAAG7UVBx8FdYZfsnf'
export const isTurnstileConfigured = Boolean(siteKey)

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string
      remove: (widgetId: string) => void
    }
  }
}

type TurnstileCaptchaProps = {
  onVerify: (token: string) => void
}

/** Cloudflare Turnstile widget. The secret key must never be used here. */
const TurnstileCaptcha = ({ onVerify }: TurnstileCaptchaProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    if (!isTurnstileConfigured || !siteKey || !containerRef.current) return

    let widgetId: string | undefined
    let cancelled = false

    const renderWidget = () => {
      if (cancelled || !window.turnstile || !containerRef.current || widgetId) return
      try {
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'auto',
          callback: (token: string) => onVerify(token),
          'expired-callback': () => onVerify(''),
          'error-callback': () => onVerify(''),
        })
      } catch (error) {
        console.error('[Turnstile] Widget render failed:', error)
        setLoadError(true)
        onVerify('')
      }
    }

    const handleScriptError = () => {
      if (!cancelled) {
        setLoadError(true)
        onVerify('')
      }
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-cloudflare-turnstile]')
    if (window.turnstile) {
      renderWidget()
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true })
      existingScript.addEventListener('error', handleScriptError, { once: true })
      // The script may have loaded before this component attached its listener.
      if (existingScript.dataset.loaded === 'true') renderWidget()
    } else {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.cloudflareTurnstile = 'true'
      script.onload = () => {
        script.dataset.loaded = 'true'
        renderWidget()
      }
      script.onerror = handleScriptError
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      if (existingScript) {
        existingScript.removeEventListener('load', renderWidget)
        existingScript.removeEventListener('error', handleScriptError)
      }
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
      onVerify('')
    }
  }, [onVerify])

  if (!isTurnstileConfigured) {
    return (
      <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-text-secondary">
        Security verification is not enabled on this deployment. The site administrator must add the public
        VITE_TURNSTILE_SITE_KEY environment variable and configure CAPTCHA in Supabase Auth.
      </div>
    )
  }

  return (
    <div className="space-y-2" aria-label="Security verification">
      <div ref={containerRef} />
      {loadError && (
        <p role="alert" className="text-sm text-destructive">
          Security verification could not load. Please check your connection and try again.
        </p>
      )}
    </div>
  )
}

export default TurnstileCaptcha
