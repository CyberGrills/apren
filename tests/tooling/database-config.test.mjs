import assert from 'node:assert/strict';
import test from 'node:test';
import { getDatabaseConnectionString } from '../../backend/platform/src/db.ts';

test('database connection selection ignores blank DATABASE_URL and falls back to POSTGRES_URL', () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const previousPostgresUrl = process.env.POSTGRES_URL;

  try {
    process.env.DATABASE_URL = '';
    process.env.POSTGRES_URL = 'postgresql://runtime.example/7even';

    assert.equal(
      getDatabaseConnectionString(),
      'postgresql://runtime.example/7even',
    );

    process.env.DATABASE_URL = '  ';
    assert.equal(
      getDatabaseConnectionString(),
      'postgresql://runtime.example/7even',
    );

    process.env.DATABASE_URL = 'postgresql://preferred.example/7even';
    assert.equal(
      getDatabaseConnectionString(),
      'postgresql://preferred.example/7even',
    );

    delete process.env.DATABASE_URL;
    assert.equal(
      getDatabaseConnectionString(),
      'postgresql://runtime.example/7even',
    );

    delete process.env.POSTGRES_URL;
    assert.equal(getDatabaseConnectionString(), undefined);
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    if (previousPostgresUrl === undefined) delete process.env.POSTGRES_URL;
    else process.env.POSTGRES_URL = previousPostgresUrl;
  }
});
