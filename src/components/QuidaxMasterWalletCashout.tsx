import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandButton } from '@/components/ui/brand-button'
import { ArrowDownUp, Info, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useWallet } from '@/hooks/useWallet'
import { supabase } from '@/integrations/supabase/client'
import { loadQuidaxRamp } from './QuidaxRampWidget'
import { toast } from 'sonner'

const MAX_SELL_NGN = 100_000_000

async function edgeErrorMessage(error: any, fallback: string) {
  const context = error?.context
  if (context && typeof context.clone === 'function') {
    try {
      const payload = await context.clone().json()
      if (typeof payload?.error === 'string' && payload.error.trim()) return payload.error
    } catch { /* fall back to the SDK message */ }
  }
  return error?.message || fallback
}

type Quote = { requested_ngn: number; usdt_amount: number; estimated_ngn: number; fee_ngn: number; minimum_ngn: number }
type Session = { reference: string; payout_ngn: number; nc_reserved: number }
type Outcome = 'sent' | 'hold' | 'cancelled' | 'failed' | null

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Naira cash-out through the Quidax Ramp Widget.
 * NaijaLancers reserves the NC, Quidax collects the bank details in its own widget, and the
 * backend sends USDT from the platform wallet only after Quidax's server-side record confirms
 * the address and amount the widget reported. The browser never authorises a transfer.
 */
export const QuidaxMasterWalletCashout = ({ open, onOpenChange }: Props) => {
  const { user } = useAuth()
  const { refreshWallet, refreshTransactions } = useWallet()
  const [amount, setAmount] = useState('')
  const [minimumNgn, setMinimumNgn] = useState<number | null>(null)
  const [limitsLoading, setLimitsLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [transactionPin, setTransactionPin] = useState('')
  const [pinStatus, setPinStatus] = useState<'loading' | 'ready' | 'missing' | 'unavailable'>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [outcome, setOutcome] = useState<Outcome>(null)
  const detailsHandled = useRef(false)

  useEffect(() => {
    if (!open || !user || session) return
    let cancelled = false
    setLimitsLoading(true)
    setMinimumNgn(null)
    setPinStatus('loading')
    void (async () => {
      try {
        const [limitsResult, pinResult] = await Promise.all([
          supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_limits' } }),
          supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_pin_status' } }),
        ])
        if (cancelled) return
        if (limitsResult.error || limitsResult.data?.error) {
          toast.error(limitsResult.data?.error || await edgeErrorMessage(limitsResult.error, 'Could not load cash-out limits.'))
        } else {
          const minimum = Number(limitsResult.data?.minimum_ngn)
          if (Number.isFinite(minimum) && minimum > 0) setMinimumNgn(minimum)
          else toast.error('Quidax returned an invalid minimum cash-out amount.')
        }
        if (pinResult.error || pinResult.data?.error) setPinStatus('unavailable')
        else setPinStatus(pinResult.data?.has_transaction_pin === true ? 'ready' : 'missing')
      } catch {
        if (!cancelled) { setPinStatus('unavailable'); toast.error('Could not load cash-out details. Please try again.') }
      } finally {
        if (!cancelled) setLimitsLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [open, user?.id, session])

  const resetAll = () => {
    setAmount(''); setQuote(null); setTransactionPin(''); setSession(null); setOutcome(null)
    detailsHandled.current = false
  }

  const getQuote = async () => {
    if (!user) return toast.error('Please sign in first.')
    const targetNgn = Number(amount)
    if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > MAX_SELL_NGN) return toast.error('Enter a valid naira amount.')
    if (minimumNgn === null) return toast.error('Cash-out limits are not available yet.')
    if (targetNgn < minimumNgn) return toast.error(`Current minimum cash-out is approximately ₦${Math.ceil(minimumNgn).toLocaleString('en-NG')}.`)
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', { body: { action: 'quote', targetNgn } })
      if (error || data?.error) throw new Error(data?.error || await edgeErrorMessage(error, 'Could not get a live quote.'))
      if (!Number.isFinite(Number(data?.usdt_amount)) || !Number.isFinite(Number(data?.estimated_ngn))) {
        throw new Error('Quidax returned an invalid quote. Please try again.')
      }
      setQuote(data as Quote)
    } catch (error: any) {
      setQuote(null)
      toast.error(error?.message || 'Could not get a live quote.')
    } finally {
      setLoading(false)
    }
  }

  const afterWalletDetails = async (reference: string, details: any) => {
    // Quidax may need a moment before its server record exists, so retry the same details a few times.
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'widget_wallet_details', reference,
          walletAddress: details?.walletAddress, amount: details?.amount, network: details?.network },
      })
      if (data?.success) {
        setOutcome('sent')
        await Promise.allSettled([refreshWallet(), refreshTransactions(true)])
        toast.success('Sent to Quidax. Your bank payout is being confirmed.')
        return
      }
      if (data?.reconciliation_required || data?.already_processing) {
        setOutcome('hold')
        toast.warning('Your cash-out is on hold for a security check. Your NC is safe.')
        return
      }
      if (data?.retryable && attempt < 3) { await new Promise((r) => setTimeout(r, 4000)); continue }
      setOutcome('failed')
      toast.error(data?.error || await edgeErrorMessage(error, 'Your cash-out could not be completed.'))
      return
    }
  }

  const startCashout = async () => {
    if (!quote || !user) return
    if (!/^\d{4}$/.test(transactionPin)) return toast.error('Enter your 4-digit transaction PIN.')
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'widget_start', targetNgn: Number(amount), transactionPin },
      })
      if (error || data?.error || !data?.reference || !data?.public_key) {
        throw new Error(data?.error || await edgeErrorMessage(error, 'Could not start your cash-out.'))
      }
      setTransactionPin('')
      detailsHandled.current = false
      const started: Session = { reference: data.reference, payout_ngn: Number(data.payout_ngn), nc_reserved: Number(data.nc_reserved) }
      setSession(started)
      setOutcome(null)

      await loadQuidaxRamp()
      window.ramp!.initialize({
        public_key: data.public_key,
        reference: data.reference,
        from_currency: 'usdt',
        to_currency: 'ngn',
        from_amount: String(data.usdt_amount),
        network: String(data.network).toUpperCase(),
        mode: 'sell',
        enableWalletConnect: false,
        onReceiveWalletDetails: (details: any) => {
          if (detailsHandled.current) return
          detailsHandled.current = true
          void afterWalletDetails(started.reference, details)
        },
        onSuccess: () => { toast.info('Quidax reported your sale. The bank payout is confirmed securely.') },
        onClose: () => {
          onOpenChange(true)
          if (detailsHandled.current) return
          // The widget was closed before any wallet details arrived: nothing was sent, so restore the NC.
          void (async () => {
            const { data: result } = await supabase.functions.invoke('process-quidax-sell', {
              body: { action: 'widget_cancel', reference: started.reference },
            })
            setOutcome(result?.cancelled ? 'cancelled' : null)
            if (result?.cancelled) toast.info('Cash-out cancelled. Your NC was restored.')
            await Promise.allSettled([refreshWallet(), refreshTransactions(true)])
          })()
        },
      })
      // The widget needs the screen to itself, so our dialog steps aside until it closes.
      onOpenChange(false)
    } catch (error: any) {
      setSession(null)
      toast.error(error?.message || 'Could not start your cash-out.')
    } finally {
      setLoading(false)
    }
  }

  const checkStatus = async () => {
    if (!session) return
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', { body: { action: 'status', reference: session.reference } })
      if (error || data?.error) throw new Error(data?.error || await edgeErrorMessage(error, 'Could not check status.'))
      toast.info(`Current cash-out status: ${String(data.status || 'unknown').replace(/_/g, ' ')}.`)
      await Promise.allSettled([refreshWallet(), refreshTransactions(true)])
    } catch (error: any) {
      toast.error(error?.message || 'Could not check status.')
    } finally {
      setLoading(false)
    }
  }

  const finished = outcome === 'cancelled' || outcome === 'failed'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ArrowDownUp className="h-5 w-5" />NaijaLancers cash-out</DialogTitle>
          <DialogDescription>Withdraw your NaijaLancers balance to your Nigerian bank account. Quidax collects your bank details and pays out.</DialogDescription>
        </DialogHeader>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{session && !finished ? 'Cash-out in progress' : 'Cash-out amount'}</CardTitle>
            <CardDescription>{session && !finished ? 'Your NC is reserved while Quidax processes the payout.' : 'Enter how much naira you want to receive.'}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {session && !finished ? (
              <>
                <div className="rounded-lg border p-3 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Expected NGN payout</span><strong>₦{session.payout_ngn.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">NC reserved</span><strong>NC {session.nc_reserved.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                </div>
                <Alert><ShieldCheck className="h-4 w-4" /><AlertDescription className="text-xs">
                  {outcome === 'sent' ? 'Your USDT was sent to Quidax. Your NC is deducted only after Quidax confirms the bank payout.'
                    : outcome === 'hold' ? 'Your cash-out is on hold for a security check. Your NC is safe and nothing was lost. Contact support if it is not resolved soon. Do not start another cash-out.'
                    : 'Finish the steps in the Quidax window. If you close it before the end, your NC is restored.'}
                </AlertDescription></Alert>
                <BrandButton className="w-full" onClick={checkStatus} disabled={loading}>{loading ? 'Checking…' : 'Check cash-out status'}</BrandButton>
                <BrandButton className="w-full" variant="outline" onClick={() => { resetAll(); onOpenChange(false) }}>Close</BrandButton>
              </>
            ) : (
              <>
                {finished && (
                  <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                    {outcome === 'cancelled' ? 'That cash-out was cancelled and your NC was restored. You can start again.' : 'That cash-out did not complete. Check your balance and try again, or contact support.'}
                  </AlertDescription></Alert>
                )}
                <div className="space-y-2">
                  <Label htmlFor="quidax-master-amount">How much NGN do you want to receive?</Label>
                  <Input id="quidax-master-amount" type="number" inputMode="decimal" min={minimumNgn ?? undefined} max={MAX_SELL_NGN} step="100"
                    value={amount} onChange={(e) => { setAmount(e.target.value); setQuote(null) }}
                    placeholder={limitsLoading ? 'Loading current minimum…' : 'Enter amount in naira'} />
                  <p className="text-xs text-muted-foreground">
                    {limitsLoading ? 'Loading live limits…' : minimumNgn !== null ? `Current minimum: ₦${Math.ceil(minimumNgn).toLocaleString('en-NG')}.` : 'Limits are temporarily unavailable.'}
                  </p>
                </div>

                {quote && (
                  <>
                    <div className="rounded-lg border p-3 space-y-2">
                      <div className="flex justify-between text-sm"><span className="text-muted-foreground">Estimated bank payout</span>
                        <strong>₦{Number(quote.estimated_ngn).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                      <div className="flex justify-between text-xs"><span className="text-muted-foreground">Quidax fee (included)</span>
                        <span>₦{Number(quote.fee_ngn || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</span></div>
                      <p className="text-xs text-muted-foreground">Estimate only. Quidax shows the final payout and takes your bank details in its own window.</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="quidax-cashout-pin">Transaction PIN</Label>
                      <Input id="quidax-cashout-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                        value={transactionPin} onChange={(e) => setTransactionPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="Enter your 4-digit PIN" disabled={pinStatus === 'loading' || pinStatus === 'missing'} />
                      {pinStatus === 'missing' && <p className="text-xs text-destructive">No transaction PIN is set. Set one in Settings → Security before withdrawing.</p>}
                    </div>
                  </>
                )}

                <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                  NaijaLancers reserves the NC and checks your PIN. Your NC is deducted only after Quidax confirms the bank payout.
                </AlertDescription></Alert>

                {!quote ? (
                  <BrandButton className="w-full" onClick={getQuote} disabled={loading || limitsLoading || minimumNgn === null || !amount}>
                    {loading ? 'Getting live quote…' : 'Get live naira quote'}
                  </BrandButton>
                ) : (
                  <BrandButton className="w-full" onClick={startCashout}
                    disabled={loading || transactionPin.length !== 4 || pinStatus === 'loading' || pinStatus === 'missing'}>
                    {loading ? 'Reserving NC…' : 'Continue to Quidax'}
                  </BrandButton>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
