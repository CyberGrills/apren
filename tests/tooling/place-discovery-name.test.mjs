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

const feature = (id, name, countryCode = 'ng') => ({
  properties: {
    place_id: id, name, lat: 5.05, lon: 7.93, country_code: countryCode,
    formatted: 'Uyo, Akwa Ibom, Nigeria', categories: ['catering.restaurant'],
  },
});

describe('Geoapify external discovery paths', () => {
  it('searches a business name directly through Places with the Nigeria country filter', async () => {
    process.env.GEOAPIFY_API_KEY = 'test-key';
    const requests = [];
    globalThis.fetch = async (input, init = {}) => {
      requests.push({ url: new URL(String(input)), init });
      return new Response(JSON.stringify({ features: [feature('kiniz-ng', 'Kiniz Hotel'), feature('kiniz-gh', 'Kiniz Hotel', 'gh')] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    };

    const result = await discoverPlaces({ query: 'Kiniz Hotel', kind: 'STAY' });

    assert.equal(requests.length, 1, 'business-name search must not call geocoding');
    assert.equal(requests[0].url.pathname, '/v2/places');
    assert.equal(requests[0].init.method, 'POST');
    const body = JSON.parse(requests[0].init.body);
    assert.equal(body.name, 'Kiniz Hotel');
    assert.deepEqual(body.filter, { type: 'countrycode', values: ['ng'] });
    assert.ok(body.categories.includes('accommodation.hotel'));
    assert.equal(result.places.length, 1);
    assert.equal(result.places[0]?.countryCode, 'ng');
    assert.equal(result.places[0]?.isSevenBusiness, false);
    assert.equal(result.places[0]?.isSevenBookable, false);
  });

  it('searches a category independently across Nigeria without a name or geocode request', async () => {
    process.env.GEOAPIFY_API_KEY = 'test-key';
    const requests = [];
    globalThis.fetch = async (input, init = {}) => {
      requests.push({ url: new URL(String(input)), init });
      return new Response(JSON.stringify({ features: [feature('restaurant-1', 'A Restaurant')] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    };

    const result = await discoverPlaces({ kind: 'DINING' });

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url.pathname, '/v2/places');
    assert.equal(requests[0].init.method, 'POST');
    const body = JSON.parse(requests[0].init.body);
    assert.equal('name' in body, false);
    assert.deepEqual(body.filter, { type: 'countrycode', values: ['ng'] });
    assert.ok(body.categories.includes('catering.restaurant'));
    assert.equal(result.places[0]?.name, 'A Restaurant');
  });

  it('geocodes only the supplied location before running the existing nearby category search', async () => {
    process.env.GEOAPIFY_API_KEY = 'test-key';
    const requests = [];
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      requests.push({ url, init });
      if (url.pathname === '/v1/geocode/search') {
        return new Response(JSON.stringify({ results: [{ lat: 5.05, lon: 7.93, place_id: 'location-uyo' }] }), {
          status: 200, headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ features: [feature('nearby-1', 'Nearby Restaurant')] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    };

    const result = await discoverPlaces({ query: 'restaurant', location: 'Uyo', kind: 'DINING' });

    assert.equal(requests.length, 2);
    assert.equal(requests[0].url.pathname, '/v1/geocode/search');
    assert.equal(requests[0].url.searchParams.get('text'), 'Uyo, Nigeria');
    assert.equal(requests[1].url.pathname, '/v2/places');
    assert.equal(requests[1].url.searchParams.get('name'), 'restaurant');
    assert.match(requests[1].url.searchParams.get('filter') ?? '', /^circle:/);
    assert.equal(result.places[0]?.name, 'Nearby Restaurant');
  });
});
