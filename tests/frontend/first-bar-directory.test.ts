import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const directory = readFileSync(
  new URL('../../frontend/src/lib/nigeriaDirectory.ts', import.meta.url),
  'utf8',
);

test('First Bar is categorized as dining, not a hotel stay', () => {
  const start = directory.indexOf("id: 'partner-first-bar'");
  assert.notEqual(start, -1);
  const end = directory.indexOf('\n  },', start);
  const listing = directory.slice(start, end);
  assert.match(listing, /kind: 'DINING'/);
  assert.match(listing, /name: 'First Bar'/);
  assert.doesNotMatch(listing, /publishedRateNotes|₦50,000|swimming pool/i);
  assert.doesNotMatch(directory, /First Star|partner-first-star/);
});
