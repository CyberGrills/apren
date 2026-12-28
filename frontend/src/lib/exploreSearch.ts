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

  // Name searches go directly to external discovery; they must not be
  // geocoded as if the business name were a geographic search origin.
  if (params.get('searchMode') === 'name') {
    const name = params.get('q')?.trim();
    if (!name) return null;
    query.set('q', name);
    return `/discovery/search?${query.toString()}`;
  }

  const location = params.get('location')?.trim()
    || [params.get('city'), params.get('state')].filter(Boolean).join(', ')
    || params.get('q')?.trim()
    || '';
  if (!location) return null;

  query.set('location', location);
  return `/discovery/search?${query.toString()}`;
}
