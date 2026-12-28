import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildExploreDiscoveryPath } from './exploreSearch.ts';

describe('Explore external discovery query', () => {
  it('geocodes a location without treating the location text as a business name', () => {
    const params = new URLSearchParams({ kind: 'DINING', searchMode: 'location', q: 'Uyo', location: 'Uyo' });
    assert.equal(buildExploreDiscoveryPath(params, 'DINING'), '/discovery/search?kind=DINING&location=Uyo');
  });

  it('does not geocode a business name as if it were a place', () => {
    const params = new URLSearchParams({ kind: 'STAY', searchMode: 'name', q: 'Four Points by Sheraton' });
    assert.equal(buildExploreDiscoveryPath(params, 'STAY'), null);
  });

  it('supports nearby discovery using coordinates without a text query', () => {
    const params = new URLSearchParams({ kind: 'EXPERIENCE', latitude: '5.05', longitude: '7.93', radiusMeters: '12000' });
    assert.equal(buildExploreDiscoveryPath(params, 'EXPERIENCE'), '/discovery/search?kind=EXPERIENCE&latitude=5.05&longitude=7.93&radiusMeters=12000');
  });

  it('does not call external discovery when no location is supplied', () => {
    assert.equal(buildExploreDiscoveryPath(new URLSearchParams({ kind: 'STAY' }), 'STAY'), null);
  });
});
