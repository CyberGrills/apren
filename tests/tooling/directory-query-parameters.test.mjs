import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const app = readFileSync(new URL('../../backend/platform/src/app.ts', import.meta.url), 'utf8');

test('directory pagination binds page size and offset after search mode', () => {
  const start = app.indexOf("route('get', '/directory'");
  const end = app.indexOf("route('get', '/discovery/search'", start);
  assert.notEqual(start, -1, 'directory route must exist');
  assert.notEqual(end, -1, 'discovery route must follow directory route');

  const directoryRoute = app.slice(start, end);
  assert.equal((directoryRoute.match(/LIMIT \\$5 OFFSET \\$6/g) ?? []).length, 2);
  assert.equal((directoryRoute.match(/LIMIT \\$4 OFFSET \\$5/g) ?? []).length, 0);
  assert.equal((directoryRoute.match(/\[kind, state, searchText, searchMode, pageSize, \(page - 1\) \* pageSize\]/g) ?? []).length, 2);
});
