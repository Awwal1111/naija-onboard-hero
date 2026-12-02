import { WalletTransaction } from '@/hooks/useWallet'
import { format } from 'date-fns'

export const isCreditTransaction = (transaction: Pick<WalletTransaction, 'kind' | 'amount'>): boolean => {
  // Wallet transaction amounts are signed. Trust the recorded sign first.
  if (Number.isFinite(transaction.amount) && transaction.amount !== 0) return transaction.amount > 0
  const kind = (transaction.kind || '').toLowerCase()
  return kind === 'credit' || kind === 'transfer_in' || kind.includes('win') ||
    kind.includes('received') || kind.includes('reward') || kind.includes('deposit')
}

const csvCell = (value: unknown): string => {
  let text = String(value ?? '')
  // Prevent spreadsheet formula execution from user-controlled references.
  if (/^[\\s\\u0000-\\u001f]*[=+@-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export const exportToCSV = (transactions: WalletTransaction[], filename: string = 'transactions') => {
  const headers = ['Date', 'Type', 'Reference', 'Amount (NC)', 'Status']
  const rows = transactions.map(t => {
    const isCredit = isCreditTransaction(t)
    return [
      format(new Date(t.created_at), 'yyyy-MM-dd HH:mm:ss'),
      t.kind.replace(/_/g, ' ').replace(/\\b\\w/g, l => l.toUpperCase()),
      t.reference || '',
      isCredit ? Math.abs(t.amount) : -Math.abs(t.amount),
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
    if (isCredit) totalCredits += amount
    else totalDebits += amount
    return {
      date: format(new Date(t.created_at), 'MMM dd, yyyy'),
      time: format(new Date(t.created_at), 'HH:mm'),
      type: t.kind.replace(/_/g, ' ').replace(/\\b\\w/g, l => l.toUpperCase()),
      reference: t.reference || '-',
      amount: isCredit ? `+${amount.toLocaleString()}` : `-${amount.toLocaleString()}`,
      isCredit, status: t.status
    }
  })
  return {
    transactions: formattedTransactions,
    summary: { totalCredits, totalDebits, netBalance: totalCredits - totalDebits, count: transactions.length },
    generatedAt: format(new Date(), 'MMMM dd, yyyy HH:mm')
  }
}
