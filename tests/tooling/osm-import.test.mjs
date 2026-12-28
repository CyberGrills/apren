import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyOSMPlace, geometryCenter, normalizeOSMFeature } from '../../backend/platform/src/osmImport.ts';

describe('Nigeria OpenStreetMap importer normalization', () => {
  it('maps hotels to the stay discovery category', () => {
    assert.deepEqual(classifyOSMPlace({ tourism: 'hotel' }), {
      kind: 'STAY',
      category: 'tourism=hotel',
    });
  });

  it('maps restaurants and cafes to dining', () => {
    assert.equal(classifyOSMPlace({ amenity: 'restaurant' })?.kind, 'DINING');
    assert.equal(classifyOSMPlace({ amenity: 'cafe' })?.kind, 'DINING');
  });

  it('maps visitor attractions and leisure venues to experiences', () => {
    assert.equal(classifyOSMPlace({ tourism: 'museum' })?.kind, 'EXPERIENCE');
    assert.equal(classifyOSMPlace({ leisure: 'water_park' })?.kind, 'EXPERIENCE');
  });

  it('does not import unrelated or unclassified OSM objects', () => {
    assert.equal(classifyOSMPlace({ amenity: 'school' }), null);
    assert.equal(normalizeOSMFeature({
      id: 'node/123',
      properties: { tags: { amenity: 'school', name: 'Example School' } },
      geometry: { type: 'Point', coordinates: [7.9, 5.0] },
    }), null);
  });

  it('normalizes a named restaurant with OSM identity, address and source URL', () => {
    const place = normalizeOSMFeature({
      id: 'node/12345',
      properties: {
        tags: {
          name: '  Example Kitchen  ',
          amenity: 'restaurant',
          'addr:housenumber': '12',
          'addr:street': 'Oron Road',
          'addr:city': 'Uyo',
          'addr:state': 'Akwa Ibom',
          'addr:postcode': '520001',
        },
      },
      geometry: { type: 'Point', coordinates: [7.91, 5.04] },
    });
    assert.ok(place);
    assert.equal(place.sourceId, 'node/12345');
    assert.equal(place.kind, 'DINING');
    assert.equal(place.name, 'Example Kitchen');
    assert.equal(place.address, '12 Oron Road');
    assert.equal(place.city, 'Uyo');
    assert.equal(place.state, 'Akwa Ibom');
    assert.equal(place.postcode, '520001');
    assert.equal(place.sourceUrl, 'https://www.openstreetmap.org/node/12345');
  });

  it('uses Osmium type and numeric ID attributes when feature.id is absent', () => {
    const place = normalizeOSMFeature({
      properties: {
        '@type': 'way',
        '@id': 98765,
        name: 'Mapped Guest House',
        tourism: 'guest_house',
      },
      geometry: { type: 'Point', coordinates: [7.9, 5.0] },
    });
    assert.equal(place?.sourceId, 'way/98765');
    assert.equal(place?.kind, 'STAY');
  });

  it('uses a bounded geometry centre for polygon features', () => {
    const center = geometryCenter({
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [7, 5], [9, 5], [9, 7], [7, 7], [7, 5],
        ]],
      },
    });
    assert.deepEqual(center, { latitude: 6, longitude: 8 });
  });

  it('rejects unnamed features and invalid coordinates', () => {
    assert.equal(normalizeOSMFeature({
      id: 'node/99',
      properties: { tags: { amenity: 'restaurant' } },
      geometry: { type: 'Point', coordinates: [7, 5] },
    }), null);
    assert.equal(geometryCenter({
      geometry: { type: 'Point', coordinates: [999, 999] },
    }), null);
  });
});
