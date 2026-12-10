import { describe, expect, it } from 'vitest'
import { matchesGigSellerLocation, normalizeLocationFilter } from './gigLocationFilters'

describe('normalizeLocationFilter', () => {
  it('ignores case, spaces and punctuation', () => {
    expect(normalizeLocationFilter('  Niger State ')).toBe('nigerstate')
    expect(normalizeLocationFilter('Ajeromi-Ifelodun')).toBe('ajeromiifelodun')
  })
})

describe('matchesGigSellerLocation', () => {
  const seller = {
    seller_state: 'Niger',
    seller_lga: 'Kontagora',
    seller_area: 'Central Market Community',
  }

  it('matches the selected state', () => {
    expect(matchesGigSellerLocation(seller, 'niger', '')).toBe(true)
    expect(matchesGigSellerLocation(seller, 'Kano', '')).toBe(false)
  })

  it('matches a community or LGA name', () => {
    expect(matchesGigSellerLocation(seller, 'all', 'Kontagora')).toBe(true)
    expect(matchesGigSellerLocation(seller, 'all', 'Central Market')).toBe(true)
    expect(matchesGigSellerLocation(seller, 'all', 'Minna')).toBe(false)
  })

  it('requires state and community filters to both match', () => {
    expect(matchesGigSellerLocation(seller, 'Niger', 'Kontagora')).toBe(true)
    expect(matchesGigSellerLocation(seller, 'Kano', 'Kontagora')).toBe(false)
  })

  it('does not match missing seller location when a location is selected', () => {
    expect(matchesGigSellerLocation({}, 'Niger', '')).toBe(false)
    expect(matchesGigSellerLocation({}, 'all', 'Kontagora')).toBe(false)
  })

  it('shows gigs from every location when no location filter is selected', () => {
    expect(matchesGigSellerLocation({}, 'all', '')).toBe(true)
  })
})
