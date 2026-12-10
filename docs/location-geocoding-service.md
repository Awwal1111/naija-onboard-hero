# NaijaLancers location search service

## Architecture
The web and Android clients call the authenticated Supabase Edge Function `geocode-location`. The function validates the Supabase user session, enforces per-user and shared provider request limits, checks a Postgres cache, and only then calls Geoapify. The Geoapify API key stays in Supabase Function secrets and is never shipped to the browser or Android app.

## Provider
The initial provider adapter uses Geoapify's forward and reverse geocoding APIs. Its published Free plan currently lists 3,000 credits/day, up to 5 requests/second, and commercial-project use. This is a starter allowance, not a promise of unlimited international capacity. Review current provider terms and usage before launch.

## Required one-time setup
1. Create a Geoapify account and an API key: https://myprojects.geoapify.com/
2. In the NaijaLancers production Supabase project, add the Edge Function secret `GEOAPIFY_API_KEY` with that key. Do not put it in GitHub, Vercel client environment variables, or frontend code.
3. Deploy the `geocode-location` Edge Function and apply the accompanying cache/quota migration after the PR is reviewed and merged.
4. Test forward search, reverse lookup, signed-out requests, cache hits, per-user throttling, and provider quota exhaustion before enabling the new picker in production.

## Guardrails
- Supabase JWT verification is enabled for the function and the handler also resolves the user with `auth.getUser`.
- User limits: 20 requests/minute and 100/day.
- Shared provider limit: 4 requests/second and 2,500 uncached calls/day, leaving headroom below the published Geoapify free-tier limits.
- Cache keys are SHA-256 hashes; raw search text is not stored as a cache key.
- Search results are reduced to locality/city/region/country labels and coordinates rounded to two decimal places.
- Each selected provider result retains its datasource attribution, source URL, and license in the listing's `location_attribution` JSON field; the picker also shows the attribution.
- Reverse lookup rounds coordinates before sending them to the provider.
- Cached responses are reused for 30 days.
- If the provider key is not configured or the provider is unavailable, the UI can still accept a manually entered place name.
- No Supabase paid feature is required. Provider free-tier quotas still apply.

## Important
This proxy protects the provider key and controls traffic; it does not create unlimited capacity. At higher volume, monitor Geoapify credit usage and upgrade or change providers only when actual demand requires it. Map tile hosting is a separate service from geocoding.
