import assert from 'node:assert/strict';
import test from 'node:test';
import {
  directoryListingMatchKey,
  getDirectorySourceFreshness,
  listingsForKind,
  nigeriaStateDirectories,
  sourcedDirectoryListings,
} from './nigeriaDirectory.ts';

test('the state index covers 36 states and the Federal Capital Territory in alphabetical order', () => {
  assert.equal(nigeriaStateDirectories.length, 37);
  assert.equal(new Set(nigeriaStateDirectories.map((entry) => entry.stateName)).size, 37);
  assert.deepEqual(
    nigeriaStateDirectories.map((entry) => entry.stateName),
    [...nigeriaStateDirectories.map((entry) => entry.stateName)].sort((a, b) =>
      a.localeCompare(b, 'en-NG'),
    ),
  );
  for (const entry of nigeriaStateDirectories) {
    assert.ok(entry.capital);
    assert.match(entry.hotelDirectoryUrl, /^https:\/\//);
  }
});

test('directory records are source-backed and never marked bookable', () => {
  assert.ok(sourcedDirectoryListings.length >= 15);
  for (const entry of sourcedDirectoryListings) {
    assert.ok(entry.name);
    assert.ok(entry.city);
    assert.ok(entry.state);
    assert.match(entry.imageUrl, /^https:\/\//);
    assert.match(entry.imageSourceUrl, /^https:\/\//);
    assert.match(entry.sourceUrl, /^https:\/\//);
    assert.equal(entry.status, 'DIRECTORY_ONLY');
    assert.equal(entry.bookable, false);
  }
});

test('directory source timestamps are visible and become overdue after 30 days', () => {
  const now = Date.parse('2026-11-28T00:00:00.000Z');
  const recent = getDirectorySourceFreshness('2026-11-15T00:00:00.000Z', now);
  assert.equal(recent.stale, false);
  assert.match(recent.label, /^Source last checked /);

  const overdue = getDirectorySourceFreshness('2026-10-22T00:00:00.000Z', now);
  assert.equal(overdue.stale, true);
  assert.match(overdue.label, /^Source last checked /);

  assert.deepEqual(getDirectorySourceFreshness(null, now), {
    label: 'Source check date not recorded',
    stale: true,
  });
  assert.equal(getDirectorySourceFreshness('not-a-date', now).stale, true);
  assert.equal(getDirectorySourceFreshness('2026-12-01T00:00:00.000Z', now).stale, true);
});

test('category filters only return the requested directory category, alphabetically sorted', () => {
  assert.equal(listingsForKind('STAY').length, 7);
  assert.equal(listingsForKind('DINING').length, 4);
  assert.equal(listingsForKind('EXPERIENCE').length, 8);
  for (const kind of ['STAY', 'DINING', 'EXPERIENCE'] as const) {
    const entries = listingsForKind(kind);
    assert.ok(entries.every((entry) => entry.kind === kind));
    assert.deepEqual(
      entries.map((entry) => [entry.state, entry.city, entry.name]),
      [...entries]
        .sort(
          (a, b) =>
            a.state.localeCompare(b.state, 'en-NG') ||
            a.city.localeCompare(b.city, 'en-NG') ||
            a.name.localeCompare(b.name, 'en-NG'),
        )
        .map((entry) => [entry.state, entry.city, entry.name]),
    );
  }
});


test('Kiniz and 1401 are excluded from the curated static hotel directory', () => {
  assert.equal(listingsForKind('STAY').some((entry) => /kiniz|1401/i.test(entry.name)), false);
});

test('directory matching is stable across numeric database IDs and curated slug IDs', () => {
  const curated = listingsForKind('DINING')[0];
  assert.ok(curated);
  const live = { ...curated, id: '42' };
  assert.notEqual(live.id, curated.id);
  assert.equal(directoryListingMatchKey(live), directoryListingMatchKey(curated));
});

test('directory matching distinguishes different cities, states, and categories', () => {
  const curated = listingsForKind('DINING')[0];
  assert.ok(curated);
  assert.notEqual(directoryListingMatchKey(curated), directoryListingMatchKey({ ...curated, city: 'Different City' }));
  assert.notEqual(directoryListingMatchKey(curated), directoryListingMatchKey({ ...curated, state: 'Different State' }));
  assert.notEqual(directoryListingMatchKey(curated), directoryListingMatchKey({ ...curated, kind: 'EXPERIENCE' }));
});
