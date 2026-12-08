export interface TotpFactorLike {
  id: string
  status: string
  friendly_name?: string | null
}

export interface MfaAssuranceLike {
  currentLevel?: string | null
  nextLevel?: string | null
}

export interface MfaFactorsLike {
  totp?: readonly TotpFactorLike[] | null
}

export function getFactorRequiringChallenge(
  assurance: MfaAssuranceLike | null | undefined,
  factors: MfaFactorsLike | null | undefined,
): TotpFactorLike | null {
  const verifiedFactor = factors?.totp?.find((factor) => factor.status === 'verified')
  if (!verifiedFactor || assurance?.currentLevel === 'aal2' || assurance?.nextLevel !== 'aal2') return null
  return verifiedFactor
}

/** Normalize and validate a one-time MFA recovery code before sending it to the server. */
export function normalizeMfaRecoveryCode(value: string): string | null {
  const normalized = value.trim().toUpperCase()
  return /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){2}$/.test(normalized) ? normalized : null
}
