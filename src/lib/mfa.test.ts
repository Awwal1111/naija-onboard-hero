import { describe, expect, it } from 'vitest'
import { getFactorRequiringChallenge, normalizeMfaRecoveryCode } from './mfa'

describe('getFactorRequiringChallenge', () => {
  const verified = { id: 'verified-factor', status: 'verified' }
  const pending = { id: 'pending-factor', status: 'unverified' }

  it('does not request a code when the user has no authenticator', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal1' },
      { totp: [] },
    )).toBeNull()
  })

  it('does not request a code when factor data is absent or null', () => {
    expect(getFactorRequiringChallenge({ currentLevel: 'aal1', nextLevel: 'aal2' }, undefined)).toBeNull()
    expect(getFactorRequiringChallenge({ currentLevel: 'aal1', nextLevel: 'aal2' }, { totp: null })).toBeNull()
  })

  it('does not request a code for an unfinished, unverified setup', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal1' },
      { totp: [pending] },
    )).toBeNull()
  })

  it('does not request a code for a verified factor unless Supabase requires AAL2', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal1' },
      { totp: [verified] },
    )).toBeNull()
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1' },
      { totp: [verified] },
    )).toBeNull()
  })

  it('requests a code for a verified authenticator at AAL1 when AAL2 is required', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal2' },
      { totp: [verified] },
    )).toEqual(verified)
  })

  it('does not request another code after the session reaches AAL2', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal2', nextLevel: 'aal2' },
      { totp: [verified] },
    )).toBeNull()
  })

  it('selects a verified factor when an unfinished factor is also present', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal2' },
      { totp: [pending, verified] },
    )).toEqual(verified)
  })
})

describe('normalizeMfaRecoveryCode', () => {
  it('normalizes lowercase codes and surrounding whitespace', () => {
    expect(normalizeMfaRecoveryCode('  abcd-efgh-jklm  ')).toBe('ABCD-EFGH-JKLM')
  })

  it('accepts the supported 12-character recovery code format', () => {
    expect(normalizeMfaRecoveryCode('2345-6789-ABCD')).toBe('2345-6789-ABCD')
  })

  it.each(['', 'ABCD-EFGH', 'ABCD-EFGH-JK', 'ABCD_EFGH_JKLM', 'ABCD-EFGH-IJKL', 'ABCD-EFGH-0KLM', 'ABCD-EFGH-JKLM-'])(
    'rejects malformed recovery code: %s',
    (code) => expect(normalizeMfaRecoveryCode(code)).toBeNull(),
  )
})
