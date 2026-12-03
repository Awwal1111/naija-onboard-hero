import React, { useState } from 'react'\nimport { useNavigate } from 'react-router-dom'
import { Plus, Minus, Eye, EyeOff, Send, QrCode, Link as LinkIcon, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BrandButton } from '@/components/ui/brand-button'
import { useWallet, WalletBalance } from '@/hooks/useWallet'
import { useCurrency, CURRENCIES, CurrencyCode } from '@/hooks/useCurrency'
import { useCeloWallet } from '@/hooks/useCeloWallet'
import { useLanguage } from '@/hooks/useLanguage'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DepositDialog } from './DepositDialog'
import { WithdrawalDialog } from './WithdrawalDialog'
import { TransferDialog } from './TransferDialog'
import { WalletQRSheet } from './WalletQRSheet'
import { CreatePaymentLinkDialog } from './CreatePaymentLinkDialog'

export const WalletCard = () => {
  const navigate = useNavigate()\n  const { balance, loading } = useWallet()
  const { address: celoAddress } = useCeloWallet()
  const { currency, setCurrency, formatPreferred, ratesAvailable } = useCurrency()
  const { t } = useLanguage()
  const [showBalance, setShowBalance] = useState(true)
  const [showDeposit, setShowDeposit] = useState(false)
  const [showWithdrawal, setShowWithdrawal] = useState(false)
  const [showTransfer, setShowTransfer] = useState(false)
  const [showQR, setShowQR] = useState(false)
  const [showPayLink, setShowPayLink] = useState(false)

  const formatBalance = (amount: number) => formatPreferred(amount, false)

  const formatSecondary = (amount: number) => {
    if (currency === 'NC') return '1 NC = ₦1'
    if (currency === 'NGN') return `NC ${amount.toLocaleString()} (accounting amount)`
    return ratesAvailable ? `NC ${amount.toLocaleString()} (accounting amount)` : 'USDT reference unavailable — showing NC balance'
  }

  return (
    <>
      <Card className="bg-gradient-to-br from-primary to-primary-glow border-none text-white">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg font-medium text-white/90">{t('wallet.balance')}</CardTitle>
            <div className="flex items-center gap-1">
              <Select
                value={currency}
                onValueChange={(v) => setCurrency(v as CurrencyCode)}
              >
                <SelectTrigger
                  className="h-7 px-2 w-auto gap-1 bg-white/10 border-white/20 text-white text-xs hover:bg-white/20 focus:ring-0"
                  aria-label="Display currency"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {Object.values(CURRENCIES).map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      <span className="mr-1">{c.flag}</span>
                      {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                onClick={() => setShowBalance(!showBalance)}
                className="p-1 hover:bg-white/10 rounded"
                aria-label="Toggle balance visibility"
              >
                {showBalance ? (
                  <EyeOff className="h-4 w-4 text-white/70" />
                ) : (
                  <Eye className="h-4 w-4 text-white/70" />
                )}
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-4">
            <div>
              <div className="text-3xl font-bold text-white">
                {loading ? (
                  <div className="animate-pulse bg-white/20 h-8 w-32 rounded"></div>
                ) : showBalance ? (
                  formatBalance(balance.total)
                ) : (
                  '****'
                )}
              </div>
              {showBalance && !loading && (
                <div className="text-sm text-white/70">
                  {formatSecondary(balance.total)}
                </div>
              )}
            </div>

            {showBalance && balance.escrow_hold > 0 && (
              <div className="text-xs text-white/70 bg-white/10 rounded px-2 py-1">
                🔒 Escrow Hold: NC {balance.escrow_hold.toLocaleString()}
                <p className="text-[10px] mt-0.5">Locked in SafePay transactions</p>
              </div>
            )}
            
            <div className="grid grid-cols-3 gap-2">
              <BrandButton
                variant="outline"
                size="sm"
                onClick={() => setShowDeposit(true)}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
              >
                <Plus className="h-4 w-4 mr-1" />
                {t('wallet.deposit')}
              </BrandButton>
              <BrandButton
                variant="outline"
                size="sm"
                onClick={() => setShowTransfer(true)}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
              >
                <Send className="h-4 w-4 mr-1" />
                {t('wallet.transfer')}
              </BrandButton>
              <BrandButton
                variant="outline"
                size="sm"
                onClick={() => setShowWithdrawal(true)}
                disabled={balance.withdrawable < 100}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20 disabled:opacity-50"
              >
                <Minus className="h-4 w-4 mr-1" />
                {t('wallet.withdraw')}
              </BrandButton>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <BrandButton
                variant="outline"
                size="sm"
                onClick={() => setShowQR(true)}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
              >
                <QrCode className="h-4 w-4 mr-1" />
                Receive / Scan
              </BrandButton>
              <BrandButton
                variant="outline"
                size="sm"
                onClick={() => setShowPayLink(true)}
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
              >
                <LinkIcon className="h-4 w-4 mr-1" />
                Payment Link
              </BrandButton>
            </div>

            <BrandButton variant="outline" size="sm" onClick={() => navigate('/payments')} className="w-full bg-white/10 border-white/20 text-white hover:bg-white/20">\n              <ShieldCheck className="h-4 w-4 mr-2" /> Manage Payment Links & Escrow\n            </BrandButton>\n\n            {balance.withdrawable < 100 && (
              <p className="text-xs text-white/70">
                Minimum withdrawal: {formatPreferred(100, true)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <DepositDialog 
        open={showDeposit} 
        onOpenChange={setShowDeposit} 
      />
      <TransferDialog 
        open={showTransfer} 
        onOpenChange={setShowTransfer}
      />
      <WithdrawalDialog 
        open={showWithdrawal} 
        onOpenChange={setShowWithdrawal}
        currentBalance={balance.withdrawable}
      />
      <WalletQRSheet
        open={showQR}
        onOpenChange={setShowQR}
        receiveAddress={celoAddress || null}
      />
      <CreatePaymentLinkDialog
        open={showPayLink}
        onOpenChange={setShowPayLink}
      />
    </>
  )
}