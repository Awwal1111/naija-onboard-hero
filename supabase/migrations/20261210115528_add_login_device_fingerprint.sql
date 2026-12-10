-- Add a privacy-conscious, user-scoped device recognition signal.
-- Raw client device IDs are never stored; log-login stores only a SHA-256 hash.
ALTER TABLE public.login_history
  ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;

CREATE INDEX IF NOT EXISTS idx_login_history_user_device_fingerprint
  ON public.login_history (user_id, device_fingerprint)
  WHERE device_fingerprint IS NOT NULL;
