import React, { useEffect, useRef, useState } from 'react'

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
export const isTurnstileConfigured = Boolean(siteKey?.trim())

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
    if (!siteKey || !containerRef.current) return

    let widgetId: string | undefined
    let cancelled = false
    const renderWidget = () => {
      if (cancelled || !window.turnstile || !containerRef.current || widgetId) return
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'auto',
        callback: (token: string) => onVerify(token),
        'expired-callback': () => onVerify(''),
        'error-callback': () => onVerify(''),
      })
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-cloudflare-turnstile]')
    if (window.turnstile) {
      renderWidget()
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget)
      existingScript.addEventListener('error', () => setLoadError(true), { once: true })
    } else {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.cloudflareTurnstile = 'true'
      script.onload = renderWidget
      script.onerror = () => setLoadError(true)
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
      onVerify('')
    }
  }, [onVerify])

  if (!isTurnstileConfigured) return null

  return (
    <div className="space-y-2" aria-label="Security verification">
      <div ref={containerRef} />
      {loadError && <p role="alert" className="text-sm text-destructive">Security verification could not load. Please check your connection and try again.</p>}
    </div>
  )
}

export default TurnstileCaptcha
