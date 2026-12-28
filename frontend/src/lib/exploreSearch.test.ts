import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildExploreDiscoveryPath } from './exploreSearch.ts';

describe('Explore external discovery query', () => {
  it('geocodes a location without treating the location text as a business name', () => {
    const params = new URLSearchParams({ kind: 'DINING', searchMode: 'location', q: 'Uyo', location: 'Uyo' });
    assert.equal(buildExploreDiscoveryPath(params, 'DINING'), '/discovery/search?kind=DINING&location=Uyo');
  });

  it('sends business-name searches directly to external discovery without a location', () => {
    const params = new URLSearchParams({ kind: 'STAY', searchMode: 'name', q: 'Four Points by Sheraton' });
    assert.equal(buildExploreDiscoveryPath(params, 'STAY'), '/discovery/search?kind=STAY&q=Four+Points+by+Sheraton');
  });

  it('does not request name discovery when the name is empty', () => {
    const params = new URLSearchParams({ kind: 'DINING', searchMode: 'name', q: '   ' });
    assert.equal(buildExploreDiscoveryPath(params, 'DINING'), null);
  });

  it('supports nearby discovery using coordinates without a text query', () => {
    const params = new URLSearchParams({ kind: 'EXPERIENCE', latitude: '5.05', longitude: '7.93', radiusMeters: '12000' });
    assert.equal(buildExploreDiscoveryPath(params, 'EXPERIENCE'), '/discovery/search?kind=EXPERIENCE&latitude=5.05&longitude=7.93&radiusMeters=12000');
  });

  it('does not call external discovery when no location is supplied', () => {
    assert.equal(buildExploreDiscoveryPath(new URLSearchParams({ kind: 'STAY' }), 'STAY'), null);
  });
});
