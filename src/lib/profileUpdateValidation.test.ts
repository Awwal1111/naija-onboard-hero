import { describe, expect, it } from 'vitest';
import { validateUserProfileUpdates } from './profileUpdateValidation';

describe('validateUserProfileUpdates', () => {
  it('accepts the profile fields used by profile editing and onboarding', () => {
    expect(validateUserProfileUpdates({
      full_name: 'A user',
      profession: 'Designer',
      bio: 'Profile bio',
      phone_number: '08000000000',
      country_code: 'Nigeria',
      state_name: 'Niger',
      lga_name: 'Kontagora',
      area: 'Town',
      whatsapp_number: '08000000000',
      facebook_url: 'https://facebook.com/example',
      google_meet_link: 'https://meet.google.com/example',
      sms_job_alerts: true,
      open_to_work: true,
      profile_picture_url: 'https://example.com/avatar.png',
      user_mode: 'both',
      onboarding_completed: true,
    })).toBeNull();
  });

  it.each([
    'wallet_balance',
    'balance_withdrawable',
    'is_expert',
    'expert_verified_at',
    'is_premium',
    'premium_expires_at',
    'verification_level',
    'risk_score',
    'average_rating',
    'transaction_pin',
    'encrypted_wallet',
    'user_id',
    'account_type',
  ])('rejects protected or separately managed field: %s', (field) => {
    expect(validateUserProfileUpdates({ [field]: 'attacker-controlled' }))
      .toContain(field);
  });

  it('rejects an empty update', () => {
    expect(validateUserProfileUpdates({})).toBe('No profile changes provided');
  });

  it('rejects a mixed update rather than silently accepting the safe subset', () => {
    expect(validateUserProfileUpdates({
      full_name: 'A user',
      wallet_balance: 999999,
    })).toContain('wallet_balance');
  });
});
