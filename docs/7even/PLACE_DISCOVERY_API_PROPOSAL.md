# āprən open place discovery — API proposal

Status: initial implementation committed on feature branch; details and guide endpoints remain planned  
Target branch: `feat/open-discovery-search`  
Existing contract: `docs/7even/API_CONTRACT.md`

## Product boundary

This proposal extends the current 7even application without changing its Explore taxonomy or booking rules.

The existing Explore sections remain the user-facing categories:
- Hotels & stays
- Dining
- Things to do
- Art & Culture

The search system is reusable across those sections. It must not require a business to be registered with 7even before it can appear in discovery results.

A result's presence in discovery is not evidence that it is registered, verified, available, priced, or bookable through 7even.

## Existing backend contract to preserve

The existing API contract remains authoritative for its documented capabilities:
- `GET /offerings` returns published offerings from approved businesses and remains the source of 7even inventory.
- `GET /offerings/:id` returns a published offering (or an authorized owner/admin view).
- `POST /ai/interpret-search` interprets a natural-language stay request into filters; it does not discover external places.
- All API success responses use `{ data: T }`; errors use `ApiErrorBody`.
- Browser requests use same-origin `/api`, credentials, and the existing CSRF/session rules.
- The server cookie remains the source of session authority. No caller-supplied role or business identifier is trusted.
- Quote, reservation, availability, payment, and booking behaviour must not be changed by open discovery.

The current application also calls `GET /directory`, although that route is not listed in the supplied API contract. The backend team should add its actual request/response shape and access policy to the canonical contract when agreeing this proposal.

## Discovery endpoints

### Implemented in this branch: GET /api/discovery/search

The initial route is implemented in `backend/platform/src/app.ts` and delegates to `backend/platform/src/placeDiscovery.ts`. It supports name text, location text, the existing `STAY`/`DINING`/`EXPERIENCE` categories, optional latitude/longitude, a bounded radius, and a bounded result count. The provider key is read only from server-side `GEOAPIFY_API_KEY`. Results are normalized and explicitly marked as neither 7even businesses nor 7even-bookable. The endpoint is rate-limited and uses a short in-process cache.

The current adapter resolves the query/location through Geoapify geocoding, then queries Geoapify Places. This is an initial implementation, not a claim of exhaustive global coverage or verified business details. If the key is absent, it returns `configured=false` and does not fail existing 7even search.

### Planned discovery endpoints

All paths below are under `/api`. These are proposals, not existing routes.

### GET /discovery/search

Searches across the selected existing Explore category using the external provider adapter and the existing public 7even business/directory sources.

Query parameters:
- `q`: optional free-text place or business name.
- `location`: optional city, area, address, landmark, or geocoded location text.
- `kind`: required existing section value: `STAY`, `DINING`, or `EXPERIENCE`.
- `latitude`, `longitude`: optional coordinate pair for nearby discovery.
- `radiusMeters`: optional bounded radius (default and maximum to be agreed).
- `page`, `pageSize`: bounded pagination.
- `countryCode`: optional ISO country code; default to Nigeria for the current Nigeria-first product.
- Existing stay-specific dates/room/availability filters remain separate and only affect 7even bookable inventory.

The server validates coordinates as a pair, validates numeric bounds, normalizes category values, and rejects malformed or oversized input.

### GET /discovery/suggestions

Provides debounced autocomplete suggestions for place names and location text.

Query parameters:
- `q`: required text (minimum length and maximum length to be agreed).
- `kind`: optional existing Explore category.
- `mode`: `name` or `location`.
- `latitude`, `longitude`: optional bias coordinates, not an authorization boundary.
- `limit`: bounded result count.

Autocomplete must be debounced by the frontend, aborted when superseded, cached server-side, and rate-limited. Do not make a provider request for every raw keystroke.

### GET /discovery/places/:placeId

Returns normalized public details for one discovered place, including available address, coordinates, category, contact channels, official website, public social links, photographs, source references, confidence/verification state, and last-checked timestamp.

A provider result must not be promoted to a verified 7even business record merely because it was discovered.

### GET /discovery/places/:placeId/guide

Returns available nearby points of interest and location context for a selected place. Each item must retain its source and distance basis. Any generated summary must be distinguishable from source facts and must not invent operating hours, prices, amenities, or travel times.

## Normalized response model (proposal)

```ts
type DiscoverySource = 'SEVEN' | 'GEOAPIFY' | 'OTHER';

interface DiscoveryPlace {
  id: string;                  // stable server-issued discovery ID
  source: DiscoverySource;
  sourceId: string | null;
  name: string;
  kind: 'STAY' | 'DINING' | 'EXPERIENCE' | 'ART_CULTURE';
  categoryLabel: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  locationConfidence: number | null;
  description: string | null;
  phone: string | null;
  websiteUrl: string | null;
  socialLinks: Array<{ platform: string; url: string }>;
  imageUrls: string[];
  rating: { value: number; count: number; source: string } | null;
  isSevenBusiness: boolean;
  isSevenBookable: boolean;
  sourceReferences: Array<{ label: string; url: string; checkedAt: string }>;
  lastCheckedAt: string | null;
}
```

This shape is a starting point for backend review. It should be adjusted to match the existing code's naming, validation and privacy conventions before it is added to `packages/contracts/src/index.ts`.

## Provider adapter boundary

The platform API owns provider access. The browser must never call Geoapify directly and must never receive the server API key.

Proposed interface:

```ts
interface PlaceDiscoveryProvider {
  suggest(input: SuggestInput): Promise<ProviderSuggestion[]>;
  search(input: ProviderSearchInput): Promise<ProviderPlace[]>;
  getDetails(sourceId: string): Promise<ProviderPlaceDetails | null>;
  nearby(input: NearbyInput): Promise<ProviderPlace[]>;
}
```

Initial adapter: Geoapify. Future adapters may include Google Places or another licensed provider. The normalized discovery response must not expose provider-specific payloads to the frontend.

Provider selection is configuration-driven (for example, `PLACE_DISCOVERY_PROVIDER=geoapify`). API keys are server-only environment variables. If no key is configured, the API returns available existing 7even directory/offering results and an explicit partial-source status; it must not pretend external discovery succeeded.

## Search quality and cost controls

- Exact name match, prefix match, token match, typo-tolerant match, category match, and location relevance should contribute to ranking.
- Prefer results matching the active Explore category.
- Bias by user coordinates when permission is granted; do not require geolocation.
- Preserve the selected category. Do not introduce new top-level Explore sections as part of this work.
- Deduplicate with provider ID first, then cautious normalized name + address/coordinate proximity. Never merge two places solely because their names are similar.
- Cache provider responses with bounded TTLs; cache autocomplete separately from full details.
- Use request debouncing, cancellation, server-side rate limiting, bounded page sizes, and provider-field minimization.
- Respect provider attribution, storage, refresh, and display terms.
- Do not scrape websites or social networks in ways that violate access controls or terms. Public links can be shown as links; enrichment must preserve provenance.
- GPS accuracy is not guaranteed by a provider. Keep coordinates, geocoding confidence, source, and last-checked metadata separate.

## Booking and trust boundary

- Only 7even's existing approved offerings and authoritative availability/quote flow can be booked through 7even.
- External discoveries must display a clear label such as “Discovered online — not bookable on 7even”.
- Do not display external estimated prices as 7even prices.
- Do not imply that a third-party business is verified by 7even.
- Clicking an external website/contact link is not a 7even reservation.
- The existing `GET /offerings`, quote, reservation, payment, and checkout contracts remain unchanged.

## Backend review required before endpoint implementation

Please confirm:
1. Whether the existing `GET /directory` endpoint is intended as a stable public source and add it to the canonical API contract.
2. The proposed endpoint paths and response model.
3. Which provider adapter will be implemented first and where the server-only key will be configured.
4. Rate limits, cache TTLs, pagination bounds, and allowed country coverage.
5. Source attribution and retention rules for place details, images, ratings, and social links.
6. Whether Art & Culture discovery should use the same normalized place model or remain a separate curated artwork/content search. The existing Art & Culture page currently represents curated creator/artwork content, so it must not be silently replaced with generic POI results.

## Frontend integration plan

The frontend changes committed so far will:
- Preserve the current Explore section/category navigation.
- Add name and location search modes, free-text location/landmark input, optional location refinement for name search, and a permission-based “Near me” action.
- Call external discovery only after a search is submitted or nearby search is requested (not on every keystroke or periodic polling).
- Display external results separately and label them as discovered online, not 7even-bookable.

Remaining frontend work will:
- Preserve the existing Explore category navigation and current page layout.
- Add a search mode control for “By name” and “By location”, plus an optional “Near me” action.
- Reuse the selected existing section as the category filter.
- Keep stay dates, room count, 7even availability and booking actions separate from external discovery.
- Display external discovery results alongside 7even results with clear provenance and booking status.
- Use the existing `api()` client and standard error handling.
- Avoid direct provider SDK/API calls from the browser.
