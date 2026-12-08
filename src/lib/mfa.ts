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