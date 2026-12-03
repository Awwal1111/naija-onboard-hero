import React, { useEffect, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowUpRight, ArrowDownLeft, Clock, CheckCircle, XCircle, ChevronRight, Download, FileText, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { useWallet, WalletTransaction } from '@/hooks/useWallet'
import { TransactionDetailDialog } from './TransactionDetailDialog'
import { AllTransactionsDialog } from './AllTransactionsDialog'
import { BrandButton } from './ui/brand-button'
import { exportToCSV, generatePDFData } from '@/lib/exportTransactions'
import { pdf } from '@react-pdf/renderer'
import TransactionsPDFDocument from './TransactionsPDFDocument'
import { useToast } from '@/hooks/use-toast'
import { format } from 'date-fns'
import { formatNCDisplay } from '@/components/CurrencyDisplay'

type PaymentLinkActivity = { id: string; amount: number; note: string | null; status: string; created_at: string; expires_at: string | null; kind: 'Standard' | 'SafePay' };

export const TransactionHistory = ({ compact = false }: { compact?: boolean }) => {
  const { user } = useAuth()
  const [paymentLinkActivity, setPaymentLinkActivity] = useState<PaymentLinkActivity[]>([])
  const { toast } = useToast()
  const { transactions, loading, refreshTransactions: fetchTransactions } = useWallet()
  const [selectedTransaction, setSelectedTransaction] = useState<WalletTransaction | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [allTransactionsOpen, setAllTransactionsOpen] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    if (!user) { setPaymentLinkActivity([]); return }
    let alive = true
    Promise.all([
      supabase.from('payment_requests').select('id,amount,note,status,created_at,expires_at').eq('creator_user_id', user.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('safepay_payment_links').select('id,amount,note,status,created_at,expires_at').eq('seller_id', user.id).order('created_at', { ascending: false }).limit(20),
    ]).then(([standard, safe]) => {
      if (!alive) return
      const rows: PaymentLinkActivity[] = [
        ...(standard.data || []).map((r: any) => ({ ...r, kind: 'Standard' as const })),
        ...(safe.data || []).map((r: any) => ({ ...r, kind: 'SafePay' as const })),
      ]
      setPaymentLinkActivity(rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 10))
    }).catch(error => console.warn('[transaction-history] Payment link activity load failed:', error))
    return () => { alive = false }
  }, [user?.id])

  const handleTransactionClick = (transaction: WalletTransaction) => {
    setSelectedTransaction(transaction)
    setDialogOpen(true)
  }

  const handleManualSync = async () => {
    setIsSyncing(true)
    try {
      await fetchTransactions()
      toast({ title: 'Transactions synced successfully' })
    } catch (error) {
      console.error('Sync error:', error)
      toast({ title: 'Failed to sync transactions', variant: 'destructive' })
    } finally {
      setIsSyncing(false)
    }
  }

  const getTransactionIcon = (type: string) => {
    return type === 'credit' ? (
      <ArrowDownLeft className="h-4 w-4 text-green-500" />
    ) : (
      <ArrowUpRight className="h-4 w-4 text-red-500" />
    )
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />
      default:
        return <Clock className="h-4 w-4 text-gray-500" />
    }
  }

  const getStatusBadge = (status: string) => {
    const variants = {
      completed: 'bg-green-100 text-green-800',
      pending: 'bg-yellow-100 text-yellow-800',
      failed: 'bg-red-100 text-red-800'
    }
    
    return (
      <Badge className={`text-xs ${variants[status as keyof typeof variants] || 'bg-gray-100 text-gray-800'}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    )
  }

  const formatAmount = (amount: number) => {
    return formatNCDisplay(Math.abs(amount))
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="flex items-center space-x-3">
                  <div className="rounded-full bg-gray-200 h-8 w-8"></div>
                  <div className="flex-1 space-y-1">
                    <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                    <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                  </div>
                  <div className="h-4 bg-gray-200 rounded w-16"></div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  const handleExportCSV = () => {
    if (transactions.length === 0) {
      toast({ title: 'No transactions to export', variant: 'destructive' })
      return
    }
    exportToCSV(transactions, 'naijalancers_transactions')
    toast({ title: 'CSV exported successfully' })
  }

  const handleExportPDF = async () => {
    if (transactions.length === 0) {
      toast({ title: 'No transactions to export', variant: 'destructive' })
      return
    }
    
    try {
      const pdfData = generatePDFData(transactions)
      const blob = await pdf(<TransactionsPDFDocument data={pdfData} />).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `naijalancers_transactions_${format(new Date(), 'yyyy-MM-dd')}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      toast({ title: 'PDF exported successfully' })
    } catch (error) {
      console.error('PDF export error:', error)
      toast({ title: 'Failed to export PDF', variant: 'destructive' })
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-base">Recent activity</CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="h-8 w-8"
            title="Refresh"
            aria-label="Refresh transactions"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </Button>
          {!compact && transactions.length > 0 && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleExportCSV}
                title="Export CSV"
              >
                <FileSpreadsheet className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={handleExportPDF}
                title="Export PDF"
              >
                <FileText className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {transactions.length === 0 && (compact || paymentLinkActivity.length === 0) ? (
          <div className="text-center py-6">
            <p className="text-text-secondary text-sm">No transactions yet</p>
            <p className="text-text-secondary text-xs mt-1">
              Your transaction history will appear here
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {transactions.slice(0, compact ? 4 : 5).map((transaction) => {
                const isCredit = transaction.kind === 'credit' || 
                               transaction.kind.includes('win') || 
                               transaction.kind.includes('received') ||
                               transaction.kind.includes('reward') ||
                               transaction.kind.includes('deposit') ||
                               transaction.kind === 'transfer_in' ||
                               transaction.kind === 'fundraising_release' ||
                               transaction.kind === 'refund' ||
                               transaction.kind === 'crypto_deposit' ||
                               transaction.amount > 0
                
                const isDebit = transaction.kind === 'withdrawal' ||
                              transaction.kind === 'transfer_out' ||
                              transaction.kind.includes('loss') ||
                              transaction.kind.includes('payment_sent') ||
                              transaction.kind === 'crypto_withdrawal' ||
                              transaction.amount < 0
                
                return (
                  <button
                    key={transaction.id}
                    onClick={() => handleTransactionClick(transaction)}
                    className="w-full flex items-center justify-between p-4 hover:bg-accent/70 active:bg-accent rounded-xl transition-all duration-200 group border border-transparent hover:border-border"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                        isCredit ? 'bg-green-500/10' : isDebit ? 'bg-red-500/10' : 'bg-gray-500/10'
                      }`}>
                        {isCredit ? (
                          <ArrowDownLeft className="h-5 w-5 text-green-500" />
                        ) : isDebit ? (
                          <ArrowUpRight className="h-5 w-5 text-red-500" />
                        ) : (
                          <Clock className="h-5 w-5 text-gray-500" />
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0 text-left">
                        <p className="font-medium text-sm truncate">{transaction.reference}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <p className="text-xs text-muted-foreground">
                            {new Date(transaction.created_at).toLocaleDateString()}
                          </p>
                          {getStatusBadge(transaction.status)}
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <div className="text-right">
                        <p className={`font-semibold text-sm whitespace-nowrap ${
                          isCredit ? 'text-green-500' : isDebit ? 'text-red-500' : 'text-gray-500'
                        }`}>
                          {isCredit ? '+' : isDebit ? '-' : ''}{Math.abs(transaction.amount).toLocaleString()} NC
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </button>
                )
              })}
            </div>
            
            {transactions.length > (compact ? 4 : 5) && (
              <div className="text-center pt-4">
                <BrandButton 
                  variant="outline" 
                  size="sm"
                  onClick={() => setAllTransactionsOpen(true)}
                  className="w-full"
                >
                  See all transactions
                </BrandButton>
              </div>
            )}

            <TransactionDetailDialog
              transaction={selectedTransaction}
              open={dialogOpen}
              onOpenChange={setDialogOpen}
            />

            <AllTransactionsDialog
              open={allTransactionsOpen}
              onOpenChange={setAllTransactionsOpen}
            />
          </>
        )}
        {!compact && paymentLinkActivity.length > 0 && (
          <div className="mt-5 space-y-2">
            <p className="text-sm font-semibold">Payment links</p>
            {paymentLinkActivity.slice(0, 3).map(item => {
              const expired = item.status === 'pending' && !!item.expires_at && new Date(item.expires_at) <= new Date()
              const status = expired ? 'expired' : item.status === 'funded' ? 'paid' : item.status
              return (
                <div key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.note || `${item.kind} payment request`}</p>
                    <p className="text-xs text-muted-foreground">{item.kind} link created · {new Date(item.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold">{formatNCDisplay(Number(item.amount))}</p>
                    <Badge className={`text-xs ${status === 'paid' ? 'bg-green-100 text-green-800' : status === 'expired' || status === 'cancelled' ? 'bg-muted text-muted-foreground' : 'bg-yellow-100 text-yellow-800'}`}>{status.charAt(0).toUpperCase() + status.slice(1)}</Badge>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
