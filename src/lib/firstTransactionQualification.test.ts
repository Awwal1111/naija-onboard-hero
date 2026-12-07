import { describe, expect, it } from 'vitest';
import {
  isQualifyingCryptoDeposit,
  isQualifyingFirstTransaction,
} from './firstTransactionQualification';

describe('isQualifyingFirstTransaction', () => {
  it('accepts a completed incoming deposit', () => {
    expect(isQualifyingFirstTransaction({
      kind: 'deposit',
      amount: 5000,
      status: 'completed',
    })).toBe(true);
  });

  it('accepts money received from another user', () => {
    expect(isQualifyingFirstTransaction({
      kind: 'transfer_in',
      amount: 2500,
      status: 'completed',
    })).toBe(true);
  });

  it('accepts a completed payment received for work', () => {
    expect(isQualifyingFirstTransaction({
      kind: 'payment_received',
      amount: 10000,
      status: 'completed',
    })).toBe(true);
  });

  it('does not count signup bonuses or promotional rewards', () => {
    expect(isQualifyingFirstTransaction({
      kind: 'signup_bonus',
      amount: 50,
      status: 'completed',
    })).toBe(false);
    expect(isQualifyingFirstTransaction({
      kind: 'referral_bonus',
      amount: 100,
      status: 'completed',
    })).toBe(false);
  });

  it('does not count pending deposits or outgoing transfers', () => {
    expect(isQualifyingFirstTransaction({
      kind: 'deposit',
      amount: 5000,
      status: 'pending',
    })).toBe(false);
    expect(isQualifyingFirstTransaction({
      kind: 'transfer_out',
      amount: -500,
      status: 'completed',
    })).toBe(false);
  });
});

describe('isQualifyingCryptoDeposit', () => {
  it('accepts only completed positive crypto deposits', () => {
    expect(isQualifyingCryptoDeposit({
      transaction_type: 'deposit',
      status: 'completed',
      nc_amount: 5000,
    })).toBe(true);
    expect(isQualifyingCryptoDeposit({
      transaction_type: 'deposit',
      status: 'pending',
      nc_amount: 5000,
    })).toBe(false);
    expect(isQualifyingCryptoDeposit({
      transaction_type: 'withdrawal',
      status: 'completed',
      nc_amount: 5000,
    })).toBe(false);
  });
});
