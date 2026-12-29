export type DiscoveryKind = 'STAY' | 'DINING' | 'EXPERIENCE';

export interface PlaceDiscoveryInput {
  query?: string;
  location?: string;
  kind: DiscoveryKind;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
  limit?: number;
}

export interface DiscoveredPlace {
  id: string;
  source: 'GEOAPIFY';
  name: string;
  kind: DiscoveryKind;
  categoryLabel: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  countryCode: string | null;
  latitude: number;
  longitude: number;
  websiteUrl: string | null;
  phone: string | null;
  description: string | null;
  distanceMeters: number | null;
  sourceUrl: string;
  isSevenBusiness: false;
  isSevenBookable: false;
}

interface GeoapifyFeature {
  properties?: Record<string, unknown>;
}
interface GeoapifyCollection {
  features?: GeoapifyFeature[];
}

const categoryMap: Record<DiscoveryKind, string[]> = {
  STAY: [
    'accommodation.hotel',
    'accommodation.motel',
    'accommodation.hostel',
    'accommodation.guest_house',
    'accommodation.apartment',
    'accommodation.chalet',
  ],
  DINING: [
    'catering.restaurant',
    'catering.cafe',
    'catering.fast_food',
    'catering.bar',
  ],
  EXPERIENCE: [
    'tourism.attraction',
    'entertainment',
    'leisure',
    'sport',
  ],
};
const cache = new Map<string, { expiresAt: number; value: DiscoveredPlace[] }>();
const cacheTtlMs = 5 * 60 * 1000;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function safeHttpUrl(value: unknown): string | null {
  const candidate = text(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}
function normalizeFeature(feature: GeoapifyFeature, kind: DiscoveryKind): DiscoveredPlace | null {
  const p = feature.properties ?? {};
  const lat = number(p.lat);
  const lon = number(p.lon);
  const name = text(p.name) ?? text(p.address_line1);
  const placeId = text(p.place_id);
  if (lat === null || lon === null || !name || !placeId) return null;
  const datasource = p.datasource && typeof p.datasource === 'object'
    ? p.datasource as Record<string, unknown>
    : {};
  const raw = datasource.raw && typeof datasource.raw === 'object'
    ? datasource.raw as Record<string, unknown>
    : {};
  const website = safeHttpUrl(p.website) ?? safeHttpUrl(raw.website) ?? safeHttpUrl(raw['contact:website']);
  const phone = text(p.contact_phone) ?? text(raw.phone) ?? text(raw['contact:phone']);
  return {
    id: placeId,
    source: 'GEOAPIFY',
    name,
    kind,
    categoryLabel: Array.isArray(p.categories) ? text(p.categories[0]) : null,
    address: text(p.formatted) ?? ([text(p.address_line1), text(p.address_line2)].filter(Boolean).join(', ') || null),
    city: text(p.city) ?? text(p.county),
    state: text(p.state),
    countryCode: text(p.country_code),
    latitude: lat,
    longitude: lon,
    websiteUrl: website,
    phone,
    description: null,
    distanceMeters: number(p.distance),
    sourceUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`,
    isSevenBusiness: false,
    isSevenBookable: false,
  };
}

async function geoapify<T>(url: URL, apiKey: string): Promise<T> {
  url.searchParams.set('apiKey', apiKey);
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Place provider returned HTTP ${response.status}`);
  return await response.json() as T;
}

async function geoapifyPlaces<T>(body: Record<string, unknown>, apiKey: string): Promise<T> {
  const url = new URL('https://api.geoapify.com/v2/places');
  url.searchParams.set('apiKey', apiKey);
  const response = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Place provider returned HTTP ${response.status}`);
  return await response.json() as T;
}

export async function discoverPlaces(input: PlaceDiscoveryInput): Promise<{
  provider: 'geoapify' | 'unconfigured';
  configured: boolean;
  places: DiscoveredPlace[];
}> {
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) return { provider: 'unconfigured', configured: false, places: [] };
  const query = input.query?.trim() ?? '';
  const location = input.location?.trim() ?? '';
  const cacheKey = JSON.stringify({ ...input, query: query.toLocaleLowerCase(), location: location.toLocaleLowerCase() });
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { provider: 'geoapify', configured: true, places: cached.value };

  let latitude = input.latitude;
  let longitude = input.longitude;
  let placeId: string | null = null;
  if (!location && latitude === undefined && longitude === undefined) {
    // Name and category discovery are independent of geocoding and local
    // inventory. Geoapify applies the Nigeria country filter server-side.
    const result = await geoapifyPlaces<GeoapifyCollection>({
      categories: categoryMap[input.kind],
      filter: { type: 'countrycode', values: ['ng'] },
      ...(query ? { name: query } : {}),
      limit: Math.max(1, Math.min(30, input.limit ?? 20)),
    }, apiKey);
    const places = (result.features ?? [])
      .map((feature) => normalizeFeature(feature, input.kind))
      .filter((place): place is DiscoveredPlace => place !== null)
      .filter((place) => place.countryCode?.toLocaleLowerCase('en') === 'ng');
    cache.set(cacheKey, { expiresAt: Date.now() + cacheTtlMs, value: places });
    return { provider: 'geoapify', configured: true, places };
  }
  if (latitude === undefined || longitude === undefined) {
    const geocodeUrl = new URL('https://api.geoapify.com/v1/geocode/search');
    geocodeUrl.searchParams.set('text', [location, 'Nigeria'].filter(Boolean).join(', '));
    geocodeUrl.searchParams.set('format', 'json');
    geocodeUrl.searchParams.set('limit', '1');
    geocodeUrl.searchParams.set('filter', 'countrycode:ng');
    const geocode = await geoapify<{ results?: Array<Record<string, unknown>> }>(geocodeUrl, apiKey);
    const first = geocode.results?.[0];
    latitude = number(first?.lat) ?? undefined;
    longitude = number(first?.lon) ?? undefined;
    placeId = text(first?.place_id);
  }
  if (latitude === undefined || longitude === undefined) {
    return { provider: 'geoapify', configured: true, places: [] };
  }
  const radius = Math.max(1000, Math.min(50000, input.radiusMeters ?? 15000));
  const placesUrl = new URL('https://api.geoapify.com/v2/places');
  placesUrl.searchParams.set('categories', categoryMap[input.kind].join(','));
  placesUrl.searchParams.set('filter', placeId && !query ? `place:${placeId}` : `circle:${longitude},${latitude},${radius}`);
  placesUrl.searchParams.set('bias', `proximity:${longitude},${latitude}`);
  placesUrl.searchParams.set('limit', String(Math.max(1, Math.min(30, input.limit ?? 20))));
  if (query) placesUrl.searchParams.set('name', query);
  const result = await geoapify<GeoapifyCollection>(placesUrl, apiKey);
  const places = (result.features ?? [])
    .map((feature) => normalizeFeature(feature, input.kind))
    .filter((place): place is DiscoveredPlace => place !== null);
  cache.set(cacheKey, { expiresAt: Date.now() + cacheTtlMs, value: places });
  return { provider: 'geoapify', configured: true, places };
}
