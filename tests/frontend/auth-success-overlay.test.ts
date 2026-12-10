import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(
  new URL('../../frontend/src/pages/public/AuthPage.tsx', import.meta.url),
  'utf8',
);
const options = readFileSync(
  new URL('../../frontend/src/components/AuthenticationOptions.tsx', import.meta.url),
  'utf8',
);

test('successful sign-in navigates without opening a blocking success dialog', () => {
  assert.doesNotMatch(auth, /showSuccess|useFeedback/);
  assert.match(auth, /onAuthenticated=\{\(\) => navigate\(returnTo, \{ replace: true \}\)\}/);
  assert.match(auth, /navigate\(returnTo, \{ replace: true \}\)/);
});

test('social callback and provider errors stay inline instead of opening a native modal', () => {
  assert.match(auth, /setError\(socialErrorMessage\(authError\)\)/);
  assert.doesNotMatch(auth, /showError|useFeedback/);
  assert.match(options, /role="alert"/);
  assert.doesNotMatch(options, /showError|useFeedback/);
  assert.match(options, /code === 'existing_account'/);
  assert.match(options, /code === 'state_invalid'/);
});
