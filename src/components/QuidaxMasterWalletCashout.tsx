import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BrandButton } from '@/components/ui/brand-button'
import { ArrowDownUp, Info, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { useWallet } from '@/hooks/useWallet'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'

const MAX_SELL_NGN = 100_000_000
const NETWORK = 'celo'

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

type Bank = { code: string; name: string }
type Quote = {
  requested_ngn: number
  usdt_amount: number
  estimated_ngn: number
  fee_ngn: number
  minimum_ngn: number
  network: string
  quote_is_estimate: boolean
}
type Prepared = {
  reference: string
  usdt_amount: number
  payout_ngn: number
  nc_to_reserve: number
  bank_account_name: string
  bank_account_last4: string
  network: string
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const QuidaxMasterWalletCashout = ({ open, onOpenChange }: Props) => {
  const { user } = useAuth()
  const { profile } = useProfile()
  const { refreshWallet, refreshTransactions } = useWallet()
  const [amount, setAmount] = useState('')
  const [banks, setBanks] = useState<Bank[]>([])
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [minimumNgn, setMinimumNgn] = useState<number | null>(null)
  const [limitsLoading, setLimitsLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [executing, setExecuting] = useState(false)
  const [transactionPin, setTransactionPin] = useState('')
  const [pinStatus, setPinStatus] = useState<'loading' | 'ready' | 'missing' | 'unavailable'>('loading')
  const [reconciliation, setReconciliation] = useState<{ tx_hash?: string | null; status?: string } | null>(null)

  useEffect(() => {
    if (!open || !user) return
    let cancelled = false
    setLimitsLoading(true)
    setMinimumNgn(null)
    setBanks([])
    setPinStatus('loading')
    void (async () => {
      try {
        const [limitsResult, banksResult, pinResult] = await Promise.all([
          supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_limits' } }),
          supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_banks' } }),
          supabase.functions.invoke('process-quidax-sell', { body: { action: 'get_pin_status' } }),
        ])
        if (cancelled) return
        if (limitsResult.error || limitsResult.data?.error) {
          toast.error(limitsResult.data?.error || await edgeErrorMessage(limitsResult.error, 'Could not load Quidax cash-out limits.'))
        } else {
          const minimum = Number(limitsResult.data?.minimum_ngn)
          if (Number.isFinite(minimum) && minimum > 0) setMinimumNgn(minimum)
          else toast.error('Quidax returned an invalid minimum cash-out amount.')
        }
        if (banksResult.error || banksResult.data?.error || !Array.isArray(banksResult.data?.banks) || banksResult.data.banks.length === 0) {
          toast.error(banksResult.data?.error || await edgeErrorMessage(banksResult.error, 'Could not load Nigerian banks.'))
        } else {
          setBanks(banksResult.data.banks as Bank[])
        }
        if (pinResult.error || pinResult.data?.error) setPinStatus('unavailable')
        else setPinStatus(pinResult.data?.has_transaction_pin === true ? 'ready' : 'missing')
      } catch {
        if (!cancelled) {
          setPinStatus('unavailable')
          toast.error('Could not load cash-out details. Please try again.')
        }
      } finally {
        if (!cancelled) setLimitsLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [open, user?.id])

  const clearQuote = () => setQuote(null)

  const getQuote = async () => {
    if (!user) return toast.error('Please sign in first.')
    const targetNgn = Number(amount)
    if (!Number.isFinite(targetNgn) || targetNgn <= 0 || targetNgn > MAX_SELL_NGN) {
      return toast.error('Enter a valid naira amount.')
    }
    if (minimumNgn === null) return toast.error('Quidax limits are not available yet.')
    if (targetNgn < minimumNgn) {
      return toast.error(`Current minimum cash-out is approximately ₦${Math.ceil(minimumNgn).toLocaleString('en-NG')}.`)
    }
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'quote', targetNgn },
      })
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

  const prepareCashout = async () => {
    if (!quote) return
    if (!bankCode) return toast.error('Select your bank.')
    if (!/^\d{10}$/.test(accountNumber.replace(/\s/g, ''))) return toast.error('Enter your 10-digit bank account number.')
    if (!profile?.full_name?.trim()) return toast.error('Add your full legal name to your profile before cashing out.')
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: {
          action: 'prepare',
          usdtAmount: quote.usdt_amount,
          bankCode,
          accountNumber: accountNumber.replace(/\s/g, ''),
        },
      })
      if (error || data?.error) throw new Error(data?.error || await edgeErrorMessage(error, 'Could not prepare your cash-out.'))
      if (!data?.success || !data?.reference || !data?.bank_account_name || !Number.isFinite(Number(data?.nc_to_reserve))) {
        throw new Error('Quidax could not verify the bank account. Check the details and try again.')
      }
      setPrepared({
        reference: data.reference,
        usdt_amount: Number(data.usdt_amount),
        payout_ngn: Number(data.payout_ngn),
        nc_to_reserve: Number(data.nc_to_reserve),
        bank_account_name: String(data.bank_account_name),
        bank_account_last4: String(data.bank_account_last4 || accountNumber.slice(-4)),
        network: String(data.network || NETWORK),
      })
      toast.success('Bank account verified. Review the payout and confirm with your transaction PIN.')
    } catch (error: any) {
      toast.error(error?.message || 'Could not prepare your cash-out.')
    } finally {
      setLoading(false)
    }
  }

  const executeCashout = async (transactionPin: string) => {
    if (!prepared || executing) return
    setExecuting(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'execute', reference: prepared.reference, transactionPin },
      })
      if (data?.reconciliation_required || data?.already_processing) {
        setReconciliation({ tx_hash: data?.tx_hash ?? null, status: data?.status || 'processing' })
        toast.warning('Your cash-out needs status reconciliation. Do not submit it again.')
        return
      }
      if (error || data?.error) throw new Error(data?.error || await edgeErrorMessage(error, 'Cash-out could not be completed.'))
      if (!data?.success) throw new Error('The cash-out was not confirmed. Check its status before retrying.')
      setReconciliation({ tx_hash: data.tx_hash || null, status: 'processing' })
      await Promise.allSettled([refreshWallet(), refreshTransactions(true)])
      toast.success('USDT was sent from the NaijaLancers master wallet. Quidax bank payout is still being confirmed.')
    } catch (error: any) {
      toast.error(error?.message || 'Cash-out could not be completed. Your request remains available for a safe retry if the backend permits it.')
    } finally {
      setTransactionPin('')
      setExecuting(false)
    }
  }

  const checkStatus = async () => {
    if (!prepared) return
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-quidax-sell', {
        body: { action: 'status', reference: prepared.reference },
      })
      if (error || data?.error) throw new Error(data?.error || await edgeErrorMessage(error, 'Could not check cash-out status.'))
      setReconciliation({ tx_hash: data.tx_hash || null, status: data.status })
      if (data.status === 'processing' || data.status === 'completed') {
        await Promise.allSettled([refreshWallet(), refreshTransactions(true)])
        toast.info('The crypto transfer is recorded. Quidax bank payout may still be pending.')
      } else {
        toast.info(`Current cash-out status: ${String(data.status || 'unknown').replace(/_/g, ' ')}.`)
      }
    } catch (error: any) {
      toast.error(error?.message || 'Could not check cash-out status.')
    } finally {
      setLoading(false)
    }
  }

  const requestClose = (nextOpen: boolean) => onOpenChange(nextOpen)

  useEffect(() => {
    if (!open && !prepared) {
      setAmount('')
      setBankCode('')
      setAccountNumber('')
      setQuote(null)
      setReconciliation(null)
      setTransactionPin('')
    }
  }, [open, prepared])

  return (
    <Dialog open={open} onOpenChange={requestClose}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowDownUp className="h-5 w-5" />
            NaijaLancers cash-out
          </DialogTitle>
          <DialogDescription>
            Sell through the NaijaLancers master wallet. Quidax verifies your bank and processes the NGN payout.
          </DialogDescription>
        </DialogHeader>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bank payout details</CardTitle>
            <CardDescription>Choose the bank account registered in your own name.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!prepared ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="quidax-master-amount">How much NGN do you want to receive?</Label>
                  <Input id="quidax-master-amount" type="number" inputMode="decimal" min={minimumNgn ?? undefined}
                    max={MAX_SELL_NGN} step="100" value={amount}
                    onChange={(event) => { setAmount(event.target.value); clearQuote() }}
                    placeholder={limitsLoading ? 'Loading current minimum…' : 'Enter amount in naira'} />
                  <p className="text-xs text-muted-foreground">
                    {limitsLoading ? 'Loading live Quidax limits…' : minimumNgn !== null
                      ? `Current minimum: ₦${Math.ceil(minimumNgn).toLocaleString('en-NG')}.`
                      : 'Quidax limits are temporarily unavailable.'}
                  </p>
                </div>

                {quote && (
                  <div className="rounded-lg border p-3 space-y-2">
                    <div className="flex justify-between text-sm"><span className="text-muted-foreground">Estimated bank payout</span>
                      <strong>₦{Number(quote.estimated_ngn).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                    <div className="flex justify-between text-sm"><span className="text-muted-foreground">USDT from platform wallet</span>
                      <strong>{Number(quote.usdt_amount).toLocaleString('en-US', { maximumFractionDigits: 6 })} USDT</strong></div>
                    <div className="flex justify-between text-xs"><span className="text-muted-foreground">Quidax fee (included)</span>
                      <span>₦{Number(quote.fee_ngn || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</span></div>
                    <p className="text-xs text-muted-foreground">Estimate only. Quidax confirms the actual payout during preparation.</p>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="quidax-bank">Bank</Label>
                  <Select value={bankCode} onValueChange={setBankCode} disabled={limitsLoading || banks.length === 0}>
                    <SelectTrigger id="quidax-bank"><SelectValue placeholder={limitsLoading ? 'Loading banks…' : 'Select your bank'} /></SelectTrigger>
                    <SelectContent>
                      {banks.map((bank) => <SelectItem key={bank.code} value={bank.code}>{bank.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="quidax-account-number">10-digit account number</Label>
                  <Input id="quidax-account-number" inputMode="numeric" maxLength={10}
                    value={accountNumber} onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter account number" />
                </div>

                <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                  The bank account name must match your NaijaLancers profile name. Your PIN is sent only to the secure backend for hash verification. This screen does not retrieve your saved PIN.
                </AlertDescription></Alert>

                {!quote ? (
                  <BrandButton className="w-full" onClick={getQuote} disabled={loading || limitsLoading || minimumNgn === null || !amount}>
                    {loading ? 'Getting live quote…' : 'Get live naira quote'}
                  </BrandButton>
                ) : (
                  <BrandButton className="w-full" onClick={prepareCashout} disabled={loading || !bankCode || accountNumber.length !== 10}>
                    {loading ? 'Verifying bank account…' : 'Verify bank and review'}
                  </BrandButton>
                )}
              </>
            ) : (
              <>
                <Alert><ShieldCheck className="h-4 w-4" /><AlertDescription className="text-xs">
                  Quidax verified this bank account name against your profile. No NC has been deducted and no USDT has been sent yet.
                </AlertDescription></Alert>
                <div className="rounded-lg border p-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Verified account name</span><strong className="text-right">{prepared.bank_account_name}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Bank account</span><strong>•••• {prepared.bank_account_last4}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">USDT to send</span><strong>{prepared.usdt_amount.toLocaleString('en-US', { maximumFractionDigits: 6 })} USDT</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Expected NGN payout</span><strong>₦{prepared.payout_ngn.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">NC to reserve</span><strong>NC {prepared.nc_to_reserve.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Network</span><strong>Celo</strong></div>
                </div>

                {reconciliation ? (
                  <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                    Status: {String(reconciliation.status || 'processing').replace(/_/g, ' ')}. Do not start another cash-out while this one is being reconciled.
                    {reconciliation.tx_hash && <p className="mt-2 break-all">Celo transaction: {reconciliation.tx_hash}</p>}
                  </AlertDescription></Alert>
                ) : (
                  <>
                    <Alert><Info className="h-4 w-4" /><AlertDescription className="text-xs">
                      After you confirm, the backend checks your PIN and withdrawable NC, reserves the NC, and sends USDT from the NaijaLancers master wallet. Quidax then processes the bank payout. Confirmation expires after 15 minutes.
                    </AlertDescription></Alert>
                    {executing ? <p className="text-sm text-center text-muted-foreground">Processing securely. Please keep this screen open…</p> : (
                      <div className="space-y-3">
                        <div className="space-y-2">
                          <Label htmlFor="quidax-cashout-pin">Transaction PIN</Label>
                          <Input id="quidax-cashout-pin" type="password" inputMode="numeric" autoComplete="off"
                            maxLength={4} value={transactionPin}
                            onChange={(event) => setTransactionPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="Enter your 4-digit PIN" disabled={pinStatus === 'loading' || pinStatus === 'missing'} />
                          {pinStatus === 'missing' ? (
                            <p className="text-xs text-destructive">No transaction PIN is set. Set one in Settings → Security before withdrawing.</p>
                          ) : pinStatus === 'unavailable' ? (
                            <p className="text-xs text-muted-foreground">PIN setup status could not be loaded. The secure backend will still verify your PIN.</p>
                          ) : (
                            <p className="text-xs text-muted-foreground">PIN is verified by the backend against its protected hash. Biometric shortcut is not used for this cash-out.</p>
                          )}
                        </div>
                        <BrandButton className="w-full" onClick={() => executeCashout(transactionPin)}
                          disabled={transactionPin.length !== 4 || pinStatus === 'loading' || pinStatus === 'missing'}>
                          Confirm and send USDT
                        </BrandButton>
                        <BrandButton className="w-full" variant="outline"
                          onClick={() => toast.info('Your prepared cash-out remains available for 15 minutes.')}>
                          Cancel
                        </BrandButton>
                      </div>
                    )}
                  </>
                )}

                {reconciliation && (
                  <div className="space-y-2">
                    <BrandButton className="w-full" onClick={checkStatus} disabled={loading}>
                      {loading ? 'Checking…' : 'Check cash-out status'}
                    </BrandButton>
                    <BrandButton className="w-full" onClick={() => { setPrepared(null); setQuote(null); setAmount(''); setBankCode(''); setAccountNumber(''); setReconciliation(null); onOpenChange(false) }}>
                      Close
                    </BrandButton>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </DialogContent>
    </Dialog>
  )
}
