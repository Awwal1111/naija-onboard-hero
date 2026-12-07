// Pure helpers for one-time codes and secret comparison.
// Kept free of Deno-only imports so they can be unit tested anywhere.

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const encoder = new TextEncoder();

/** Constant-time string comparison (length difference is folded into the result). */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/** Cryptographically secure, unbiased 6-digit code (100000-999999). */
export function generateOtp(): string {
  const range = 900000;
  const space = 4294967296;
  const limit = space - (space % range); // reject values that would bias the modulo
  const buf = new Uint32Array(1);
  let n: number;
  do {
    crypto.getRandomValues(buf);
    n = buf[0];
  } while (n >= limit);
  return String(100000 + (n % range));
}

/** Codes are stored hashed and bound to the user and phone number they were issued for. */
export async function hashOtp(userId: string, phone: string, code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`${userId}:${phone}:${code}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** E.164-style number: optional +, 7-15 digits. */
export function isValidPhone(value: unknown): value is string {
  return typeof value === "string" && /^\+?[0-9]{7,15}$/.test(value);
}

export function isValidOtpFormat(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{6}$/.test(value);
}
