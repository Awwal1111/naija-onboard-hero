import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Wallet, ArrowUpRight, ArrowDownLeft, TrendingUp, Send, Download, Plus, Eye, EyeOff, QrCode, Link as LinkIcon } from 'lucide-react'
import { WalletBalance } from '@/hooks/useWallet'
import { TransferDialog } from '@/components/TransferDialog'
import { DepositDialog } from '@/components/DepositDialog'
import { useCurrency } from '@/hooks/useCurrency'
import { CurrencyConverterDialog } from '@/components/CurrencyConverterDialog'
import { WalletQRSheet } from '@/components/WalletQRSheet'
import { useCeloWallet } from '@/hooks/useCeloWallet'

interface NaijaLanceWalletCardProps {
  balance: WalletBalance
  showBreakdown?: boolean
  onWithdraw?: () => void
  className?: string
}

const NaijaLanceWalletCard: React.FC<NaijaLanceWalletCardProps> = ({ 
  balance, 
  onWithdraw,
  showBreakdown = true, 
  className = '' 
}) => {
  const [showTransfer, setShowTransfer] = useState(false)
  const [showDeposit, setShowDeposit] = useState(false)
  const [showBalances, setShowBalances] = useState(true)
  const [showQR, setShowQR] = useState(false)
  const { currency, formatPreferred, currencies, ratesAvailable } = useCurrency()
  const { address: celoAddress } = useCeloWallet()

  const actions = [
    { label: 'Add money', icon: Plus, onClick: () => setShowDeposit(true), primary: true },
    { label: 'Send', icon: Send, onClick: () => setShowTransfer(true), primary: false },
    { label: 'Receive', icon: QrCode, onClick: () => setShowQR(true), primary: false },
    ...(onWithdraw ? [{ label: 'Withdraw', icon: ArrowUpRight, onClick: onWithdraw, primary: false }] : []),
  ]

  return (
    <>
      <Card className={`overflow-hidden rounded-3xl border-0 bg-primary text-primary-foreground shadow-lg ${className}`}>
        <CardContent className="space-y-6 p-6">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium opacity-90">
              <Wallet className="h-4 w-4" /> Total balance
            </span>
            <div className="flex items-center gap-1">
              <CurrencyConverterDialog />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowBalances(!showBalances)}
                className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                aria-label={showBalances ? 'Hide balance' : 'Show balance'}
              >
                {showBalances ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div>
            <p className="text-4xl font-bold tracking-tight">
              {showBalances ? `NC ${balance.total.toLocaleString()}` : 'NC ****'}
            </p>
            <p className="mt-1 text-sm opacity-80">
              {showBalances ? (ratesAvailable || currency === 'NC' || currency === 'NGN' ? formatPreferred(balance.total, true) : 'USDT reference unavailable') : '****'}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {actions.map((a) => (
              <button key={a.label} type="button" onClick={a.onClick} className="flex flex-col items-center gap-1.5">
                <span className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${a.primary ? 'bg-primary-foreground text-primary' : 'bg-primary-foreground/15 text-primary-foreground hover:bg-primary-foreground/25'}`}>
                  <a.icon className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium">{a.label}</span>
              </button>
            ))}
          </div>

          <p className="text-center text-[11px] opacity-70">
            1 NC = ₦1 • {currency !== 'NC' && currency !== 'NGN' ? (ratesAvailable ? `1 ${currency} ≈ NC ${currencies[currency]?.rateToNC.toLocaleString()}` : 'FX unavailable • NC / USDT reference') : 'Instant transactions'}
          </p>
        </CardContent>
      </Card>

      <TransferDialog open={showTransfer} onOpenChange={setShowTransfer} />
      <DepositDialog open={showDeposit} onOpenChange={setShowDeposit} />
      <WalletQRSheet open={showQR} onOpenChange={setShowQR} receiveAddress={celoAddress || null} />
    </>
  )
}

export default NaijaLanceWalletCard
