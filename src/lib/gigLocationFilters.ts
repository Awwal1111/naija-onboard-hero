export interface GigSellerLocation {
  seller_state?: string | null
  seller_lga?: string | null
  seller_area?: string | null
  location?: string | null
  location_region?: string | null
  location_city?: string | null
  location_locality?: string | null
}

export const normalizeLocationFilter = (value?: string | null): string =>
  (value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

export const matchesGigSellerLocation = (
  gig: GigSellerLocation,
  stateFilter = 'all',
  communityFilter = ''
): boolean => {
  const selectedState = normalizeLocationFilter(stateFilter)
  const selectedCommunity = normalizeLocationFilter(communityFilter)
  const listingRegion = normalizeLocationFilter(gig.location_region)
  const listingCity = normalizeLocationFilter(gig.location_city)
  const listingLocality = normalizeLocationFilter(gig.location_locality)
  const listingText = normalizeLocationFilter(gig.location)
  const sellerState = normalizeLocationFilter(gig.seller_state)
  const sellerLga = normalizeLocationFilter(gig.seller_lga)
  const sellerArea = normalizeLocationFilter(gig.seller_area)

  const matchesState = !selectedState || selectedState === 'all' ||
    listingRegion === selectedState || listingText.includes(selectedState) || sellerState === selectedState
  const matchesCommunity = !selectedCommunity ||
    listingLocality.includes(selectedCommunity) ||
    listingCity.includes(selectedCommunity) ||
    listingText.includes(selectedCommunity) ||
    sellerLga.includes(selectedCommunity) ||
    sellerArea.includes(selectedCommunity)

  return matchesState && matchesCommunity
}
