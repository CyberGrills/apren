import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const explore = readFileSync(
  new URL('../../frontend/src/pages/public/ExplorePage.tsx', import.meta.url),
  'utf8',
);
const gallery = readFileSync(
  new URL('../../frontend/src/pages/public/DirectoryListingCard.tsx', import.meta.url),
  'utf8',
);
const styles = readFileSync(
  new URL('../../frontend/src/styles/public.css', import.meta.url),
  'utf8',
);

test('hotel results appear directly after search controls without the virtual pilot or map interstitial', () => {
  assert.doesNotMatch(explore, /ScrollPilotScene|GoogleMapsScene|seven-pilot-avatar/);
  assert.match(explore, /id="explore-results-region"/);
  assert.match(explore, /<DirectoryListingCard key={listing.id} listing={listing} \/>/);
});

test('hotel directory cards expose keyboard-operable image slides and visible source-backed prices', () => {
  assert.match(gallery, /seven-directory-gallery-arrow is-previous/);
  assert.match(gallery, /seven-directory-gallery-arrow is-next/);
  assert.match(gallery, /onTouchStart=/);
  assert.match(gallery, /onTouchEnd=/);
  assert.match(gallery, /aria-label=\{\`Next \$\{listing\.name\} photo\`\}/);
  assert.match(gallery, /seven-directory-price-summary/);
  assert.match(gallery, /rateSummary/);
  assert.match(gallery, /rates\[rates\.length - 1\]\?\.rate/);
  assert.match(gallery, /not date-specific quotes or live availability/);
  assert.match(styles, /\.seven-directory-gallery-arrow/);
  assert.match(styles, /\.seven-directory-price-summary/);
  assert.match(styles, /@media \(max-width: 600px\)[\s\S]*?\.explore-grid \{ grid-template-columns: minmax\(0, 1fr\)/);
});
