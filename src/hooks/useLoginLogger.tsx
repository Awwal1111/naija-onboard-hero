import { useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

const detectDeviceInfo = () => {
  const ua = navigator.userAgent;

  let deviceType = 'desktop';
  if (/Mobi|Android/i.test(ua)) deviceType = 'mobile';
  else if (/Tablet|iPad/i.test(ua)) deviceType = 'tablet';

  let browser = 'Unknown';
  if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('Opera') || ua.includes('OPR')) browser = 'Opera';

  let os = 'Unknown';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  return { deviceType, browser, os, userAgent: ua };
};

// A random per-install identifier, not a fingerprint or authentication factor.
// The server stores only a user-scoped SHA-256 hash of this value.
const getOrCreateDeviceId = (): string | null => {
  try {
    const storageKey = 'naijalancers_device_id';
    const existing = window.localStorage.getItem(storageKey);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;

    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    window.localStorage.setItem(storageKey, id);
    return id;
  } catch {
    // Private browsing/storage restrictions should not prevent login.
    return null;
  }
};

/**
 * Callable login logger. Device IDs are only a convenience signal:
 * they can be cleared/copied and must never be used to authenticate users.
 */
export const useLoginLogger = () => {
  const loggedRef = useRef(false);

  const logLogin = useCallback(async (loginMethod: string = 'email') => {
    if (loggedRef.current) return;
    loggedRef.current = true;

    try {
      const device = detectDeviceInfo();
      const deviceId = getOrCreateDeviceId();

      // Fire and forget - security logging/alerts must not block sign-in.
      supabase.functions.invoke('log-login', {
        body: {
          device_id: deviceId,
          user_agent: device.userAgent,
          device_type: device.deviceType,
          browser: device.browser,
          os: device.os,
          login_method: loginMethod,
        },
      }).catch(e => console.warn('Login logging failed:', e));
    } catch (e) {
      console.warn('Login logging failed:', e);
    }
  }, []);

  const resetLogger = useCallback(() => {
    loggedRef.current = false;
  }, []);

  return { logLogin, resetLogger };
};
