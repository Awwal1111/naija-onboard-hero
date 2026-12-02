import type { WalletTransaction } from '@/hooks/useWallet'

export const isCreditTransaction = (transaction: Pick<WalletTransaction, 'kind' | 'amount'>): boolean => {
  // Wallet transaction amounts are signed. Trust the recorded sign first.
  if (Number.isFinite(transaction.amount) && transaction.amount !== 0) return transaction.amount > 0
  const kind = (transaction.kind || '').toLowerCase()
  return kind === 'credit' || kind === 'transfer_in' || kind.includes('win') ||
    kind.includes('received') || kind.includes('reward') || kind.includes('deposit')
}

