import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { MapPin, Search, Navigation, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

export interface ListingLocationSelection {
  lat: number | null; lng: number | null; address: string;
  countryCode?: string; country?: string; region?: string;
  city?: string; locality?: string; source?: 'gps' | 'search' | 'manual';
  attribution?: string; attributionUrl?: string; dataSource?: string; dataLicense?: string;
}
interface LocationPickerProps {
  value?: ListingLocationSelection;
  onChange: (location: ListingLocationSelection) => void;
  placeholder?: string;
}
interface SearchResult {
  place_id: string; display_name: string; lat: string; lon: string;
  address?: Record<string, string>;
  attribution?: string; attribution_url?: string; data_source?: string; data_license?: string;
}
const toPublicLocation = (lat: number, lng: number,
  address?: Record<string, string>, source: 'gps' | 'search' = 'search',
  sourceMeta?: Pick<SearchResult, 'attribution' | 'attribution_url' | 'data_source' | 'data_license'>
): ListingLocationSelection => {
  const locality = address?.neighbourhood || address?.suburb || address?.village ||
    address?.town || address?.hamlet || address?.city_district || address?.county;
  const city = address?.city || address?.town || address?.village || address?.municipality;
  const region = address?.state || address?.province || address?.region;
  const country = address?.country;
  const parts = [locality, city && city !== locality ? city : undefined, region, country]
    .filter((part, index, all): part is string => Boolean(part) && all.indexOf(part) === index);
  return {
    // Public listing coordinates are deliberately approximate, not a device's exact GPS fix.
    lat: Number(lat.toFixed(2)), lng: Number(lng.toFixed(2)),
    address: parts.length ? parts.join(', ') : country || region || `${lat.toFixed(2)}, ${lng.toFixed(2)}`,
    countryCode: address?.country_code?.toUpperCase(),
    country, region, city, locality, source,
    attribution: sourceMeta?.attribution,
    attributionUrl: sourceMeta?.attribution_url,
    dataSource: sourceMeta?.data_source,
    dataLicense: sourceMeta?.data_license,
  };
};

export const LocationPicker = ({
  value,
  onChange,
  placeholder = 'Search location...'
}: LocationPickerProps) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(value);
  const [gettingLocation, setGettingLocation] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const searchRequestId = useRef(0);

  useEffect(() => {
    setSelectedLocation(value);
  }, [value?.lat, value?.lng, value?.address]);


  // Search for locations using OpenStreetMap Nominatim API
  const searchLocations = async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    const requestId = ++searchRequestId.current;
    setSearching(true);
    try {
      const { data, error } = await supabase.functions.invoke('geocode-location', {
        body: { action: 'search', query: query.trim() }
      });
      if (error) throw error;
      if (requestId === searchRequestId.current) {
        setSearchResults(Array.isArray(data?.results) ? data.results : []);
      }
    } catch (error) {
      if (requestId === searchRequestId.current) {
        console.error('Search error:', error);
        toast({
          title: 'Search Failed',
          description: 'Could not search locations. Try again.',
          variant: 'destructive'
        });
      }
    } finally {
      if (requestId === searchRequestId.current) setSearching(false);
    }
  };

  // Reverse geocode only after the user explicitly requests current location.
  const reverseGeocode = async (lat: number, lng: number): Promise<ListingLocationSelection> => {
    try {
      const { data, error } = await supabase.functions.invoke('geocode-location', {
        body: { action: 'reverse', lat, lon: lng }
      });
      if (error) throw error;
      const result = Array.isArray(data?.results) ? data.results[0] : null;
      if (!result) return toPublicLocation(lat, lng, undefined, 'gps');
      return toPublicLocation(Number(result.lat), Number(result.lon), result.address, 'gps', result);
    } catch {
      return toPublicLocation(lat, lng, undefined, 'gps');
    }
  };

  // Get current location
  const getCurrentLocation = async () => {
    if (!navigator.geolocation) {
      toast({
        title: 'Not Supported',
        description: 'Geolocation is not supported by your browser',
        variant: 'destructive'
      });
      return;
    }

    setGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const location = await reverseGeocode(latitude, longitude);
        setSelectedLocation(location);
        setGettingLocation(false);
      },
      (error) => {
        console.error('Location error:', error);
        toast({
          title: 'Location Error',
          description: 'Location permission may be off or unavailable. You can search for the work location instead.',
          variant: 'destructive'
        });
        setGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // Handle search result selection
  const selectResult = (result: SearchResult) => {
    searchRequestId.current += 1;
    setSelectedLocation(toPublicLocation(parseFloat(result.lat), parseFloat(result.lon), result.address, 'search', result));
    setSearchResults([]);
    setSearchQuery('');
  };

  // Confirm selection
  const confirmSelection = () => {
    if (selectedLocation) {
      onChange(selectedLocation);
      setOpen(false);
    }
  };

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.length >= 3) {
        searchLocations(searchQuery);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  return (
    <>
      {/* Trigger Button */}
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start text-left font-normal"
        onClick={() => setOpen(true)}
      >
        <MapPin className="h-4 w-4 mr-2 flex-shrink-0" />
        <span className="truncate">
          {value?.address || placeholder}
        </span>
      </Button>

      {/* Location Picker Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Select Location
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search for a city, town, neighbourhood or address anywhere..."
                value={searchQuery}
                onChange={(e) => {
                  searchRequestId.current += 1;
                  setSearchQuery(e.target.value);
                }}
                className="pl-10 pr-10"
              />
              {searchQuery && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                  onClick={() => {
                    searchRequestId.current += 1;
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>

            {/* Current Location Button */}
            <Button
              variant="outline"
              className="w-full"
              onClick={getCurrentLocation}
              disabled={gettingLocation}
            >
              <Navigation className="h-4 w-4 mr-2" />
              {gettingLocation ? 'Getting Location...' : 'Use Current Location'}
            </Button>

            <p className="text-[11px] text-muted-foreground">
              Location search by <a className="underline" href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a>
              {' · '}© <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
            </p>

            {/* Search Results */}
            {searchResults.length > 0 && (
              <Card className="max-h-48 overflow-y-auto">
                <div className="divide-y">
                  {searchResults.map((result) => (
                    <button
                      key={result.place_id}
                      className="w-full p-3 text-left hover:bg-accent transition-colors"
                      onClick={() => selectResult(result)}
                    >
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0 text-muted-foreground" />
                        <span className="text-sm line-clamp-2">{result.display_name}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {searching && (
              <div className="text-center py-4 text-muted-foreground text-sm">
                Searching...
              </div>
            )}

            {searchQuery.trim().length >= 3 && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  searchRequestId.current += 1;
                  setSelectedLocation({
                    lat: null,
                    lng: null,
                    address: searchQuery.trim(),
                    source: 'manual'
                  });
                  setSearchResults([]);
                }}
              >
                Use this place name manually
              </Button>
            )}

            {/* Map Preview */}
            <div
              ref={mapRef}
              className="h-48 rounded-lg bg-muted overflow-hidden relative"
            >
              {selectedLocation ? (
                <>
                  {selectedLocation.lat !== null && selectedLocation.lng !== null ? (
                    <iframe
                      title="Location Preview"
                      width="100%"
                      height="100%"
                      frameBorder="0"
                      style={{ border: 0 }}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${selectedLocation.lng - 0.01}%2C${selectedLocation.lat - 0.01}%2C${selectedLocation.lng + 0.01}%2C${selectedLocation.lat + 0.01}&layer=mapnik&marker=${selectedLocation.lat}%2C${selectedLocation.lng}`}
                      allowFullScreen
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full text-muted-foreground">
                      <div className="text-center">
                        <MapPin className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm">Manual place name</p>
                      </div>
                    </div>
                  )}
                  <div className="absolute bottom-0 left-0 right-0 bg-background/90 p-2">
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {selectedLocation.address}
                    </p>
                    {selectedLocation.attribution && (
                      <p className="text-[10px] text-muted-foreground line-clamp-1">
                        {selectedLocation.attribution}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  <div className="text-center">
                    <MapPin className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Search anywhere or use current location</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirmSelection} disabled={!selectedLocation}>
              Confirm Location
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default LocationPicker;
