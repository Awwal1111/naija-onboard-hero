import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { X, ArrowLeft, Shield, Fingerprint } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { useUserSecrets } from '@/hooks/useUserSecrets'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { detectMiniPaySync, getMiniPayUSDTBalance } from '@/lib/minipay'

type Currency = 'NC' | 'USDT'

interface MiniApp {
  id: string
  app_name: string
  app_description: string
  app_icon_url: string | null
  app_url: string
  sdk_app_id: string
  support_email?: string | null
  support_phone?: string | null
}

const formatAmount = (amt: number, currency: Currency) =>
  currency === 'USDT' ? `${amt} USDT` : `₦${amt}NC`

interface MiniAppViewerProps {
  app: MiniApp
  onClose: () => void
}

export const MiniAppViewer = ({ app, onClose }: MiniAppViewerProps) => {
  const { user } = useAuth()
  const { profile } = useProfile()
  const { hasPin, transactionPin } = useUserSecrets()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [consentLoading, setConsentLoading] = useState(true)
  const [consentLoadError, setConsentLoadError] = useState(false)
  const [consent, setConsent] = useState<{ identity: boolean; transactions: boolean } | null>(null)
  const [identityConsent, setIdentityConsent] = useState(false)
  const [transactionConsent, setTransactionConsent] = useState(false)
  const [savingConsent, setSavingConsent] = useState(false)
  const [showChargeDialog, setShowChargeDialog] = useState(false)
  const [isProcessingCharge, setIsProcessingCharge] = useState(false)
  const [showPayoutDialog, setShowPayoutDialog] = useState(false)
  const [showPinDialog, setShowPinDialog] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pendingPinRequest, setPendingPinRequest] = useState<{ reason: string; requestId: string } | null>(null)
  const [pendingCharge, setPendingCharge] = useState<{
    amount: number; description: string; requestId: string; chargeType: string; currency: Currency; toAddress?: string
  } | null>(null)
  const [pendingPayout, setPendingPayout] = useState<{
    amount: number; description: string; requestId: string; currency: Currency
  } | null>(null)
  const [chargePinInput, setChargePinInput] = useState('')
  const [showChargePinDialog, setShowChargePinDialog] = useState(false)

  // Track whether we already sent a result for the current pending request
  const resultSentRef = useRef<Record<string, boolean>>({})
  const processingChargeRef = useRef(false)

  const allowedOrigin = useMemo(() => {
    try {
      const url = new URL(app.app_url)
      return url.protocol === 'https:' ? url.origin : ''
    } catch {
      return ''
    }
  }, [app.app_url])

  // Load the user's per-app permissions before the iframe can execute.
  useEffect(() => {
    let active = true
    const loadConsent = async () => {
      setConsentLoading(true)
      setConsentLoadError(false)
      setConsent(null)
      if (!user?.id) { if (active) setConsentLoading(false); return }
      const { data, error } = await supabase
        .from('mini_app_consents' as any)
        .select('identity_access, transaction_access')
        .eq('user_id', user.id)
        .eq('mini_app_id', app.id)
        .is('revoked_at', null)
        .maybeSingle()
      if (!active) return
      if (error) {
        console.error('[miniapp consent] Could not load consent', error)
        toast.error('We could not verify your permissions. Please try again later.')
        setConsent(null)
        setConsentLoadError(true)
      } else if (data) {
        setConsent({ identity: Boolean((data as any).identity_access), transactions: Boolean((data as any).transaction_access) })
      }
      setConsentLoading(false)
    }
    void loadConsent()
    return () => { active = false }
  }, [user?.id, app.id])

  const loadConsentAgain = async () => {
    if (!user?.id) return
    setConsentLoading(true)
    setConsentLoadError(false)
    const { data, error } = await supabase.from('mini_app_consents' as any)
      .select('identity_access, transaction_access')
      .eq('user_id', user.id).eq('mini_app_id', app.id).is('revoked_at', null).maybeSingle()
    if (error) {
      console.error('[miniapp consent] Retry failed', error)
      setConsentLoadError(true)
      setConsent(null)
    } else if (data) {
      setConsent({ identity: Boolean((data as any).identity_access), transactions: Boolean((data as any).transaction_access) })
    } else setConsent(null)
    setConsentLoading(false)
  }

  const revokeConsent = async () => {
    if (!user?.id || !consent) return
    const { error } = await supabase.from('mini_app_consents' as any)
      .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('mini_app_id', app.id)
    if (error) {
      toast.error('Could not revoke mini-app access. Please try again.')
      return
    }
    setConsent(null)
    setIdentityConsent(false)
    setTransactionConsent(false)
    toast.success('Mini-app access revoked.')
  }

  const saveConsent = async () => {
    if (!user?.id || savingConsent) return
    setSavingConsent(true)
    try {
      const { error } = await supabase.from('mini_app_consents' as any).upsert({
        user_id: user.id, mini_app_id: app.id,
        identity_access: identityConsent, transaction_access: transactionConsent,
        consented_at: new Date().toISOString(), revoked_at: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,mini_app_id' })
      if (error) throw error
      const { data, error: verifyError } = await supabase.from('mini_app_consents' as any)
        .select('identity_access, transaction_access')
        .eq('user_id', user.id).eq('mini_app_id', app.id).is('revoked_at', null).single()
      if (verifyError || !data) throw verifyError || new Error('Permission record could not be verified')
      setConsent({ identity: Boolean((data as any).identity_access), transactions: Boolean((data as any).transaction_access) })
      toast.success('Your mini-app permissions have been saved.')
    } catch (error: any) {
      console.error('[miniapp consent] Save failed', error)
      toast.error(error?.message ? `Could not save permissions: ${error.message}` : 'Could not save your permissions. The mini app will remain blocked.')
    } finally {
      setSavingConsent(false)
    }
  }

  // Only send identity and payment messages to the app's approved HTTPS origin.
  const postToIframe = useCallback((data: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow
    if (!win || !allowedOrigin) return
    try {
      win.postMessage(data, allowedOrigin)
    } catch (e) {
      console.warn('[SDK] postMessage failed', e)
    }
  }, [allowedOrigin])

  // Always include both requestId and request_id
  const withIds = useCallback((rid: string, payload: Record<string, unknown>) => ({
    ...payload,
    requestId: rid,
    request_id: rid,
    payload: {
      ...payload,
      requestId: rid,
      request_id: rid,
    },
  }), [])

  // Build identify payload - works even with partial profile
  const buildIdentify = useCallback(() => {
    if (!user || !consent?.identity) return null
    return {
      type: 'njl_identify',
      user: {
        user_id: user.id,
        full_name: profile?.full_name || '',
        email: user.email || '',
        profile_picture_url: profile?.profile_picture_url || '',
      },
      app_id: app.sdk_app_id,
      host_origin: window.location.origin,
      host_domain: 'naijalancers.name.ng',
      allowed_parent_origins: [window.location.origin, 'https://naijalancers.name.ng'],
      sdk_version: '2.1',
      timestamp: Date.now(),
    }
  }, [user, profile?.full_name, profile?.profile_picture_url, app.sdk_app_id, consent?.identity])

  const sendIdentify = useCallback(() => {
    const payload = buildIdentify()
    if (payload) postToIframe(payload)
  }, [buildIdentify, postToIframe])

  const getField = (d: any, keys: string[]) => {
    for (const key of keys) {
      const root = d?.[key]
      if (root !== undefined && root !== null && root !== '') return root
      const nested = d?.payload?.[key]
      if (nested !== undefined && nested !== null && nested !== '') return nested
    }
    return undefined
  }

  // Extract requestId from many possible formats
  const getRid = (d: any): string =>
    String(
      getField(d, ['requestId', 'request_id', 'id', 'tx_ref', 'txRef', 'nonce']) ||
      `auto_${Date.now()}_${Math.random().toString(36).slice(2,8)}`
    )

  // Extract amount from many possible formats and coerce to number
  const getAmount = (d: any): number => {
    const raw = getField(d, ['amount', 'value', 'price', 'cost', 'nc', 'naira'])
    const n = typeof raw === 'string' ? parseFloat(raw) : Number(raw)
    return isFinite(n) && n > 0 ? n : 0
  }

  // Normalize a wide variety of message types coming from third-party SDKs
  const normalizeType = (t: string): string => {
    const s = String(t || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .toLowerCase()
      .replace(/[-:]/g, '_')
    if (s === 'njl_ready' || s === 'ready' || s === 'init' || s === 'sdk_ready' || s === 'app_ready') return 'njl_ready'
    if (s === 'njl_handshake' || s === 'handshake' || s === 'hello') return 'njl_ready'
    if (s === 'njl_ping' || s === 'ping') return 'njl_ready'
    if (s === 'njl_balance' || s === 'balance' || s === 'get_balance' || s === 'wallet_balance' || s === 'request_balance') return 'njl_balance'
    if (s === 'njl_charge' || s === 'charge' || s === 'charge_user' || s === 'pay' || s === 'payment' || s === 'request_payment' || s === 'request_charge' || s === 'debit' || s === 'purchase' || s === 'checkout') return 'njl_charge'
    if (s === 'njl_payout' || s === 'payout' || s === 'payout_user' || s === 'credit' || s === 'reward' || s === 'send_payment' || s === 'transfer_to_user') return 'njl_payout'
    if (s === 'njl_push' || s === 'push' || s === 'notify' || s === 'send_push' || s === 'notification') return 'njl_push'
    if (s === 'njl_notify' || s === 'in_app_notification') return 'njl_notify'
    if (s === 'njl_get_profile' || s === 'get_profile' || s === 'profile') return 'njl_get_profile'
    if (s === 'njl_get_skills' || s === 'get_skills' || s === 'skills') return 'njl_get_skills'
    if (s === 'njl_get_portfolio' || s === 'get_portfolio' || s === 'portfolio') return 'njl_get_portfolio'
    if (s === 'njl_verify_pin' || s === 'verify_pin' || s === 'request_pin' || s === 'pin') return 'njl_verify_pin'
    return s.startsWith('njl_') ? s : ''
  }

  // Parse incoming message data - handles object, stringified JSON, or simple string
  const parseMessageData = (raw: any): any => {
    if (!raw) return null
    if (typeof raw === 'string') {
      try { return JSON.parse(raw) } catch { return { type: raw } }
    }
    return raw
  }

  // Parse currency: default NC, accept "USDT" (case-insensitive)
  const getCurrency = (d: any): Currency => {
    const c = String(getField(d, ['currency', 'token', 'asset']) || 'NC').toUpperCase()
    return c === 'USDT' ? 'USDT' : 'NC'
  }

  // Handle balance query (NC or on-chain USDT)
  const handleBalance = useCallback(async (rid: string, currency: Currency) => {
    if (currency === 'USDT') {
      const { isMiniPay } = detectMiniPaySync()
      if (!window.ethereum) {
        postToIframe(withIds(rid, { type: 'njl_balance_result', balance: 0, currency: 'USDT', error: 'No wallet connected' }))
        return
      }
      try {
        const accounts = await window.ethereum.request({ method: 'eth_accounts' }) as string[]
        const addr = accounts?.[0]
        if (!addr) {
          postToIframe(withIds(rid, { type: 'njl_balance_result', balance: 0, currency: 'USDT', error: 'No wallet connected' }))
          return
        }
        const bal = await getMiniPayUSDTBalance(addr)
        postToIframe(withIds(rid, { type: 'njl_balance_result', balance: parseFloat(bal), currency: 'USDT', address: addr, isMiniPay }))
      } catch {
        postToIframe(withIds(rid, { type: 'njl_balance_result', balance: 0, currency: 'USDT', error: 'Fetch failed' }))
      }
      return
    }
    if (!user) {
      postToIframe(withIds(rid, { type: 'njl_balance_result', balance: 0, currency: 'NC', error: 'Auth required' }))
      return
    }
    try {
      const { data } = await supabase.from('profiles').select('wallet_balance').eq('user_id', user.id).single()
      postToIframe(withIds(rid, { type: 'njl_balance_result', balance: (data as any)?.wallet_balance || 0, currency: 'NC' }))
    } catch {
      postToIframe(withIds(rid, { type: 'njl_balance_result', balance: 0, currency: 'NC', error: 'Fetch failed' }))
    }
  }, [user, postToIframe, withIds])

  // Main message handler - attached BEFORE iframe loads to catch early njl_ready
  useEffect(() => {
    const handler = async (event: MessageEvent) => {
      // Require both the exact iframe window and its approved HTTPS origin.
      if (!allowedOrigin ||
          event.source !== iframeRef.current?.contentWindow ||
          event.origin !== allowedOrigin) return

      const data = parseMessageData(event.data)
      if (!data) return
      const rawType = data.type || data.action || data.method || data.event
      const normType = normalizeType(rawType)
      if (!normType) return

      const rid = getRid(data)
      if (!consent) {
        postToIframe(withIds(rid, { type: `${normalizeType(rawType)}_result`, success: false, error: 'User permission is required before this mini app can access NaijaLancers data or transactions.' }))
        return
      }
      const identityEvents = ['njl_ready', 'njl_get_profile', 'njl_get_skills', 'njl_get_portfolio']
      const transactionEvents = ['njl_balance', 'njl_charge', 'njl_payout']
      if (identityEvents.includes(normType) && !consent.identity) {
        postToIframe(withIds(rid, { type: normType === 'njl_ready' ? 'njl_identify' : `${normType.replace('njl_get_', 'njl_').replace('profile', 'profile').replace('skills', 'skills').replace('portfolio', 'portfolio')}_result`, success: false, error: 'The user has not granted identity/profile access to this mini app.' }))
        return
      }
      if (transactionEvents.includes(normType) && !consent.transactions) {
        postToIframe(withIds(rid, { type: `${normType}_result`, success: false, currency: getCurrency(data), error: 'The user has not granted transaction permission to this mini app.' }))
        return
      }
      if (normType === 'njl_charge') {
        const suppliedRequestId = getField(data, ['requestId', 'request_id'])
        const requestId = typeof suppliedRequestId === 'string' ? suppliedRequestId.trim() : ''
        if (requestId.length < 6 || requestId.length > 128) {
          postToIframe(withIds(rid, {
            type: 'njl_charge_result',
            success: false,
            error: 'A unique requestId between 6 and 128 characters is required for safe payment retries.'
          }))
          return
        }
      }
      const currency = getCurrency(data)
      console.log('[SDK] ← Received:', rawType, '→', normType, 'rid:', rid, 'currency:', currency, data)

      // Immediate ACK so SDKs with short timeouts (often 15-30s) know we
      // received the request and can reset/extend their wait window while
      // the user reads our confirm dialog. Harmless for SDKs that ignore it.
      if (normType === 'njl_charge' || normType === 'njl_payout' || normType === 'njl_verify_pin') {
        const ackType = `${normType}_received`
        const pendingType = `${normType}_pending`
        postToIframe(withIds(rid, { type: ackType, received: true, currency }))
        postToIframe(withIds(rid, { type: pendingType, status: 'awaiting_user_confirmation', currency }))
      }

      switch (normType) {
        case 'njl_ready':
          console.log('[SDK] Handshake received, sending identify')
          sendIdentify()
          break

        case 'njl_balance':
          handleBalance(rid, currency)
          break

        case 'njl_charge': {
          const amt = getAmount(data)
          if (amt <= 0) {
            postToIframe(withIds(rid, { type: 'njl_charge_result', success: false, currency, error: 'Invalid amount' }))
            return
          }
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_charge_result', success: false, currency, error: 'Auth required' }))
            return
          }
          if (currency === 'USDT') {
            postToIframe(withIds(rid, {
              type: 'njl_charge_result',
              success: false,
              currency,
              error: 'USDT mini-app payments are temporarily paused while payment accounting is upgraded. Please use NC.'
            }))
            return
          }
          resultSentRef.current[rid] = false
          setPendingCharge({
            amount: amt,
            description: String(getField(data, ['description', 'reason', 'memo', 'label']) || 'Mini App Purchase'),
            requestId: rid,
            chargeType: String(getField(data, ['charge_type', 'chargeType']) || 'one_time'),
            currency,
          })
          setShowChargeDialog(true)
          break
        }

        case 'njl_payout': {
          const amt = getAmount(data)
          if (currency === 'USDT') {
            // For USDT payouts we DO NOT move funds. The platform simply returns
            // the user's connected wallet address — the developer's own contract
            // / external system is responsible for sending USDT to that address.
            const addr = (profile as any)?.celo_wallet_address || ''
            if (!addr) {
              postToIframe(withIds(rid, { type: 'njl_payout_result', success: false, currency, error: 'User has no connected wallet' }))
              return
            }
            postToIframe(withIds(rid, {
              type: 'njl_payout_result',
              success: true,
              currency,
              address: addr,
              wallet_address: addr,
              amount: amt,
              user: {
                user_id: user?.id,
                full_name: profile?.full_name || '',
                email: user?.email || '',
                phone: (profile as any)?.phone_number || '',
                profile_picture_url: profile?.profile_picture_url || '',
                wallet_address: addr,
                country: (profile as any)?.country_code || '',
              },
              note: 'Send USDT directly to wallet_address from your own contract/wallet.',
            }))
            return
          }
          if (amt <= 0) {
            postToIframe(withIds(rid, { type: 'njl_payout_result', success: false, currency, error: 'Invalid amount' }))
            return
          }
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_payout_result', success: false, currency, error: 'Auth required' }))
            return
          }
          resultSentRef.current[rid] = false
          setPendingPayout({
            amount: amt,
            description: String(getField(data, ['description', 'reason', 'memo', 'label']) || 'Payout'),
            requestId: rid,
            currency,
          })
          setShowPayoutDialog(true)
          break
        }

        case 'njl_get_profile': {
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_profile_result', success: false, error: 'Auth required' }))
            return
          }
          // Return only an explicit allowlist from the signed-in user's own profile.
          postToIframe(withIds(rid, {
            type: 'njl_profile_result',
            success: true,
            user: {
              user_id: user.id,
              full_name: profile?.full_name || '',
              email: user.email || '',
              profession: (profile as any)?.profession || '',
              bio: (profile as any)?.bio || '',
              profile_picture_url: profile?.profile_picture_url || '',
              country_code: (profile as any)?.country_code || '',
              is_expert: !!(profile as any)?.is_expert,
            },
          }))
          break
        }

        case 'njl_get_skills': {
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_skills_result', success: false, error: 'Auth required' }))
            return
          }
          const { data: skills, error } = await supabase
            .from('skills')
            .select('id, skill_name, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(50)
          postToIframe(withIds(rid, {
            type: 'njl_skills_result',
            success: !error,
            skills: skills || [],
            ...(error ? { error: 'Unable to load skills' } : {}),
          }))
          break
        }

        case 'njl_get_portfolio': {
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_portfolio_result', success: false, error: 'Auth required' }))
            return
          }
          const { data: items, error } = await supabase
            .from('portfolio_items')
            .select('id, title, description, project_url, media_url, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(50)
          postToIframe(withIds(rid, {
            type: 'njl_portfolio_result',
            success: !error,
            items: items || [],
            ...(error ? { error: 'Unable to load portfolio' } : {}),
          }))
          break
        }

        case 'njl_notify': {
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_notify_result', success: false, error: 'Auth required' }))
            return
          }
          const title = String(getField(data, ['title', 'heading']) || '').trim().slice(0, 80)
          const message = String(getField(data, ['message', 'body', 'text']) || '').trim().slice(0, 300)
          const requestedUrl = String(getField(data, ['url', 'deepLink', 'deep_link']) || '/apps').trim()
          const safeUrl = requestedUrl.startsWith('/') && !requestedUrl.startsWith('//') && !requestedUrl.includes('\\')
            ? requestedUrl.slice(0, 300)
            : '/apps'
          if (!title || !message) {
            postToIframe(withIds(rid, { type: 'njl_notify_result', success: false, error: 'Title and message are required' }))
            return
          }
          const { data: notification, error } = await supabase
            .from('notifications')
            .insert({
              user_id: user.id,
              type: 'mini_app',
              title,
              message,
              metadata: {
                source: 'mini_app',
                mini_app_id: app.id,
                mini_app_name: app.app_name,
                category: String(getField(data, ['category']) || 'general').slice(0, 40),
                url: safeUrl,
              },
            })
            .select('id')
            .single()
          postToIframe(withIds(rid, {
            type: 'njl_notify_result',
            success: !error,
            notification_id: notification?.id || null,
            ...(error ? { error: 'Unable to create notification' } : {}),
          }))
          break
        }

        case 'njl_push': {
          const title = data.title || data.heading
          const body = data.body || data.message || data.text
          if (!user || !title || !body) {
            postToIframe(withIds(rid, { type: 'njl_push_result', success: false, error: 'Missing fields' }))
            return
          }
          supabase.functions.invoke('send-push-notification', {
            body: {
              userId: user.id, title, body: String(body).substring(0, 200),
              icon: app.app_icon_url || '/icon-512.png', badge: '/icon-512.png',
              url: data.url || '/apps', data: { type: 'mini_app', appId: app.id },
            }
          }).then(() => {
            postToIframe(withIds(rid, { type: 'njl_push_result', success: true }))
          }).catch(() => {
            postToIframe(withIds(rid, { type: 'njl_push_result', success: false, error: 'Failed' }))
          })
          break
        }

        case 'njl_verify_pin': {
          if (!user) {
            postToIframe(withIds(rid, { type: 'njl_verify_pin_result', success: false, error: 'Auth required' }))
            return
          }
          if (!hasPin) {
            postToIframe(withIds(rid, { type: 'njl_verify_pin_result', success: false, error: 'No PIN set' }))
            toast.error('Set up your transaction PIN in Settings first')
            return
          }
          resultSentRef.current[rid] = false
          setPendingPinRequest({ reason: data.reason || 'verify your identity', requestId: rid })
          setPinInput('')
          setShowPinDialog(true)
          break
        }
      }
    }

    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [allowedOrigin, handleBalance, postToIframe, hasPin, withIds, user, app.app_icon_url, app.id, sendIdentify, consent])

  // Re-send identify when profile loads (covers late-loading profile)
  useEffect(() => {
    if (profile && user) sendIdentify()
  }, [profile, user, sendIdentify])

  // --- Action handlers ---

  const postResultPayload = useCallback((rid: string, payload: Record<string, unknown>) => {
    postToIframe(withIds(rid, payload))
    setTimeout(() => postToIframe(withIds(rid, payload)), 180)
    setTimeout(() => postToIframe(withIds(rid, payload)), 700)
  }, [postToIframe, withIds])

  const sendResult = (rid: string, payload: Record<string, unknown>) => {
    if (resultSentRef.current[rid]) return
    resultSentRef.current[rid] = true
    // Send canonical event
    postResultPayload(rid, payload)
    // Also send common alias type so SDKs using shorter names still receive it
    const t = String(payload.type || '')
    const aliasMap: Record<string, string> = {
      njl_charge_result: 'charge_result',
      njl_payout_result: 'payout_result',
      njl_verify_pin_result: 'verify_pin_result',
    }
    if (aliasMap[t]) {
      postResultPayload(rid, { ...payload, type: aliasMap[t] })
    }

    if (t === 'njl_charge_result' && payload.success === true) {
      postResultPayload(rid, { ...payload, type: 'chargeComplete' })
    }
    if (t === 'njl_payout_result' && payload.success === true) {
      postResultPayload(rid, { ...payload, type: 'payoutComplete' })
    }
    if ((t === 'njl_charge_result' || t === 'njl_payout_result') && payload.success === false) {
      postResultPayload(rid, {
        type: 'error',
        originalType: t === 'njl_charge_result' ? 'chargeUser' : 'payoutUser',
        message: String(payload.error || 'Request failed'),
      })
    }
  }

  const handleConfirmCharge = async () => {
    if (!pendingCharge) return
    const { currency } = pendingCharge

    // USDT is paused server-side and rejected before a confirmation dialog opens.
    if (currency === 'USDT') {
      sendResult(pendingCharge.requestId, {
        type: 'njl_charge_result',
        success: false,
        currency,
        error: 'USDT mini-app payments are temporarily paused. Please use NC.'
      })
      setPendingCharge(null)
      setShowChargeDialog(false)
      return
    }

    if (!user || processingChargeRef.current) return
    const rid = pendingCharge.requestId
    processingChargeRef.current = true
    setIsProcessingCharge(true)
    // Allow a retry with the same requestId to replace a prior transient failure.
    resultSentRef.current[rid] = false

    try {
      // Stable reference: retries of the same app/user/request cannot debit twice.
      const input = new TextEncoder().encode(`${user.id}:${app.id}:${rid}`)
      const digest = await crypto.subtle.digest('SHA-256', input)
      const suffix = Array.from(new Uint8Array(digest).slice(0, 16))
        .map(byte => byte.toString(16).padStart(2, '0')).join('')
      const txRef = 'njl_tx_' + suffix

      const { data, error } = await supabase.rpc('process_mini_app_payment', {
        p_user_id: user.id,
        p_mini_app_id: app.id,
        p_amount: pendingCharge.amount,
        p_description: pendingCharge.description,
        p_tx_ref: txRef,
      })
      const result = data as any
      if (error || !result?.success) {
        const errMsg = result?.error || error?.message || 'Payment failed'
        toast.error(errMsg)
        sendResult(rid, { type: 'njl_charge_result', success: false, currency, error: errMsg })
      } else {
        sendResult(rid, {
          type: 'njl_charge_result',
          success: true,
          currency,
          txRef: result.tx_ref,
          tx_ref: result.tx_ref,
          user_id: user.id,
          duplicate: Boolean(result.duplicate),
        })
        toast.success(result.duplicate
          ? 'This payment was already processed.'
          : `₦${pendingCharge.amount}NC paid to ${app.app_name}`)
        // Webhook payload is reconstructed and verified server-side from the ledger.
        supabase.functions.invoke('miniapp-deliver-webhook', {
          body: {
            miniAppId: app.id,
            event: 'charge.completed',
            data: { tx_ref: result.tx_ref },
          },
        }).catch((err) => console.warn('[miniapp webhook]', err))
      }
    } catch {
      sendResult(rid, { type: 'njl_charge_result', success: false, currency, error: 'Payment status could not be confirmed. Retry using the same requestId.' })
      toast.error('Payment status could not be confirmed. Retry safely using the same requestId.')
    } finally {
      processingChargeRef.current = false
      setIsProcessingCharge(false)
      setPendingCharge(null)
      setShowChargeDialog(false)
    }
  }

  // Final step of USDT charge — runs after user confirms PIN.
  const handleSubmitChargePin = async () => {
    if (!pendingCharge || !pendingCharge.toAddress) return
    const rid = pendingCharge.requestId
    const currency: Currency = 'USDT'
    if (!chargePinInput || chargePinInput.length < 4) {
      toast.error('Enter your 4-6 digit PIN')
      return
    }
    try {
      const { data, error } = await supabase.functions.invoke('miniapp-usdt-charge', {
        body: {
          miniAppId: app.id,
          toAddress: pendingCharge.toAddress,
          usdtAmount: pendingCharge.amount,
          pin: chargePinInput,
          requestId: rid,
        },
      })
      const r = data as any
      if (error || !r?.success) {
        const msg = r?.error || error?.message || 'Payment failed'
        sendResult(rid, { type: 'njl_charge_result', success: false, currency, error: msg })
        toast.error(msg)
      } else {
        sendResult(rid, { type: 'njl_charge_result', success: true, currency, txRef: r.txHash, tx_ref: r.txHash, txHash: r.txHash, user_id: user?.id, to: pendingCharge.toAddress, amount: pendingCharge.amount })
        toast.success(`${pendingCharge.amount} USDT sent to ${app.app_name}`)
      }
    } catch (e: any) {
      sendResult(rid, { type: 'njl_charge_result', success: false, currency, error: e?.message || 'Payment failed' })
      toast.error(e?.message || 'USDT payment failed')
    }
    setPendingCharge(null)
    setChargePinInput('')
    setShowChargePinDialog(false)
  }

  const handleConfirmPayout = async () => {
    if (!pendingPayout) return
    const rid = pendingPayout.requestId
    const message = 'NC payouts must be sent by the mini-app developer through the NaijaLancers Developer API. This browser approval cannot transfer funds.'
    sendResult(rid, { type: 'njl_payout_result', success: false, currency: 'NC', error: message })
    toast.error('The app developer must issue this NC payout from their server.')
    setPendingPayout(null)
    setShowPayoutDialog(false)
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="fixed inset-0 z-[100] bg-background flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card">
          <Button variant="ghost" size="icon" onClick={onClose}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {app.app_icon_url ? (
              <img src={app.app_icon_url} alt="" className="w-7 h-7 rounded-lg" />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center">
                <span className="text-xs font-bold text-primary">{app.app_name.charAt(0)}</span>
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground truncate">{app.app_name}</h3>
              <div className="flex items-center gap-1">
                <Shield className="h-3 w-3 text-muted-foreground" />
                <span className="text-[10px] text-muted-foreground">Approved listing</span>
              </div>
            </div>
          </div>
          {consent && (
            <Button variant="ghost" size="sm" onClick={revokeConsent} className="text-xs">
              Revoke access
            </Button>
          )}
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="absolute inset-0 top-14 flex items-center justify-center bg-background z-10">
            <div className="text-center">
              <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Loading {app.app_name}...</p>
            </div>
          </div>
        )}

        {/* Iframe */}
        <iframe
          ref={iframeRef}
          src={allowedOrigin && consent && !consentLoading ? app.app_url : 'about:blank'}
          className="flex-1 w-full border-0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          onLoad={() => {
            setIsLoading(false)
            if (!allowedOrigin || !consent || consentLoading) return
            console.log('[SDK] iframe loaded, sending staggered identify')
            // Staggered identify sends to handle different app loading speeds
            sendIdentify()
            setTimeout(sendIdentify, 200)
            setTimeout(sendIdentify, 500)
            setTimeout(sendIdentify, 1500)
            setTimeout(sendIdentify, 4000)
            setTimeout(sendIdentify, 8000) // Late-loading apps
          }}
        />

        {/* First-run consent gate: third-party code is not loaded until permissions are saved. */}
        {consentLoadError && !consent && (
          <div className="absolute inset-0 z-[106] flex items-center justify-center bg-background/95 p-5">
            <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-xl space-y-3">
              <h2 className="font-semibold">Could not verify permissions</h2>
              <p className="text-sm text-muted-foreground">We couldn't confirm whether you previously allowed this app. The app stays blocked until we can verify your choice.</p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={onClose}>Close</Button>
                <Button className="flex-1" onClick={loadConsentAgain}>Try again</Button>
              </div>
            </div>
          </div>
        )}
        {!consent && !consentLoadError && !consentLoading && (
          <div className="absolute inset-0 z-[105] flex items-center justify-center bg-background/95 p-5">
            <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-xl space-y-4">
              <div className="flex items-center gap-2"><Shield className="h-5 w-5 text-primary" /><h2 className="font-semibold">{consentLoading ? 'Checking permissions…' : `Allow ${app.app_name}?`}</h2></div>
              <p className="text-sm text-muted-foreground">This mini app is operated by its developer, not NaijaLancers. Choose exactly what it may access. You can close the app if you do not agree.</p>
              <div className="rounded-lg bg-muted p-3 space-y-1 text-sm">
                <p className="font-medium">Developer support</p>
                <p>{app.support_email || 'No support email provided'}</p>
                <p>{app.support_phone || 'No support phone provided'}</p>
              </div>
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={identityConsent} onChange={e => setIdentityConsent(e.target.checked)} /><span><strong>Allow identity and profile access.</strong> The app may receive your NaijaLancers user ID, name, email, profile photo, and any profile, skills or portfolio data you request from it.</span></label>
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={transactionConsent} onChange={e => setTransactionConsent(e.target.checked)} /><span><strong>Allow wallet and transaction requests.</strong> The app may request your NC balance and ask you to approve payments or other supported wallet actions. Every deduction still requires a separate confirmation from you.</span></label>
              <p className="text-xs text-muted-foreground">NaijaLancers will show the amount and app name before an NC payment. Your PIN and login password are never shared with the developer.</p>
              <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={onClose}>Not now</Button><Button className="flex-1" disabled={consentLoading || savingConsent || (!identityConsent && !transactionConsent)} onClick={saveConsent}>{savingConsent ? 'Saving…' : 'Agree and open'}</Button></div>
            </div>
          </div>
        )}

        {/* Charge Dialog */}
        <Dialog open={showChargeDialog} onOpenChange={(open) => {
          if (!open && processingChargeRef.current) return
          if (!open && pendingCharge) {
            sendResult(pendingCharge.requestId, { type: 'njl_charge_result', success: false, error: 'User cancelled' })
            setPendingCharge(null)
          }
          setShowChargeDialog(open)
        }}>
          <DialogContent className="max-w-sm z-[120]" overlayClassName="z-[110]">
            <DialogDescription className="sr-only">Approve or cancel this charge.</DialogDescription>
            <div className="text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 flex items-center justify-center">
                {app.app_icon_url ? (
                  <img src={app.app_icon_url} alt="" className="w-10 h-10 rounded-xl" />
                ) : (
                  <span className="text-xl font-bold text-primary">{app.app_name.charAt(0)}</span>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{app.app_name}</h3>
                <p className="text-sm text-muted-foreground mt-1">wants to charge your wallet</p>
                <p className="text-sm text-muted-foreground mt-1">{pendingCharge?.description}</p>
              </div>
              <div className="bg-muted rounded-xl p-4">
                <p className="text-2xl font-bold text-primary">{pendingCharge ? formatAmount(pendingCharge.amount, pendingCharge.currency) : ''}</p>
                {pendingCharge?.currency === 'USDT' && (
                  <p className="text-[11px] text-muted-foreground mt-1">Sent on-chain (Celo) from your wallet</p>
                )}
              </div>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" disabled={isProcessingCharge} onClick={() => {
                  if (pendingCharge) sendResult(pendingCharge.requestId, { type: 'njl_charge_result', success: false, error: 'User cancelled' })
                  setPendingCharge(null)
                  setShowChargeDialog(false)
                }}>Cancel</Button>
                <Button className="flex-1" onClick={handleConfirmCharge} disabled={isProcessingCharge}>
                  {isProcessingCharge ? 'Processing…' : `Pay ${pendingCharge ? formatAmount(pendingCharge.amount, pendingCharge.currency) : ''}`}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Payout Dialog */}
        <Dialog open={showPayoutDialog} onOpenChange={(open) => {
          if (!open && pendingPayout) {
            sendResult(pendingPayout.requestId, { type: 'njl_payout_result', success: false, error: 'User declined' })
            setPendingPayout(null)
          }
          setShowPayoutDialog(open)
        }}>
          <DialogContent className="max-w-sm z-[120]" overlayClassName="z-[110]">
            <DialogDescription className="sr-only">Approve or decline this payout.</DialogDescription>
            <div className="text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 flex items-center justify-center">
                {app.app_icon_url ? (
                  <img src={app.app_icon_url} alt="" className="w-10 h-10 rounded-xl" />
                ) : (
                  <span className="text-xl font-bold text-primary">{app.app_name.charAt(0)}</span>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{app.app_name}</h3>
                <p className="text-sm text-muted-foreground mt-1">requested an NC payout</p><p className="text-xs text-muted-foreground mt-2">For security, NC payouts must be issued by the app developer through the NaijaLancers Developer API. This browser approval cannot transfer funds.</p>
              </div>
              <div className="bg-muted rounded-xl p-4">
                <p className="text-2xl font-bold text-emerald-600">
                  {pendingPayout ? `+${formatAmount(pendingPayout.amount, pendingPayout.currency)}` : ''}
                </p>
                <p className="text-sm text-muted-foreground mt-1">{pendingPayout?.description}</p>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => {
                  if (pendingPayout) sendResult(pendingPayout.requestId, { type: 'njl_payout_result', success: false, error: 'User declined' })
                  setPendingPayout(null)
                  setShowPayoutDialog(false)
                }}>Decline</Button>
                <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700" onClick={handleConfirmPayout}>
                  Close
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* PIN Dialog */}
        <Dialog open={showPinDialog} onOpenChange={(open) => {
          if (!open && pendingPinRequest) {
            sendResult(pendingPinRequest.requestId, { type: 'njl_verify_pin_result', success: false, error: 'User cancelled' })
            setPendingPinRequest(null)
            setPinInput('')
          }
          setShowPinDialog(open)
        }}>
          <DialogContent className="max-w-sm z-[120]" overlayClassName="z-[110]">
            <DialogDescription className="sr-only">Enter your PIN to verify.</DialogDescription>
            <div className="text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 flex items-center justify-center">
                <Fingerprint className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{app.app_name}</h3>
                <p className="text-sm text-muted-foreground mt-1">wants to {pendingPinRequest?.reason}</p>
                <p className="text-xs text-muted-foreground mt-2">Enter your transaction PIN</p>
              </div>
              <Input
                type="password" inputMode="numeric" maxLength={6}
                placeholder="••••••" className="text-center text-2xl tracking-[0.5em]"
                value={pinInput} onChange={e => setPinInput(e.target.value.replace(/\D/g, ''))}
              />
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => {
                  if (pendingPinRequest) sendResult(pendingPinRequest.requestId, { type: 'njl_verify_pin_result', success: false, error: 'User cancelled' })
                  setShowPinDialog(false)
                  setPendingPinRequest(null)
                }}>Cancel</Button>
                <Button className="flex-1" onClick={() => {
                  if (!pendingPinRequest) return
                  const rid = pendingPinRequest.requestId
                  if (pinInput === transactionPin) {
                    sendResult(rid, { type: 'njl_verify_pin_result', success: true })
                    toast.success('Identity verified')
                  } else {
                    sendResult(rid, { type: 'njl_verify_pin_result', success: false, error: 'Incorrect PIN' })
                    toast.error('Incorrect PIN')
                  }
                  setShowPinDialog(false)
                  setPendingPinRequest(null)
                  setPinInput('')
                }}>Verify</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* USDT Charge PIN Dialog */}
        <Dialog open={showChargePinDialog} onOpenChange={(open) => {
          if (!open && pendingCharge) {
            sendResult(pendingCharge.requestId, { type: 'njl_charge_result', success: false, currency: 'USDT', error: 'User cancelled' })
            setPendingCharge(null)
            setChargePinInput('')
          }
          setShowChargePinDialog(open)
        }}>
          <DialogContent className="max-w-sm z-[120]" overlayClassName="z-[110]">
            <DialogDescription className="sr-only">Enter your PIN to authorize this USDT payment.</DialogDescription>
            <div className="text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 flex items-center justify-center">
                <Fingerprint className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Authorize {pendingCharge?.amount} USDT</h3>
                <p className="text-sm text-muted-foreground mt-1">to {app.app_name}</p>
                <p className="text-xs text-muted-foreground mt-2">NC will be deducted from your wallet</p>
              </div>
              <Input
                type="password" inputMode="numeric" maxLength={6}
                placeholder="••••••" className="text-center text-2xl tracking-[0.5em]"
                value={chargePinInput} onChange={e => setChargePinInput(e.target.value.replace(/\D/g, ''))}
              />
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => {
                  if (pendingCharge) sendResult(pendingCharge.requestId, { type: 'njl_charge_result', success: false, currency: 'USDT', error: 'User cancelled' })
                  setShowChargePinDialog(false)
                  setPendingCharge(null)
                  setChargePinInput('')
                }}>Cancel</Button>
                <Button className="flex-1" onClick={handleSubmitChargePin}>Pay</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

      </motion.div>
    </AnimatePresence>
  )
}