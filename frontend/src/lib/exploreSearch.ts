export function buildExploreDiscoveryPath(params: URLSearchParams, kind: string): string | null {
  const latitude = params.get('latitude');
  const longitude = params.get('longitude');
  const query = new URLSearchParams({ kind });

  if (latitude && longitude) {
    query.set('latitude', latitude);
    query.set('longitude', longitude);
    query.set('radiusMeters', params.get('radiusMeters') ?? '10000');
    return `/discovery/search?${query.toString()}`;
  }

  // A business name is not a geographic search origin. Name searches are
  // served by the 7EVEN business directory and published-offering indexes.
  if (params.get('searchMode') === 'name') return null;

  const location = params.get('location')?.trim()
    || [params.get('city'), params.get('state')].filter(Boolean).join(', ')
    || params.get('q')?.trim()
    || '';
  if (!location) return null;

  query.set('location', location);
  return `/discovery/search?${query.toString()}`;
}
