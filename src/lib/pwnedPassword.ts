/**
 * Checks a password against Have I Been Pwned's Pwned Passwords range API.
 * Only the first five characters of the SHA-1 hash leave this device.
 *
 * This is a client-side screening layer, not a server-enforced Supabase policy.
 */
export type PwnedPasswordResult =
  | { status: 'safe' }
  | { status: 'compromised'; occurrences: number }
  | { status: 'unavailable' }

export async function checkPwnedPassword(password: string): Promise<PwnedPasswordResult> {
  try {
    const bytes = new TextEncoder().encode(password)
    const digest = await crypto.subtle.digest('SHA-1', bytes)
    const hash = Array.from(new Uint8Array(digest))
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()

    const prefix = hash.slice(0, 5)
    const suffix = hash.slice(5)

    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: 'GET',
      headers: { 'Add-Padding': 'true' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) return { status: 'unavailable' }

    const rows = (await response.text()).split(/\r?\n/)
    let validRows = 0
    for (const row of rows) {
      const separator = row.indexOf(':')
      if (separator < 0) continue
      const candidateSuffix = row.slice(0, separator).trim().toUpperCase()
      const countText = row.slice(separator + 1).trim()
      if (!/^[A-F0-9]{35}$/.test(candidateSuffix) || !/^\d+$/.test(countText)) continue
      validRows += 1
      if (candidateSuffix === suffix) {
        return { status: 'compromised', occurrences: Number.parseInt(countText, 10) }
      }
    }

    // An empty or malformed 200 response must not be mistaken for a clean password.
    return validRows > 0 ? { status: 'safe' } : { status: 'unavailable' }
  } catch {
    // Crypto, network, timeout, or browser errors must never silently approve a password.
    return { status: 'unavailable' }
  }
}
