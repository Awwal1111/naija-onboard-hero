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

const loadQuidaxRamp = async () => {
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

  useEffect(() => {
    if (!open) {
      setAmount('')
    }
  }, [open])

  const handleSell = async () => {
    if (!user) return toast.error('Please log in first')
    setLoading(true)
    try {
      // Create a server-owned reference before opening Ramp so a signed Quidax
      // webhook can reconcile the transaction later. No NC is reserved or spent.
      const { data, error } = await supabase.functions.invoke('quidax-on-ramp', {
        body: { action: 'create_sell_widget_session' },
      })
      if (error) throw error
      if (!data?.publicKey || !data?.reference) throw new Error(data?.error || 'Could not start Quidax cash-out')

      await loadQuidaxRamp()
      let providerReportedSuccess = false
      window.ramp!.initialize({
        public_key: data.publicKey,
        reference: data.reference,
        from_currency: 'usdt',
        to_currency: 'ngn',
        mode: 'sell',
        // Let Quidax select supported networks and display its live NGN payout.
        // No crypto amount, bank details, or private key is collected by NaijaLancers.
        onClose: () => {
          setLoading(false)
          if (!providerReportedSuccess) {
            toast.info('Quidax was closed. If you completed a sale, check your transaction history for the payout status.')
          }
        },
        onSuccess: () => {
          providerReportedSuccess = true
          setLoading(false)
          toast.success('Quidax reported your sale. The final naira payout status will be confirmed securely.')
          onOpenChange(false)
        },
      })
      setLoading(false)
      onOpenChange(false)
    } catch (error: any) {
      setLoading(false)
      toast.error(error?.message || 'Could not open Quidax. Please try again.')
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
              : 'Receive Nigerian naira from a sale handled securely by Quidax.'}
          </DialogDescription>
        </DialogHeader>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transaction details</CardTitle>
            <CardDescription>{mode === 'buy' ? 'Deposit USDT to your Celo wallet.' : 'Quidax shows the live naira payout, supported network and bank details before you confirm.'}</CardDescription>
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
                <div className="rounded-lg border p-4 space-y-3">
                  <div className="flex items-center gap-2 font-medium">
                    <Info className="h-4 w-4" />
                    Bank payout in Nigerian naira
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Continue to Quidax to choose the amount, review the live NGN payout, complete any required checks and select your Nigerian bank account.
                  </p>
                  <div className="rounded-md bg-muted/50 p-3 text-sm">
                    <p className="font-medium">Before you continue</p>
                    <p className="mt-1 text-muted-foreground">
                      This is a Quidax crypto-to-naira sale. It does not withdraw or deduct your NaijaLancers NC balance. Your NC balance remains unchanged.
                    </p>
                  </div>
                </div>
                <BrandButton onClick={handleContinue} disabled={loading} className="w-full">
                  {loading ? 'Opening secure Quidax...' : <span className="flex items-center gap-2"><ExternalLink className="h-4 w-4" />Continue securely with Quidax</span>}
                </BrandButton>
              </>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
