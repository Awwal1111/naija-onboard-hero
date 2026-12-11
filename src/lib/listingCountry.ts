import { normalizeLocationFilter } from './gigLocationFilters'

export const NIGERIA_CODE = 'NG'

// Short list of countries people can filter by, plus how they appear in free-text locations.
const COUNTRY_HINTS: Array<{ code: string; names: string[] }> = [
  { code: 'GH', names: ['ghana', 'accra', 'kumasi'] },
  { code: 'KE', names: ['kenya', 'nairobi', 'mombasa'] },
  { code: 'ZA', names: ['south africa', 'johannesburg', 'cape town', 'durban'] },
  { code: 'UG', names: ['uganda', 'kampala'] },
  { code: 'TZ', names: ['tanzania', 'dar es salaam'] },
  { code: 'RW', names: ['rwanda', 'kigali'] },
  { code: 'CM', names: ['cameroon', 'douala', 'yaounde'] },
  { code: 'SN', names: ['senegal', 'dakar'] },
  { code: 'EG', names: ['egypt', 'cairo'] },
  { code: 'GB', names: ['united kingdom', 'england', 'london'] },
  { code: 'US', names: ['united states', 'usa', 'new york', 'texas', 'california'] },
  { code: 'CA', names: ['canada', 'toronto'] },
  { code: 'AE', names: ['dubai', 'uae', 'united arab emirates'] },
]

const NIGERIAN_STATE_WORDS = [
  'abia', 'adamawa', 'akwaibom', 'anambra', 'bauchi', 'bayelsa', 'benue', 'borno',
  'crossriver', 'delta', 'ebonyi', 'edo', 'ekiti', 'enugu', 'abuja', 'fct', 'gombe', 'imo',
  'jigawa', 'kaduna', 'kano', 'katsina', 'kebbi', 'kogi', 'kwara', 'lagos', 'nasarawa',
  'niger', 'ogun', 'ondo', 'osun', 'oyo', 'plateau', 'rivers', 'sokoto', 'taraba',
  'yobe', 'zamfara', 'nigeria',
]

export interface ListingLocation {
  location?: string | null
  location_country_code?: string | null
  location_country?: string | null
  location_region?: string | null
  seller_state?: string | null
  is_remote?: boolean | null
}

/**
 * Best-effort country for a job or gig. Uses the structured country when present,
 * then looks at the free-text location, and finally assumes Nigeria because that is
 * where NaijaLancers listings are created unless the poster says otherwise.
 */
export const getListingCountryCode = (item: ListingLocation): string => {
  const code = (item.location_country_code || '').trim().toUpperCase()
  if (code) return code

  const text = `${item.location_country || ''} ${item.location || ''} ${item.location_region || ''}`.toLowerCase()
  const normalized = normalizeLocationFilter(text)

  if (normalized) {
    if (normalized.includes('nigeria') || /(^|[\s,])ng($|[\s,])/.test(text)) return NIGERIA_CODE
    for (const { code: c, names } of COUNTRY_HINTS) {
      if (names.some(n => text.includes(n))) return c
    }
    if (NIGERIAN_STATE_WORDS.some(s => normalized.includes(s))) return NIGERIA_CODE
  }
  return NIGERIA_CODE
}

export const matchesListingCountry = (item: ListingLocation, country: string): boolean => {
  if (!country || country === 'all') return true
  return getListingCountryCode(item) === country
}

export const countryLabel = (code: string): string => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code
  } catch {
    return code
  }
}

/** Country options for a filter: Nigeria first, then any other country present in the listings. */
export const countryOptionsFor = (items: ListingLocation[]): Array<{ code: string; label: string }> => {
  const codes = new Set<string>([NIGERIA_CODE])
  items.forEach(item => codes.add(getListingCountryCode(item)))
  const others = [...codes].filter(c => c !== NIGERIA_CODE).sort((a, b) => countryLabel(a).localeCompare(countryLabel(b)))
  return [NIGERIA_CODE, ...others].map(code => ({ code, label: countryLabel(code) }))
}

/** State and LGA/town filters only apply to Nigeria. */
export const matchesJobLocation = (
  job: ListingLocation,
  country: string,
  stateFilter: string,
  lgaFilter: string
): boolean => {
  if (!matchesListingCountry(job, country)) return false
  if (country !== NIGERIA_CODE) return true
  const text = normalizeLocationFilter(`${job.location || ''} ${job.location_region || ''}`)
  const state = normalizeLocationFilter(stateFilter)
  const lga = normalizeLocationFilter(lgaFilter)
  const stateOk = !state || state === 'all' || text.includes(state) || !!job.is_remote
  const lgaOk = !lga || text.includes(lga) || !!job.is_remote
  return stateOk && lgaOk
}
