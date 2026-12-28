export type OSMDiscoveryKind = 'STAY' | 'DINING' | 'EXPERIENCE';

export interface OSMPlaceRecord {
  sourceId: string;
  kind: OSMDiscoveryKind;
  category: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  latitude: number;
  longitude: number;
  tags: Record<string, string>;
  sourceUrl: string;
}

export interface OSMGeoJSONFeature {
  id?: string | number;
  properties?: Record<string, unknown>;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  } | null;
}

const stayTypes = new Set(['hotel', 'motel', 'hostel', 'guest_house', 'apartment', 'chalet', 'resort']);
const diningTypes = new Set(['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream', 'bar', 'pub', 'biergarten']);
const experienceTypes = new Set([
  'attraction', 'museum', 'gallery', 'viewpoint', 'zoo', 'theme_park', 'aquarium',
  'water_park', 'amusement_arcade', 'bowling_alley', 'sports_centre', 'fitness_centre',
  'swimming_pool', 'castle', 'monument',
]);

function clean(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function getTags(properties: Record<string, unknown>): Record<string, string> {
  const nested = properties.tags;
  const source = nested && typeof nested === 'object' && !Array.isArray(nested)
    ? nested as Record<string, unknown>
    : properties;
  return Object.fromEntries(
    Object.entries(source)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0),
  );
}

export function classifyOSMPlace(tags: Record<string, string>): { kind: OSMDiscoveryKind; category: string } | null {
  const tourism = tags.tourism?.toLowerCase();
  const amenity = tags.amenity?.toLowerCase();
  const leisure = tags.leisure?.toLowerCase();
  const historic = tags.historic?.toLowerCase();

  if (tourism && stayTypes.has(tourism)) return { kind: 'STAY', category: `tourism=${tourism}` };
  if (amenity && diningTypes.has(amenity)) return { kind: 'DINING', category: `amenity=${amenity}` };
  if (tourism && experienceTypes.has(tourism)) return { kind: 'EXPERIENCE', category: `tourism=${tourism}` };
  if (leisure && experienceTypes.has(leisure)) return { kind: 'EXPERIENCE', category: `leisure=${leisure}` };
  if (historic && experienceTypes.has(historic)) return { kind: 'EXPERIENCE', category: `historic=${historic}` };
  return null;
}

function coordinatePairs(value: unknown, output: Array<[number, number]>): void {
  if (!Array.isArray(value)) return;
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    if (Number.isFinite(value[0]) && Number.isFinite(value[1])) output.push([value[0], value[1]]);
    return;
  }
  for (const child of value) coordinatePairs(child, output);
}

export function geometryCenter(feature: OSMGeoJSONFeature): { latitude: number; longitude: number } | null {
  const geometry = feature.geometry;
  if (!geometry || !geometry.coordinates) return null;
  if (geometry.type === 'Point') {
    const coordinates = geometry.coordinates;
    if (Array.isArray(coordinates) && typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number') {
      const [longitude, latitude] = coordinates;
      if (Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
        return { latitude, longitude };
      }
    }
    return null;
  }
  const pairs: Array<[number, number]> = [];
  coordinatePairs(geometry.coordinates, pairs);
  if (!pairs.length) return null;
  let minLongitude = Number.POSITIVE_INFINITY;
  let maxLongitude = Number.NEGATIVE_INFINITY;
  let minLatitude = Number.POSITIVE_INFINITY;
  let maxLatitude = Number.NEGATIVE_INFINITY;
  for (const [longitudeValue, latitudeValue] of pairs) {
    minLongitude = Math.min(minLongitude, longitudeValue);
    maxLongitude = Math.max(maxLongitude, longitudeValue);
    minLatitude = Math.min(minLatitude, latitudeValue);
    maxLatitude = Math.max(maxLatitude, latitudeValue);
  }
  const longitude = (minLongitude + maxLongitude) / 2;
  const latitude = (minLatitude + maxLatitude) / 2;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

function osmIdentity(feature: OSMGeoJSONFeature, tags: Record<string, string>): string | null {
  const raw = typeof feature.id === 'string' ? feature.id : '';
  const match = /^(node|way|relation)\/(\d+)$/.exec(raw);
  if (match) return `${match[1]}/${match[2]}`;
  const type = tags['@type'] ?? clean(feature.properties?.['@type']) ?? clean(feature.properties?.type);
  const rawId = tags['@id'] ?? feature.properties?.['@id'] ?? feature.properties?.id;
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) ? String(rawId) : clean(rawId);
  if (type && id && ['node', 'way', 'relation'].includes(type) && /^\d+$/.test(id)) return `${type}/${id}`;
  return null;
}

export function normalizeOSMFeature(feature: OSMGeoJSONFeature): OSMPlaceRecord | null {
  const properties = feature.properties ?? {};
  const tags = getTags(properties);
  const name = clean(tags.name) ?? clean(tags['name:en']);
  if (!name) return null;
  const classification = classifyOSMPlace(tags);
  const center = geometryCenter(feature);
  const sourceId = osmIdentity(feature, tags);
  if (!classification || !center || !sourceId) return null;

  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const address = clean(tags['addr:full']) ?? ([street, tags['addr:suburb'], tags['addr:district']]
    .filter(Boolean).join(', ') || null);
  const city = clean(tags['addr:city']) ?? clean(tags['addr:town']) ?? clean(tags['addr:village'])
    ?? clean(tags.city) ?? clean(tags.town) ?? clean(tags.village);
  const state = clean(tags['addr:state']) ?? clean(tags['is_in:state']) ?? clean(tags.state);
  const postcode = clean(tags['addr:postcode']);
  const [type, objectId] = sourceId.split('/');
  return {
    sourceId,
    kind: classification.kind,
    category: classification.category,
    name,
    address,
    city,
    state,
    postcode,
    latitude: center.latitude,
    longitude: center.longitude,
    tags,
    sourceUrl: `https://www.openstreetmap.org/${type}/${objectId}`,
  };
}
