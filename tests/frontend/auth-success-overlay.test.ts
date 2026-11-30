import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(
  new URL('../../frontend/src/pages/public/AuthPage.tsx', import.meta.url),
  'utf8',
);
const feedback = readFileSync(
  new URL('../../frontend/src/components/Feedback.tsx', import.meta.url),
  'utf8',
);

test('successful sign-in navigates without opening a blocking success dialog', () => {
  assert.doesNotMatch(auth, /showSuccess/);
  assert.match(auth, /onAuthenticated=\{\(\) => navigate\(returnTo, \{ replace: true \}\)\}/);
  assert.match(auth, /navigate\(returnTo, \{ replace: true \}\)/);
  assert.match(feedback, /dialog\?\.showModal\(\)/);
});
