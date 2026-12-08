import { describe, expect, it } from 'vitest'
import { getFactorRequiringChallenge } from './mfa'

describe('getFactorRequiringChallenge', () => {
  it('does not request a code when the user has no authenticator', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal1' },
      { totp: [] },
    )).toBeNull()
  })

  it('does not request a code for an unfinished, unverified setup', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal1' },
      { totp: [{ id: 'pending-factor', status: 'unverified' }] },
    )).toBeNull()
  })

  it('requests a code for a verified authenticator at AAL1', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal1', nextLevel: 'aal2' },
      { totp: [{ id: 'verified-factor', status: 'verified' }] },
    )).toEqual({ id: 'verified-factor', status: 'verified' })
  })

  it('does not request another code after the session reaches AAL2', () => {
    expect(getFactorRequiringChallenge(
      { currentLevel: 'aal2', nextLevel: 'aal2' },
      { totp: [{ id: 'verified-factor', status: 'verified' }] },
    )).toBeNull()
  })
})