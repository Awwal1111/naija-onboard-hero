import { useState, useCallback, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { Zap, User, Users, ArrowUpRight, ArrowDownLeft, Gift, ChevronRight, Phone, Wifi, TrendingUp, Tv, Wallet, Clock, ShieldCheck } from 'lucide-react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useWallet } from '@/hooks/useWallet'
import { formatNCDisplay } from '@/components/CurrencyDisplay'
import { useQueryClient } from '@tanstack/react-query'
import NaijaLanceWalletCard from '@/components/NaijaLanceWalletCard'
import { DailySigninCard } from '@/components/DailySigninCard'
import { TransactionHistory } from '@/components/TransactionHistory'
import { EscrowPaymentLinkButton } from '@/components/EscrowPaymentLinkButton'
import { Input } from '@/components/ui/input'
import { WithdrawalDialog } from '@/components/WithdrawalDialog'
import { DepositDialog } from '@/components/DepositDialog'
import { VTUAirtimeDialog } from '@/components/VTUAirtimeDialog'
import { VTUDataDialog } from '@/components/VTUDataDialog'
import { BettingFundDialog } from '@/components/BettingFundDialog'
import { VTUElectricityDialog } from '@/components/VTUElectricityDialog'
import { VTUCableTVDialog } from '@/components/VTUCableTVDialog'
import { BottomNavBar } from '@/components/BottomNavBar'

const EnhancedEarn = () => {
  const { balance } = useWallet()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  
  const refreshWallet = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['wallet'] })
    queryClient.invalidateQueries({ queryKey: ['transactions'] })
  }, [queryClient])
  const [showWithdrawDialog, setShowWithdrawDialog] = useState(false)
  const [showDepositDialog, setShowDepositDialog] = useState(false)
  const [showAirtimeDialog, setShowAirtimeDialog] = useState(false)
  const [showDataDialog, setShowDataDialog] = useState(false)
  const [showBettingDialog, setShowBettingDialog] = useState(false)
  const [showElectricityDialog, setShowElectricityDialog] = useState(false)
  const [showCableTVDialog, setShowCableTVDialog] = useState(false)
  const [paymentLinkAmount, setPaymentLinkAmount] = useState('')

  const walletOnly = location.pathname !== '/rewards'
  const searchParams = new URLSearchParams(location.search)
  const requestedTab = searchParams.get('tab')
  const initialTab = walletOnly ? 'wallet' : (requestedTab === 'wallet' || requestedTab === 'bills' ? requestedTab : 'earn')
  const [activeTab, setActiveTab] = useState(initialTab)

  // Home's "Add money" / "Withdraw" buttons land here with ?action=deposit|withdraw.
  useEffect(() => {
    const action = new URLSearchParams(location.search).get('action')
    if (!walletOnly || !action) return
    if (action === 'deposit') setShowDepositDialog(true)
    if (action === 'withdraw') setShowWithdrawDialog(true)
    navigate(location.pathname, { replace: true })
  }, [location.search, location.pathname, walletOnly, navigate])

  const earningMethods = [
    {
      title: 'Referrals',
      description: 'Invite friends and earn ₦50 after profile completion',
      icon: Users,
      reward: '₦50 each',
      path: '/referrals',
      category: 'rewards'
    },
    {
      title: 'Gigs & Services',
      description: 'Offer your professional services and earn directly',
      icon: User,
      reward: 'Set your own price',
      path: '/jobs',
      category: 'services'
    }
  ]

  const billServices = [
    { title: 'Airtime', icon: Phone, onClick: () => setShowAirtimeDialog(true), color: 'text-green-500' },
    { title: 'Data', icon: Wifi, onClick: () => setShowDataDialog(true), color: 'text-blue-500' },
    { title: 'Bet Funding', icon: TrendingUp, onClick: () => setShowBettingDialog(true), color: 'text-orange-500' },
    { title: 'Electricity', icon: Zap, onClick: () => setShowElectricityDialog(true), color: 'text-yellow-500' },
    { title: 'Cable TV', icon: Tv, onClick: () => setShowCableTVDialog(true), color: 'text-purple-500' },
  ]

  const rewardMethods = earningMethods.filter((method) => method.category === 'rewards')
  const serviceMethods = earningMethods.filter((method) => method.category === 'services')

  const renderMethodSection = (title: string, methods: typeof earningMethods) => {
    if (methods.length === 0) return null

    return (
      <div>
        <h3 className="text-sm font-semibold text-muted-foreground mb-3 uppercase tracking-wide">{title}</h3>
        <div className="grid grid-cols-1 gap-3">
          {methods.map((method) => (
            <Card
              key={method.title}
              className="hover:bg-accent/50 transition-colors cursor-pointer border-border/50"
              onClick={() => navigate(method.path)}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-primary/10 rounded-lg shrink-0">
                    <method.icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-foreground">{method.title}</h3>
                    <p className="text-xs text-muted-foreground truncate">{method.description}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">
                    {method.reward}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="container mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
        <div className="text-center py-4 mb-2">
          <h1 className="text-2xl font-bold text-foreground">{walletOnly ? 'Wallet' : 'Rewards'}</h1>
          <p className="text-sm text-muted-foreground">
            {walletOnly ? 'Your money: add, withdraw, get paid and see what happened' : 'Daily rewards and ways to earn extra'}
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsContent value="earn" className="space-y-6 mt-0">
            <DailySigninCard />
            {renderMethodSection('Rewards', rewardMethods)}
            {renderMethodSection('Services', serviceMethods)}
          </TabsContent>

          <TabsContent value="bills" className="space-y-6 mt-0">
            <Card className="border-border/50">
              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground mb-2">Bills & Airtime</h3>
                    <p className="text-sm text-muted-foreground">Opened from Apps so bill services stay separate from your wallet and earn flow.</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate('/mini-apps')}>
                    Open Apps
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  {billServices.map((service) => (
                    <button
                      key={service.title}
                      onClick={service.onClick}
                      className="flex flex-col items-center justify-center p-4 rounded-xl bg-accent/30 hover:bg-accent transition-colors border border-border/50"
                    >
                      <div className={`p-3 rounded-full bg-background mb-2 ${service.color}`}>
                        <service.icon className="h-6 w-6" />
                      </div>
                      <span className="text-sm font-medium text-foreground text-center">{service.title}</span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/50 bg-primary/5">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Available Balance</p>
                    <p className="text-2xl font-bold text-foreground">{formatNCDisplay(balance.withdrawable)}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab('wallet')}>
                    View Wallet
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="wallet" className="space-y-6 mt-0 mx-auto max-w-2xl">
            {/* 1. Balance */}
            <NaijaLanceWalletCard balance={balance} />

            {/* 2. The three things people do with a wallet */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Add money', icon: ArrowDownLeft, onClick: () => setShowDepositDialog(true), primary: true },
                { label: 'Withdraw', icon: ArrowUpRight, onClick: () => setShowWithdrawDialog(true), primary: false },
                { label: 'History', icon: Clock, onClick: () => navigate('/activity-log'), primary: false },
              ].map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={a.onClick}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-2 py-4 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-accent"
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-full ${a.primary ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'}`}>
                    <a.icon className="h-5 w-5" />
                  </span>
                  {a.label}
                </button>
              ))}
            </div>

            {/* 3. Get paid */}
            <section>
              <h3 className="mb-2 px-1 text-sm font-semibold">Get paid safely</h3>
              <Card className="border-border/50">
                <CardContent className="space-y-3 p-4">
                  <p className="text-xs text-muted-foreground">
                    Create a payment link. Your customer pays from their NC wallet and the money is held safely until the work is done.
                  </p>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={paymentLinkAmount}
                    onChange={(event) => setPaymentLinkAmount(event.target.value)}
                    placeholder="Amount in NC"
                  />
                  <EscrowPaymentLinkButton
                    amount={Number(paymentLinkAmount)}
                    note="NaijaLancers SafePay payment request"
                    className="w-full"
                    disabled={!paymentLinkAmount || !Number.isSafeInteger(Number(paymentLinkAmount)) || Number(paymentLinkAmount) <= 0}
                  />
                </CardContent>
              </Card>
            </section>

            {/* 4. More money tools, one tap each */}
            <section className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {[
                { label: 'Payment links & escrow', hint: 'Track money held for jobs', icon: ShieldCheck, path: '/payments' },
                { label: 'Rewards', hint: 'Daily sign-in and referrals', icon: Gift, path: '/rewards' },
              ].map((row) => (
                <button
                  key={row.path}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><row.icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{row.label}</span>
                    <span className="block text-xs text-muted-foreground">{row.hint}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </section>

            {/* 5. Recent activity */}
            <section>
              <h3 className="mb-2 px-1 text-sm font-semibold">Recent transactions</h3>
              <TransactionHistory />
            </section>
          </TabsContent>
        </Tabs>
      </div>

      <DepositDialog open={showDepositDialog} onOpenChange={setShowDepositDialog} />

      <WithdrawalDialog
        open={showWithdrawDialog}
        onOpenChange={setShowWithdrawDialog}
        currentBalance={balance.withdrawable}
      />

      <VTUAirtimeDialog
        open={showAirtimeDialog}
        onOpenChange={setShowAirtimeDialog}
        currentBalance={balance.withdrawable}
        onSuccess={refreshWallet}
      />

      <VTUDataDialog
        open={showDataDialog}
        onOpenChange={setShowDataDialog}
        currentBalance={balance.withdrawable}
        onSuccess={refreshWallet}
      />

      <BettingFundDialog
        open={showBettingDialog}
        onOpenChange={setShowBettingDialog}
        currentBalance={balance.withdrawable}
        onSuccess={refreshWallet}
      />

      <VTUElectricityDialog
        open={showElectricityDialog}
        onOpenChange={setShowElectricityDialog}
        currentBalance={balance.withdrawable}
        onSuccess={refreshWallet}
      />

      <VTUCableTVDialog
        open={showCableTVDialog}
        onOpenChange={setShowCableTVDialog}
        currentBalance={balance.withdrawable}
        onSuccess={refreshWallet}
      />

      <BottomNavBar />
    </div>
  )
}

export default EnhancedEarn