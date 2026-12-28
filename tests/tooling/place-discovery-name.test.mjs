import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { discoverPlaces } from '../../backend/platform/src/placeDiscovery.ts';

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEOAPIFY_API_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GEOAPIFY_API_KEY;
  else process.env.GEOAPIFY_API_KEY = originalKey;
});

describe('Nigeria-wide external place name discovery', () => {
  it('searches by name in the Nigeria bounds without geocoding the name', async () => {
    process.env.GEOAPIFY_API_KEY = 'test-key';
    let requestedUrl = '';
    globalThis.fetch = async (input) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({
        features: [
          { properties: { place_id: 'ng-1', name: 'Kiniz Hotel', lat: 5.05, lon: 7.93, country_code: 'ng', formatted: 'Uyo, Akwa Ibom, Nigeria', categories: ['accommodation.hotel'] } },
          { properties: { place_id: 'other-1', name: 'Kiniz Hotel', lat: 6.52, lon: 3.37, country_code: 'gh', formatted: 'Accra, Ghana', categories: ['accommodation.hotel'] } },
        ],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    };

    const result = await discoverPlaces({ query: 'Kiniz Hotel', kind: 'STAY' });

    const url = new URL(requestedUrl);
    assert.equal(url.pathname, '/v2/places');
    assert.equal(url.searchParams.get('name'), 'Kiniz Hotel');
    assert.equal(url.searchParams.get('filter'), 'rect:2.6,4.2,14.7,13.9');
    assert.equal(result.places.length, 1);
    assert.equal(result.places[0]?.name, 'Kiniz Hotel');
    assert.equal(result.places[0]?.countryCode, 'ng');
    assert.equal(result.places[0]?.isSevenBusiness, false);
    assert.equal(result.places[0]?.isSevenBookable, false);
  });
});
