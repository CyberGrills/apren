# Nigeria OpenStreetMap import pipeline

## Scope and trust boundary

The importer builds a nationwide, source-attributed discovery index from the Geofabrik Nigeria OpenStreetMap PBF extract. It imports named hotels/accommodation, dining venues and selected attractions/leisure venues.

Imported rows live in `seven.external_places`. They are not copied into `seven.businesses`, `seven.venues`, `seven.offerings` or the curated `seven.discovery_listings` catalogue. An OSM match does not mean that a business is onboarded, owner-verified, open, priced or bookable through 7EVEN.

OSM data is licensed under the Open Database License (ODbL). Keep the source identity, original tags, source URL and visible attribution (`© OpenStreetMap contributors`) when displaying or redistributing the derived database. Review ODbL obligations for any public database distribution.

## Prerequisites

- Node.js 24 and the repository dependencies installed.
- `osmium-tool` installed on the machine or worker that runs the import.
- A database connection with the privileges granted by migration `054_nigeria_osm_external_places.sql`.
- The migration applied through the repository migration process before running the importer.
- Enough temporary disk space for the filtered PBF. The input extract itself is not committed to Git.\n- A worker with enough RAM for `osmium export` to build way/area geometries; memory use depends on the extract and index type, so benchmark the Nigeria file before selecting the worker size.

## Download the nationwide extract

Download the current Nigeria PBF from Geofabrik:

```sh
curl -L --fail --output nigeria-latest.osm.pbf \
  https://download.geofabrik.de/africa/nigeria-latest.osm.pbf
```

Geofabrik updates regional extracts regularly. Record the download date and retain the SHA-256 checksum printed in the completed import output.

## Run the import

Set `DATABASE_URL` in the root `.env` file (or the worker environment). Do not put database credentials in source control or browser variables.

```sh
npm install
npm --workspace @7even/platform run import:osm:nigeria -- \
  --input ./nigeria-latest.osm.pbf \
  --batch-size 250
```

The importer:

1. Inserts a RUNNING batch under a unique partial index, preventing two national imports for the same scope from running concurrently without relying on session locks (important when using pooled PostgreSQL connections).
2. Creates an auditable import batch and records the PBF SHA-256.
3. Uses `osmium tags-filter` to retain the configured hospitality and attraction tags.
4. Streams GeoJSON Text Sequences from `osmium export`; it does not load the national extract into Node memory.
5. Normalizes OSM identity, name, category, address, state, city and geometry centre.
6. Writes bounded batches into `seven.osm_place_staging`.
7. Stops if the staged record count is below 100 or below 85% of the current active national index. This protects the live index from an incomplete or unexpectedly empty extract.
8. Publishes the staged snapshot in one database transaction, then deactivates OSM rows not present in the completed snapshot.
9. Retains the batch status and counts in `seven.osm_import_batches`.

A failed import is marked `FAILED`; its staging rows are removed and the previously published external-place index is not replaced.

## Operational checks

Inspect the latest import:

```sql
SELECT import_batch_id, status, source_file_name, source_file_sha256,
       records_seen, records_staged, records_skipped, started_at, completed_at,
       error_message
FROM seven.osm_import_batches
ORDER BY started_at DESC
LIMIT 10;
```

Count the active national index by category:

```sql
SELECT kind, state_name, count(*) AS places
FROM seven.external_places
WHERE source = 'OPENSTREETMAP'
  AND country_code = 'ng'
  AND is_active = true
GROUP BY kind, state_name
ORDER BY kind, state_name;
```

Check Uyo and Port Harcourt coverage:

```sql
SELECT name, kind, city, state_name, address_text, source_url
FROM seven.external_places
WHERE source = 'OPENSTREETMAP'
  AND country_code = 'ng'
  AND is_active = true
  AND lower(coalesce(city, '')) IN ('uyo', 'port harcourt')
ORDER BY city, kind, name
LIMIT 100;
```

## Refresh policy

Run a full PBF refresh on a controlled schedule (initially monthly; increase frequency only after measuring import duration, database load and Geofabrik update cadence). Do not run the importer as part of a user-facing Vercel request. Use a dedicated worker or controlled operator job with access to the database.

The importer uses a complete-snapshot publish. Do not change it to incremental updates without adding replication-sequence tracking and deletion semantics. Keep failed batch records for audit and alert on repeated failures or an unusually high skipped-record ratio.

## Current limitations

- Only named records in the configured OSM tag families are imported.
- City and state are taken from available OSM address tags; incomplete or inconsistent tagging is expected.
- Polygon coordinates use the bounding-box centre, not a surveyed entrance or guaranteed visitor entrance.
- This importer does not download photographs, ratings, operating hours, phone numbers or website details from other providers.
- It does not provide fuzzy autocomplete yet. The database indexes in this migration provide the first prefix-search foundation; the dedicated suggestions endpoint is a subsequent integration.
- Import completion validates volume, not the truth or current operating status of each business. Provider provenance and last-seen timestamps must remain visible in product decisions.
