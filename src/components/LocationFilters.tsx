import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BrandInput } from '@/components/ui/brand-input'
import { useNigerianStates } from '@/hooks/useNigerianStates'
import { NIGERIA_CODE } from '@/lib/listingCountry'

interface LocationFiltersProps {
  country: string
  state: string
  lga: string
  countries: Array<{ code: string; label: string }>
  onCountryChange: (country: string) => void
  onStateChange: (state: string) => void
  onLgaChange: (lga: string) => void
  what: string
}

/** Country filter. State and LGA/town only appear when Nigeria is selected. */
export const LocationFilters = ({
  country, state, lga, countries, onCountryChange, onStateChange, onLgaChange, what,
}: LocationFiltersProps) => {
  const { states } = useNigerianStates()
  const isNigeria = country === NIGERIA_CODE

  return (
    <div className={`grid grid-cols-1 gap-2 ${isNigeria ? 'sm:grid-cols-3' : 'sm:grid-cols-1'}`}>
      <Select
        value={country}
        onValueChange={(value) => {
          onCountryChange(value)
          onStateChange('all')
          onLgaChange('')
        }}
      >
        <SelectTrigger aria-label={`Filter ${what} by country`}>
          <SelectValue placeholder="All countries" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All countries</SelectItem>
          {countries.map(c => (
            <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isNigeria && (
        <>
          <Select value={state} onValueChange={(value) => { onStateChange(value); onLgaChange('') }}>
            <SelectTrigger aria-label={`Filter ${what} by state`}>
              <SelectValue placeholder="All states" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              {states.map(s => (
                <SelectItem key={s.name} value={s.name}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <BrandInput
            value={lga}
            onChange={(e) => onLgaChange(e.target.value)}
            placeholder="LGA or town (e.g. Ikeja)"
            aria-label={`Filter ${what} by LGA or town`}
          />
        </>
      )}
    </div>
  )
}
