import { useState } from 'react';
import { Link2, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface EscrowPaymentLinkButtonProps {
  amount: number;
  note?: string;
  disabled?: boolean;
  className?: string;
}

/** Reusable seller-side share link control for SafePay escrow entry points. */
export function EscrowPaymentLinkButton({
  amount, note, disabled = false, className,
}: EscrowPaymentLinkButtonProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const createLink = async () => {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      toast.error('Enter a valid whole-number NC amount first.');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await (supabase as any).rpc('create_safepay_payment_link', {
        p_amount: amount,
        p_note: note?.trim() || null,
        p_expires_hours: 168,
      });
      if (error) throw error;
      if (!data?.success || !data?.short_code) {
        throw new Error(data?.error || 'Could not create payment link.');
      }
      const url = `${window.location.origin}/escrow/pay/${data.short_code}`;
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        toast.success('SafePay link created and copied.');
        window.setTimeout(() => setCopied(false), 2500);
      } catch {
        toast.success(`SafePay link created: ${url}`);
      }
    } catch (error: any) {
      toast.error(error?.message || 'Could not create payment link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button type="button" variant="outline" className={className} onClick={createLink}
      disabled={disabled || busy || !Number.isSafeInteger(amount) || amount <= 0}>
      {copied ? <Check className="h-4 w-4 mr-2" /> : <Link2 className="h-4 w-4 mr-2" />}
      {busy ? 'Creating link…' : copied ? 'Link copied' : 'Create shareable payment link'}
    </Button>
  );
}
