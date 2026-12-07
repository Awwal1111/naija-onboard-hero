/**
 * Only genuine, completed incoming funds count as a user's first transaction.
 * Signup/referral/task bonuses, pending entries, outgoing debits and wallet
 * balances are deliberately excluded.
 */
const QUALIFYING_INCOMING_KINDS = new Set([
  'deposit',
  'crypto_deposit',
  'quidax_deposit',
  'on_ramp',
  'transfer_in',
  'payment_received',
  'job_payment',
  'gig_payment',
  'escrow_release',
]);

export interface FirstTransactionCandidate {
  kind?: string | null;
  amount?: number | null;
  status?: string | null;
}

export const isQualifyingFirstTransaction = (
  transaction: FirstTransactionCandidate,
): boolean => {
  const kind = String(transaction.kind || '').trim().toLowerCase();
  const amount = Number(transaction.amount);
  const status = String(transaction.status || '').trim().toLowerCase();

  return status === 'completed'
    && Number.isFinite(amount)
    && amount > 0
    && QUALIFYING_INCOMING_KINDS.has(kind);
};

export const isQualifyingCryptoDeposit = (transaction: {
  transaction_type?: string | null;
  status?: string | null;
  nc_amount?: number | null;
}): boolean => (
  String(transaction.transaction_type || '').trim().toLowerCase() === 'deposit'
  && String(transaction.status || '').trim().toLowerCase() === 'completed'
  && Number(transaction.nc_amount) > 0
);
