import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { PoolClient } from 'pg';
import { createPool } from './db.ts';
import { normalizeOSMFeature } from './osmImport.ts';
import type { OSMGeoJSONFeature, OSMPlaceRecord } from './osmImport.ts';

const OSM_FILTERS = [
  'nwr/tourism=hotel', 'nwr/tourism=motel', 'nwr/tourism=hostel',
  'nwr/tourism=guest_house', 'nwr/tourism=apartment', 'nwr/tourism=chalet',
  'nwr/tourism=resort',
  'nwr/amenity=restaurant', 'nwr/amenity=cafe', 'nwr/amenity=fast_food',
  'nwr/amenity=food_court', 'nwr/amenity=ice_cream', 'nwr/amenity=bar',
  'nwr/amenity=pub', 'nwr/amenity=biergarten',
  'nwr/tourism=attraction', 'nwr/tourism=museum', 'nwr/tourism=gallery',
  'nwr/tourism=viewpoint', 'nwr/tourism=zoo', 'nwr/tourism=theme_park',
  'nwr/tourism=aquarium',
  'nwr/leisure=water_park', 'nwr/leisure=amusement_arcade',
  'nwr/leisure=bowling_alley', 'nwr/leisure=sports_centre',
  'nwr/leisure=fitness_centre', 'nwr/leisure=swimming_pool',
  'nwr/historic=castle', 'nwr/historic=monument',
];

const columns = [
  'import_batch_id', 'source', 'source_id', 'kind', 'category', 'name',
  'address_text', 'city', 'state_name', 'postcode', 'country_code',
  'latitude', 'longitude', 'source_tags', 'source_url',
] as const;

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function insertValues(batchId: string, records: OSMPlaceRecord[]): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const tuples = records.map((record, index) => {
    const offset = index * columns.length;
    values.push(
      batchId, 'OPENSTREETMAP', record.sourceId, record.kind, record.category, record.name,
      record.address, record.city, record.state, record.postcode, 'ng',
      record.latitude, record.longitude, JSON.stringify(record.tags), record.sourceUrl,
    );
    return `(${columns.map((_, columnIndex) => `$${offset + columnIndex + 1}`).join(',')})`;
  });
  return {
    sql: `INSERT INTO seven.osm_place_staging (${columns.join(',')}) VALUES ${tuples.join(',')}
      ON CONFLICT (import_batch_id, source, source_id) DO UPDATE SET
        kind=EXCLUDED.kind, category=EXCLUDED.category, name=EXCLUDED.name,
        address_text=EXCLUDED.address_text, city=EXCLUDED.city, state_name=EXCLUDED.state_name,
        postcode=EXCLUDED.postcode, latitude=EXCLUDED.latitude, longitude=EXCLUDED.longitude,
        source_tags=EXCLUDED.source_tags, source_url=EXCLUDED.source_url, staged_at=now()`,
    values,
  };
}

async function runOsmium(args: string[]): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn('osmium', args, { stdio: ['ignore', 'inherit', 'inherit'] });
    child.once('error', reject);
    child.once('close', (code) => code === 0
      ? resolvePromise()
      : reject(new Error(`osmium exited with status ${code ?? 'unknown'}`)));
  });
}

async function publish(client: PoolClient, batchId: string): Promise<number> {
  await client.query('BEGIN');
  try {
    await client.query(`
      INSERT INTO seven.external_places (
        source, source_id, kind, category, name, address_text, city, state_name,
        postcode, country_code, latitude, longitude, source_tags, source_url,
        import_batch_id, first_seen_at, last_seen_at, is_active, updated_at
      )
      SELECT source, source_id, kind, category, name, address_text, city, state_name,
        postcode, country_code, latitude, longitude, source_tags, source_url,
        import_batch_id, now(), now(), true, now()
      FROM seven.osm_place_staging
      WHERE import_batch_id=$1
      ON CONFLICT (source, source_id) DO UPDATE SET
        kind=EXCLUDED.kind, category=EXCLUDED.category, name=EXCLUDED.name,
        address_text=EXCLUDED.address_text, city=EXCLUDED.city, state_name=EXCLUDED.state_name,
        postcode=EXCLUDED.postcode, country_code=EXCLUDED.country_code,
        latitude=EXCLUDED.latitude, longitude=EXCLUDED.longitude,
        source_tags=EXCLUDED.source_tags, source_url=EXCLUDED.source_url,
        import_batch_id=EXCLUDED.import_batch_id, last_seen_at=now(),
        is_active=true, updated_at=now()
    `, [batchId]);

    const staged = await client.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM seven.osm_place_staging WHERE import_batch_id=$1',
      [batchId],
    );
    const publishedCount = Number(staged.rows[0]?.count ?? 0);

    await client.query(`
      UPDATE seven.external_places
      SET is_active=false, updated_at=now()
      WHERE source='OPENSTREETMAP' AND country_code='ng'
        AND is_active=true AND import_batch_id IS DISTINCT FROM $1
    `, [batchId]);

    await client.query(
      `UPDATE seven.osm_import_batches
       SET status='COMPLETED', completed_at=now(), records_staged=$2
       WHERE import_batch_id=$1 AND status='RUNNING'`,
      [batchId, publishedCount],
    );
    await client.query('DELETE FROM seven.osm_place_staging WHERE import_batch_id=$1', [batchId]);
    await client.query('COMMIT');
    return publishedCount;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main(): Promise<void> {
  const inputPath = argument('--input');
  if (!inputPath) {
    throw new Error('Usage: npm run import:osm:nigeria -- --input /path/to/nigeria-latest.osm.pbf [--batch-size 250]');
  }
  const resolvedInput = resolve(inputPath);
  const batchSize = Number(argument('--batch-size') ?? 250);
  if (!Number.isInteger(batchSize) || batchSize < 50 || batchSize > 1000) {
    throw new Error('--batch-size must be an integer between 50 and 1000.');
  }

  const checksum = createHash('sha256');
  for await (const chunk of createReadStream(resolvedInput)) checksum.update(chunk);
  const sha256 = checksum.digest('hex');

  const pool = createPool(undefined, { max: 2 });
  const client = await pool.connect();
  const workDir = await mkdtemp(join(tmpdir(), 'seven-osm-ng-'));
  let batchId: string | undefined;
  let lockHeld = false;
  let recordsSeen = 0;
  let recordsSkipped = 0;
  let staged = 0;
  let buffer: OSMPlaceRecord[] = [];

  try {
    const lock = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock(hashtext($1)) AS locked',
      ['seven:nigeria:osm:full-import'],
    );
    lockHeld = Boolean(lock.rows[0]?.locked);
    if (!lockHeld) throw new Error('Another Nigeria OSM import is already running.');

    const batch = await client.query<{ import_batch_id: string }>(
      `INSERT INTO seven.osm_import_batches (source_file_name, source_file_sha256, source_scope)
       VALUES ($1, $2, 'NG') RETURNING import_batch_id`,
      [basename(resolvedInput), sha256],
    );
    const createdBatch = batch.rows[0];
    if (!createdBatch) throw new Error('The OSM import batch could not be created.');
    batchId = createdBatch.import_batch_id;

    const filteredPath = join(workDir, 'nigeria-hospitality.osm.pbf');
    await runOsmium(['tags-filter', resolvedInput, '-o', filteredPath, ...OSM_FILTERS]);

    const child = spawn('osmium', ['export', filteredPath, '-f', 'geojsonseq', '-o', '-', '-a', 'type,id'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const exportClosed = new Promise<number>((resolvePromise, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolvePromise(code ?? 1));
    });
    if (!child.stdout) {
      child.kill();
      throw new Error('osmium export did not provide a readable output stream.');
    }
    const lines = createInterface({ input: child.stdout });

    for await (const line of lines) {
      const json = line.replace(/^\u001e/, '').trim();
      if (!json) continue;
      recordsSeen += 1;
      let feature: OSMGeoJSONFeature;
      try {
        feature = JSON.parse(json) as OSMGeoJSONFeature;
      } catch {
        recordsSkipped += 1;
        continue;
      }
      const record = normalizeOSMFeature(feature);
      if (!record) {
        recordsSkipped += 1;
        continue;
      }
      buffer.push(record);
      if (buffer.length >= batchSize) {
        const insert = insertValues(batchId, buffer);
        await client.query(insert.sql, insert.values);
        staged += buffer.length;
        buffer = [];
      }
    }

    const exitCode = await exportClosed;
    if (exitCode !== 0) throw new Error(`osmium export exited with status ${exitCode}`);
    if (buffer.length) {
      const insert = insertValues(batchId, buffer);
      await client.query(insert.sql, insert.values);
      staged += buffer.length;
    }

    const stagedResult = await client.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM seven.osm_place_staging WHERE import_batch_id=$1',
      [batchId],
    );
    const uniqueStaged = Number(stagedResult.rows[0]?.count ?? 0);
    const activeResult = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM seven.external_places
       WHERE source='OPENSTREETMAP' AND country_code='ng' AND is_active=true`,
    );
    const previouslyActive = Number(activeResult.rows[0]?.count ?? 0);
    const minimumExpected = Math.max(100, Math.ceil(previouslyActive * 0.85));
    if (uniqueStaged < minimumExpected) {
      throw new Error(`Safety stop: staged ${uniqueStaged} records; expected at least ${minimumExpected} before replacing the nationwide index.`);
    }

    await client.query(
      `UPDATE seven.osm_import_batches
       SET records_seen=$2, records_staged=$3, records_skipped=$4
       WHERE import_batch_id=$1`,
      [batchId, recordsSeen, uniqueStaged, recordsSkipped],
    );
    const recordsPublished = await publish(client, batchId);
    console.info(JSON.stringify({
      status: 'COMPLETED',
      importBatchId: batchId,
      source: 'OPENSTREETMAP',
      countryCode: 'ng',
      input: basename(resolvedInput),
      sha256,
      recordsSeen,
      recordsPublished,
      recordsSkipped,
      attribution: '© OpenStreetMap contributors',
    }, null, 2));
  } catch (error) {
    if (batchId) {
      await client.query('DELETE FROM seven.osm_place_staging WHERE import_batch_id=$1', [batchId]).catch(() => undefined);
      await client.query(
        `UPDATE seven.osm_import_batches SET status='FAILED', completed_at=now(),
          records_seen=$2, records_staged=$3, records_skipped=$4, error_message=$5
         WHERE import_batch_id=$1 AND status='RUNNING'`,
        [batchId, recordsSeen, staged, recordsSkipped, error instanceof Error ? error.message.slice(0, 1000) : 'Unknown import error'],
      ).catch(() => undefined);
    }
    throw error;
  } finally {
    if (lockHeld) {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', ['seven:nigeria:osm:full-import']).catch(() => undefined);
    }
    client.release();
    await pool.end();
    await rm(workDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
