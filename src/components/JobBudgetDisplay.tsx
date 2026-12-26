import { Coins } from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";

interface JobBudgetDisplayProps {
  min?: number | null;
  max?: number | null;
  className?: string;
}

const formatNaira = (amount: number) =>
  `₦${amount.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

const formatUsdt = (amount: number) =>
  `USDT ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function JobBudgetDisplay({ min, max, className = "" }: JobBudgetDisplayProps) {
  const { getRate, ratesAvailable } = useCurrency();
  const low = min ?? max;
  const high = max ?? min;

  if (low == null && high == null) return null;

  const nairaRange = low != null && high != null && low !== high
    ? `${formatNaira(low)} – ${formatNaira(high)}`
    : formatNaira((high ?? low)!);

  const usdtRate = getRate("USDT");
  const hasUsdtEstimate = ratesAvailable && Number.isFinite(usdtRate) && usdtRate > 0;
  const usdtRange = hasUsdtEstimate
    ? low != null && high != null && low !== high
      ? `${formatUsdt(low / usdtRate)} – ${formatUsdt(high / usdtRate)}`
      : formatUsdt((high ?? low)! / usdtRate)
    : null;

  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`}>
      <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="font-medium">{nairaRange}</span>
      {usdtRange && (
        <span className="w-full text-xs text-muted-foreground sm:w-auto">
          ≈ {usdtRange} <span>(indicative estimate)</span>
        </span>
      )}
    </div>
  );
}
