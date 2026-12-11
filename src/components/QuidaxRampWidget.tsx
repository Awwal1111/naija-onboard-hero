import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BrandButton } from '@/components/ui/brand-button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ArrowDownUp, Info, ExternalLink, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { SecurePinInput } from './SecurePinInput'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'

const MIN_BUY_AMOUNT_NGN = 3000

interface QuidaxRampWidgetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'buy' | 'sell'
}
interface Bank { code: string; name: string }
interface SellQuote { requested_nc: number; estimated_ngn: number; fee_ngn: number; usdt_amount: string }
interface PreparedSell {
  reference: string
  usdt_amount: number
  payout_ngn: number
  network: string
  bank_account_last4: string
}

export const QuidaxRampWidget = ({ open, onOpenChange, mode }: QuidaxRampWidgetProps) => {
  const { user } = useAuth()
  const { profile } = useProfile()
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingBanks, setLoadingBanks] = useState(false)
  const [banks, setBanks] = useState<Bank[]>([])
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [quote, setQuote] = useState<SellQuote | null>(null)
  const [prepared, setPrepared] = useState<PreparedSell | null>(null)
  const [showPinInput, setShowPinInput] = useState(false)

  useEffect(() => {
    if (!open || mode !== 'sell') return
    let active = true
    setLoadingBanks(true)
    supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_banks' } })
      .then(({ data, error }) => {
        if (!active) return
        if (error || data?.error) throw new Error(data?.error || error?.message || 'Could not load supported banks')
        setBanks(Array.isArray(data?.banks) ? data.banks : [])
      })
      .catch((error: any) => {
        if (active) {
          setBanks([])
          toast.error(error?.message || 'Quidax bank service is not available yet')
        }
      })
      .finally(() => { if (active) setLoadingBanks(false) })
    return () => { active = false }
  }, [open, mode])

  useEffect(() => {
    if (!open) {
      setQuote(null)
      setPrepared(null)
      setShowPinInput(false)
      setAccountNumber('')
      setBankCode('')
      setAmount('')
    }
  }, [open])

  const handleQuote = async () => {
    if (!user) return toast.error('Please log in first')
    const value = Number(amount)
    if (!Number.isFinite(value) || value < 3200) return toast.error('Minimum withdrawal is NC 3,200')
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'quote', ncAmount: value },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      setQuote(data as SellQuote)
      setPrepared(null)
    } catch (error: any) {
      toast.error(error?.message || 'Could not retrieve the Quidax sell quote')
    } finally {
      setLoading(false)
    }
  }

  const handlePrepareSell = async () => {
    if (!quote) return toast.error('Get a fresh withdrawal estimate first')
    if (!bankCode) return toast.error('Select your bank')
    if (!/^\d{10}$/.test(accountNumber.replace(/\s/g, ''))) return toast.error('Enter a valid 10-digit bank account number')
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'prepare', ncAmount: quote.requested_nc, bankCode, accountNumber: accountNumber.replace(/\s/g, '') },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      setPrepared(data as PreparedSell)
      setShowPinInput(false)
      toast.success('Cash-out prepared. Review the final amount before confirming.')
    } catch (error: any) {
      toast.error(error?.message || 'Could not prepare the Quidax cash-out')
    } finally {
      setLoading(false)
    }
  }

  const handleExecuteSell = async (pin: string) => {
    if (!prepared) return
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'execute', reference: prepared.reference, transactionPin: pin },
      })
      if (error) throw error
      if (data?.reconciliation_required) {
        toast.warning('Your withdrawal is being reconciled. Do not submit another request. Contact support if it remains pending.')
        onOpenChange(false)
        return
      }
      if (data?.error) throw new Error(data.error)
      toast.success('Your withdrawal has been submitted. Bank payout is being processed.')
      onOpenChange(false)
    } catch (error: any) {
      toast.error(error?.message || 'Withdrawal could not be completed')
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
    if (!amount || Number(amount) < 3200) return toast.error('Minimum withdrawal is NC 3,200')
    handleQuote()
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
              : 'Withdraw your NaijaLancers balance directly to your Nigerian bank account.'}
          </DialogDescription>
        </DialogHeader>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transaction details</CardTitle>
            <CardDescription>{mode === 'buy' ? 'Deposit to your NaijaLancers wallet.' : 'Choose your withdrawal amount in naira. Confirm securely with your transaction PIN.'}</CardDescription>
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
                {!prepared ? (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="quidax-sell-amount">How much do you want to withdraw?</Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₦</span>
                        <Input id="quidax-sell-amount" type="number" min="3200" step="100"
                          className="pl-8" value={amount}
                          onChange={(e) => { setAmount(e.target.value); setQuote(null) }}
                          placeholder="Enter the amount you want in your bank" />
                      </div>
                      <p className="text-xs text-muted-foreground">Minimum withdrawal: NC 3,200. Your NC balance will be used for this withdrawal.</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quidax-bank">Nigerian bank</Label>
                      <select id="quidax-bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)}
                        disabled={loadingBanks || banks.length === 0}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                        <option value="">{loadingBanks ? 'Loading banks...' : banks.length ? 'Select your bank' : 'Bank list unavailable'}</option>
                        {banks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quidax-account">Bank account number</Label>
                      <Input id="quidax-account" type="text" inputMode="numeric" maxLength={10}
                        value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit account number" />
                    </div>
                    {quote && (
                      <div className="rounded-lg border p-3 space-y-2 text-sm">
                        <div className="flex justify-between"><span className="text-muted-foreground">Amount requested</span><strong>NC {Number(quote.requested_nc).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</strong></div>
                        <div className="flex justify-between"><span className="text-muted-foreground">Estimated bank payout</span><strong>₦{Number(quote.estimated_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</strong></div>
                        <div className="flex justify-between"><span className="text-muted-foreground">Quidax fee (included)</span><span>₦{Number(quote.fee_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</span></div>
                        <p className="text-xs text-muted-foreground">The quote is an estimate. The final amount will be shown before you authorize the NC deduction.</p>
                      </div>
                    )}
                    <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                      Your bank account name must match your NaijaLancers profile. Checking an estimate does not deduct your NC balance.
                    </AlertDescription></Alert>
                    {!quote ? (
                      <BrandButton onClick={handleQuote} disabled={loading || !amount} className="w-full">
                        {loading ? 'Checking rate...' : 'Check withdrawal amount'}
                      </BrandButton>
                    ) : (
                      <BrandButton onClick={handlePrepareSell} disabled={loading || !bankCode || accountNumber.length !== 10} className="w-full">
                        {loading ? 'Preparing cash-out...' : 'Continue'}
                      </BrandButton>
                    )}
                  </>
                ) : (
                  <>
                    <div className="rounded-lg border p-4 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="h-4 w-4 text-green-600" />Review before authorizing</div>
                      <div className="flex justify-between text-sm"><span className="text-muted-foreground">NC to deduct</span><strong>NC {Number(prepared.payout_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</strong></div>
                      <div className="flex justify-between text-sm"><span className="text-muted-foreground">Expected bank payout</span><strong>₦{Number(prepared.payout_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</strong></div>
                      <div className="flex justify-between text-sm"><span className="text-muted-foreground">Bank account</span><strong>•••• {prepared.bank_account_last4}</strong></div>
                      <p className="text-xs text-muted-foreground">Your NC is reserved only after you confirm with your transaction PIN. The displayed naira amount is the estimated bank payout.</p>
                    </div>
                    {showPinInput ? (
                      <SecurePinInput onVerified={handleExecuteSell} onCancel={() => setShowPinInput(false)}
                        title="Confirm bank withdrawal" description={`Authorize deduction of NC ${Number(prepared.payout_ngn).toLocaleString('en-NG', { maximumFractionDigits: 2 })} for your bank payout.`} />
                    ) : (
                      <div className="space-y-2">
                        <BrandButton onClick={() => setShowPinInput(true)} disabled={loading} className="w-full">
                          Confirm bank withdrawal
                        </BrandButton>
                        <BrandButton variant="outline" onClick={() => { setPrepared(null); setQuote(null) }} disabled={loading} className="w-full">
                          Cancel
                        </BrandButton>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
