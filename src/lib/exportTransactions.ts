import { WalletTransaction } from '@/hooks/useWallet'
import { format } from 'date-fns'
import { isCreditTransaction } from '@/lib/transactionDirection'

const csvCell = (value: unknown): string => {
  let text = String(value ?? '')
  // Prevent spreadsheet formula execution from user-controlled references.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export const exportToCSV = (transactions: WalletTransaction[], filename: string = 'transactions') => {
  const headers = ['Date', 'Type', 'Reference', 'Amount', 'Currency', 'Status']
  const rows = transactions.map(t => {
    const isCredit = isCreditTransaction(t)
    return [
      format(new Date(t.created_at), 'yyyy-MM-dd HH:mm:ss'),
      t.kind.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      t.reference || '',
      isCredit ? Math.abs(t.amount) : -Math.abs(t.amount),
      t.kind === 'quidax_sell' ? 'NGN' : 'NC',
      t.status
    ].map(csvCell).join(',')
  })
  const blob = new Blob([[headers.map(csvCell).join(','), ...rows].join('\\r\\n')], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = `${filename}_${format(new Date(), 'yyyy-MM-dd')}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const generatePDFData = (transactions: WalletTransaction[]) => {
  let totalCredits = 0
  let totalDebits = 0
  const formattedTransactions = transactions.map(t => {
    const isCredit = isCreditTransaction(t)
    const amount = Math.abs(t.amount)
    if (t.kind !== 'quidax_sell') { if (isCredit) totalCredits += amount; else totalDebits += amount }
    return {
      date: format(new Date(t.created_at), 'MMM dd, yyyy'),
      time: format(new Date(t.created_at), 'HH:mm'),
      type: t.kind.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      reference: t.reference || '-',
      amount: t.kind === 'quidax_sell' ? '₦' + amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (isCredit ? '+' : '-') + amount.toLocaleString(),
      currency: t.currency === 'NGN' ? 'NGN' : 'NC',
      isCredit, status: t.status
    }
  })
  return {
    transactions: formattedTransactions,
    summary: { totalCredits, totalDebits, netBalance: totalCredits - totalDebits, count: transactions.length },
    generatedAt: format(new Date(), 'MMMM dd, yyyy HH:mm')
  }
}
