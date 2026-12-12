import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BrandButton } from '@/components/ui/brand-button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ArrowDownUp, Info, ExternalLink } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'

const MIN_BUY_AMOUNT_NGN = 3000
const MAX_SELL_NGN = 100000000
const SELL_NETWORK = 'celo'

interface SellQuote { requested_ngn: number; token_amount: number; network: string; estimated_ngn: number; fee_ngn: number; minimum_ngn?: number; minimum_token_amount?: number; maximum_token_amount?: number; quoted_at: string; expires_in_seconds: number }

interface QuidaxRampWidgetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'buy' | 'sell'
}
declare global {
  interface Window {
    ramp?: { initialize: (options: Record<string, unknown>) => void }
  }
}

export const loadQuidaxRamp = async () => {
  if (window.ramp?.initialize) return
  const existing = document.querySelector<HTMLScriptElement>('script[data-quidax-ramp="true"]')
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      if (window.ramp?.initialize) return resolve()
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Could not load Quidax securely. Please try again.')), { once: true })
    })
    if (!window.ramp?.initialize) throw new Error('Quidax did not finish loading. Please try again.')
    return
  }
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://d309lcjd52k0i0.cloudfront.net/ramp.js'
    script.async = true
    script.dataset.quidaxRamp = 'true'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load Quidax securely. Please try again.'))
    document.head.appendChild(script)
  })
  if (!window.ramp?.initialize) throw new Error('Quidax did not finish loading. Please try again.')
}

export const QuidaxRampWidget = ({ open, onOpenChange, mode }: QuidaxRampWidgetProps) => {
  const { user } = useAuth()
  const { profile } = useProfile()
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [sellQuote, setSellQuote] = useState<SellQuote | null>(null)
  const [sellMinimumNgn, setSellMinimumNgn] = useState<number | null>(null)
  const [limitsLoading, setLimitsLoading] = useState(false)

  useEffect(() => {
    if (!open) { setAmount(''); setSellQuote(null); setSellMinimumNgn(null); return }
    if (mode !== 'sell' || !user) return
    let cancelled = false
    setLimitsLoading(true)
    supabase.functions.invoke('quidax-on-ramp', { body: { action: 'get_sell_limits' } })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error || data?.error || !Number.isFinite(Number(data?.minimum_ngn))) { toast.error(data?.error || 'Could not load Quidax minimum sell amount.'); return }
        setSellMinimumNgn(Number(data.minimum_ngn))
      })
      .catch(() => { if (!cancelled) toast.error('Could not load Quidax minimum sell amount.') })
      .finally(() => { if (!cancelled) setLimitsLoading(false) })
    return () => { cancelled = true }
  }, [open, mode, user?.id])

  const getSellQuote = async () => {
    if (!user) return toast.error('Please log in first')
    const targetNgn = Number(amount)
    if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > MAX_SELL_NGN) return toast.error('Enter a valid naira amount.')
    if (sellMinimumNgn === null) return toast.error('Quidax sell limits are still loading. Please try again.')
    if (targetNgn < sellMinimumNgn) return toast.error(`Quidax minimum is ₦${Math.ceil(sellMinimumNgn).toLocaleString('en-NG')}.`)
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('quidax-on-ramp', {
        body: { action: 'get_sell_quote', targetNgn, network: SELL_NETWORK },
      })
      if (error) throw error
      if (data?.error || !Number.isFinite(Number(data?.estimated_ngn))) throw new Error(data?.error || 'Live naira quote unavailable')
      setSellQuote(data as SellQuote)
    } catch (error: any) {
      setSellQuote(null)
      toast.error(error?.message || 'Could not get a live naira estimate')
    } finally {
      setLoading(false)
    }
  }

  const handleSell = async () => {
    if (!user) return toast.error('Please log in first')
    if (!sellQuote) return getSellQuote()
    if (Date.now() - Date.parse(sellQuote.quoted_at) > 60000) {
      setSellQuote(null)
      return toast.error('Your quote expired. Get a fresh naira estimate.')
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('quidax-on-ramp', {
        body: {
          action: 'create_sell_widget_session',
          targetNgn: Number(amount),
          tokenAmount: sellQuote.token_amount,
          network: SELL_NETWORK,
          estimatedNgn: sellQuote.estimated_ngn,
          quotedAt: sellQuote.quoted_at,
        },
      })
      if (error && (data?.code !== 'QUOTE_CHANGED')) throw error
      if (data?.code === 'QUOTE_CHANGED') {
        setSellQuote({
          requested_ngn: Number(amount), token_amount: Number(data.token_amount || sellQuote.token_amount), network: SELL_NETWORK,
          estimated_ngn: Number(data.estimated_ngn), fee_ngn: Number(data.fee_ngn || 0),
          quoted_at: data.quoted_at, expires_in_seconds: 60,
        })
        toast.warning('The naira rate changed. Review the updated estimate and continue again.')
        return
      }
      if (data?.error || !data?.publicKey || !data?.reference) throw new Error(data?.error || 'Could not start Quidax cash-out')

      await loadQuidaxRamp()
      let providerReportedSuccess = false
      window.ramp!.initialize({
        public_key: data.publicKey,
        reference: data.reference,
        from_currency: 'usdt',
        to_currency: 'ngn',
        from_amount: String(data.tokenAmount),
        network: data.network.toUpperCase(),
        mode: 'sell',
        onClose: () => {
          setLoading(false)
          if (!providerReportedSuccess) toast.info('Quidax was closed. Check transaction history if you completed a sale.')
        },
        onSuccess: () => {
          providerReportedSuccess = true
          setLoading(false)
          toast.success('Quidax reported your sale. The final naira payout will be confirmed securely.')
          onOpenChange(false)
        },
      })
      setLoading(false)
      onOpenChange(false)
    } catch (error: any) {
      setLoading(false)
      toast.error(error?.message || 'Could not open Quidax. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleBuy = async () => {
    if (!user || !profile) return toast.error('Please log in first')
    const fiatAmount = Number(amount)
    if (!Number.isFinite(fiatAmount) || fiatAmount < MIN_BUY_AMOUNT_NGN) {
      return toast.error('Minimum deposit is ₦3,000')
    }
    setLoading(true)
    try {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles').select('celo_wallet_address').eq('user_id', user.id).single()
      if (profileError) throw profileError
      let walletAddress = profileData?.celo_wallet_address || ''
      if (!walletAddress) {
        const { data: walletData, error: walletError } = await supabase.functions.invoke('create-user-wallet')
        if (walletError) throw walletError
        if (!walletData?.address) throw new Error('Failed to create wallet')
        walletAddress = walletData.address
      }
      const { data: keysData, error: keysError } = await supabase.functions.invoke('get-quidax-public-key')
      if (keysError) throw keysError
      if (!keysData?.publicKey) throw new Error('Failed to get public key')

      const reference = `ref_${Date.now()}_${user.id}`
      await supabase.from('quidax_transactions').insert({
        user_id: user.id, reference, transaction_type: 'on_ramp', status: 'pending',
        fiat_amount: fiatAmount, token: 'USDT', fiat_currency: 'NGN',
        wallet_address: walletAddress, quidax_data: { initiated_at: new Date().toISOString() },
      })
      const params = new URLSearchParams()
      params.set('public_key', keysData.publicKey)
      params.set('reference', reference)
      params.set('mode', 'buy')
      params.set('network', 'CELO')
      params.set('from_currency', 'ngn')
      params.set('to_currency', 'usdt')
      params.set('from_amount', amount)
      params.set('address', walletAddress)
      window.open(`https://ramp.quidax.io/?${params.toString()}`, '_blank', 'noopener,noreferrer')
      toast.success('Quidax payment page opened. Complete your deposit there.')
      onOpenChange(false)
    } catch (error: any) {
      toast.error(error?.message || 'Failed to initialize deposit')
    } finally {
      setLoading(false)
    }
  }

  const handleContinue = () => {
    if (!user) return toast.error('Please log in first')
    if (mode === 'buy') return handleBuy()
    if (!sellQuote) return getSellQuote()
    handleSell()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowDownUp className="h-5 w-5" />
            {mode === 'buy' ? 'Naira deposit' : 'Quidax cash-out'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'buy'
              ? 'Pay through Quidax using a supported Naira payment method.'
              : 'Enter your naira payout amount and review the live estimate before continuing.'}
          </DialogDescription>
        </DialogHeader>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transaction details</CardTitle>
            <CardDescription>{mode === 'buy' ? 'Deposit USDT to your Celo wallet.' : 'Get a live estimate in Nigerian naira. Quidax confirms the final rate and bank payout before you authorize the sale.'}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mode === 'buy' ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="quidax-buy-amount">Amount in NGN</Label>
                  <Input id="quidax-buy-amount" type="number" min={MIN_BUY_AMOUNT_NGN} value={amount}
                    onChange={(e) => setAmount(e.target.value)} placeholder="Minimum ₦3,000" />
                </div>
                <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                  You'll be redirected to Quidax. Your account is credited after the crypto reaches your wallet and is confirmed.
                </AlertDescription></Alert>
                <BrandButton onClick={handleContinue} disabled={loading || !amount} className="w-full">
                  {loading ? 'Processing...' : <span className="flex items-center gap-2"><ExternalLink className="h-4 w-4" />Open Quidax to deposit</span>}
                </BrandButton>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="quidax-sell-amount">How much do you want to receive?</Label>
                  <div className="relative">
                    <Input id="quidax-sell-amount" type="number" inputMode="decimal"
                      min={sellMinimumNgn ?? undefined} max={MAX_SELL_NGN} step="100"
                      value={amount} onChange={(e) => { setAmount(e.target.value); setSellQuote(null) }}
                      placeholder={limitsLoading ? "Loading Quidax minimum…" : "Enter amount in naira"} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Enter your target bank payout in naira. {limitsLoading ? "Loading Quidax limits…" : sellMinimumNgn !== null ? `Current minimum: ₦${Math.ceil(sellMinimumNgn).toLocaleString("en-NG")}.` : "Quidax minimum is temporarily unavailable."} The crypto amount stays behind the scenes.</p>
                </div>
                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Estimated bank payout</span>
                    <strong className="text-lg">{sellQuote ? `₦${Number(sellQuote.estimated_ngn).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</strong>
                  </div>
                  {sellQuote && <>
                    <div className="flex justify-between text-xs"><span className="text-muted-foreground">Quidax fee (already included)</span><span>₦{Number(sellQuote.fee_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</span></div>
                    <div className="flex justify-between text-xs"><span className="text-muted-foreground">Network</span><span>Celo</span></div>
                    <p className="text-xs text-muted-foreground">Estimate valid for 60 seconds. Quidax displays the final payout and requires your confirmation before processing.</p>
                  </>}
                </div>
                <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                  Your crypto sale and Nigerian bank payout are handled by Quidax. NaijaLancers does not take your PIN or move your crypto.
                </AlertDescription></Alert>
                <BrandButton onClick={handleContinue} disabled={loading || !amount || limitsLoading || (mode === 'sell' && sellMinimumNgn === null)} className="w-full">
                  {loading || limitsLoading ? 'Checking Quidax limits...' : sellQuote ? 'Review and continue to Quidax' : 'Get live naira estimate'}
                </BrandButton>
              </>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
