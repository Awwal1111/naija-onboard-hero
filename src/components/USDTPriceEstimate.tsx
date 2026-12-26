import React from 'react';
import { useCurrency } from '@/hooks/useCurrency';

interface USDTPriceEstimateProps {
  amount: number;
  className?: string;
}

/**
 * Indicative display-only conversion. Never use this estimate for checkout,
 * order totals, escrow, wallet balances, or settlement.
 */
export function USDTPriceEstimate({ amount, className = '' }: USDTPriceEstimateProps) {
  const { getRate, ratesAvailable, rateUpdatedAt } = useCurrency();
  const rate = getRate('USDT');

  if (!Number.isFinite(amount) || amount <= 0) return null;

  return (
    <div className={`text-xs text-muted-foreground ${className}`} aria-live="polite">
      {ratesAvailable && Number.isFinite(rate) && rate > 0 ? (
        <>
          <span className="font-medium text-foreground">
            ≈ USDT {(amount / rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="block">
            Indicative rate: 1 USDT ≈ ₦{rate.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
            {rateUpdatedAt ? ` · Updated ${new Date(rateUpdatedAt).toLocaleString()}` : ''}
          </span>
        </>
      ) : (
        <span>USDT estimate temporarily unavailable · Price remains in Naira</span>
      )}
      <span className="block">Estimate only; actual price and payment remain in Naira.</span>
    </div>
  );
}
