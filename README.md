# Asian Voices Atlas

AVA Phase 6: public Memory and community Action map, bilingual details, moderated Submit Event, and an Owner review dashboard.

Production: https://mingc404.github.io/asian-voices-atlas/ . Production SQL has already been applied; the verified baseline is **16 published Memory / 103 published Action**, excluding TEST. Do not rerun release SQL. See [current publication and intake operations](docs/phase6-release.md).

The real protected Turnstile ? Worker ? HMAC ? Edge ? pending and Owner approval acceptance passed. Repeated approvals linked to the existing Irvine event without increasing Action counts. Concurrency used the same Owner session, not two independent accounts. Formal-site visitor submission is a separate acceptance step.

Desktop details use a centered 760px dialog; mobile retains a taller bottom sheet. Source links remain available; Copy Link controls are removed.

## Earlier implementation notes

The following notes describe earlier phases and local development. Statements about unapplied SQL, 3 or 26 Action records, or intake awaiting initial authorization are historical, not current production instructions.

An open, community-driven atlas of Asian American memory, solidarity, and civic action. Phase 2 extends the local MVP built with Vite, vanilla JavaScript, MapLibre GL JS, and the Supabase JavaScript client.

## Run locally

Requires Node.js 22+ and npm.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173/asian-voices-atlas/ . Use the URL printed by Vite if that port is occupied.

```sh
npm test
npm run build
npm run preview
```

With Google Chrome and Microsoft Edge installed, run `npm run test:browser` for desktop/mobile map, selection, filtering, validation, safe preview, and location-picker checks. Screenshots are written to ignored `test-results/`. The production build currently emits a bundle-size advisory because MapLibre is included (approximately 293 KB gzip JavaScript); it does not prevent building.

The light basemap is [OpenFreeMap Positron](https://openfreemap.org/), whose public instance permits use without registration or API keys. Provider attribution remains visible on the map.

The Vite base is `/asian-voices-atlas/` for eventual GitHub Pages hosting. No deployment or push is included.

## Features and files

- `src/main.js`: application state, navigation, About and Methodology dialogs.
- `src/map.js`: OpenFreeMap Positron map, clusters, circle/diamond markers, synchronized selection, US/NY navigation, optional public location picker.
- `src/filters.js`, `src/sidebar.js`: search, types, inclusive date ranges, upcoming/past actions, selectable results and detail cards.
- `src/submission.js`: format-aware validation and safe preview and protected server intake when explicitly enabled.
- `src/services/data.js`: separate demo/live fetching and pending submission/correction interfaces.
- `src/i18n/`: English/Chinese core UI strings; full editorial/form translation remains unfinished.
- `src/styles/`: responsive editorial map layout with collapsible mobile results.
- `public/data/`: separate fictional incidents, in-person/hybrid actions, and online actions. Online actions have no markers.
- `docs/`: methodology, editorial/privacy policy, and field dictionary.
- `supabase/migrations/`: reviewable SQL migration; no remote changes have been executed.

External map tiles and fonts require internet access. Preserve OpenFreeMap/OpenMapTiles/OpenStreetMap attribution and review provider usage terms and expected traffic before deployment. All 12 records are fictional demonstrations; no events are suitable for attendance. Empty official URLs and source arrays are intentional.

## Phase 2

Database migrations, restricted intake, Live/Demo data access, corrections, and Dashboard moderation are implemented locally. No remote database has been changed and public submissions remain disabled. See [the Chinese operations and security guide](docs/phase2-operations.md) for exact migration, deployment, review, test, and cleanup instructions.

Run `npm test` for local PostgreSQL, validation, intake, and filtering tests. `npm run test:fixtures` creates and discards an isolated TEST database. `npm run test:browser` starts isolated Vite test servers with fake keys and intercepted database requests; it requires installed Chrome and Edge. It never contacts the real Supabase project. `npm run test:remote-read` is an optional, explicitly invoked read-only check after you apply the migration.

The application still defaults to Demo Mode. Set `VITE_DATA_MODE=live` in `.env.local` and restart Vite only after the schema is ready. Public intake must remain disabled until the server and gateway security checks pass.

`VITE_SUPABASE_URL` must be the HTTPS project root (`https://<project-ref>.supabase.co`), not the Data API URL ending in `/rest/v1/`. The SDK appends the API path itself. The app normalizes that known suffix and rejects other API/Dashboard paths. `npm run test:remote-read` uses the same field projections and public schema as the frontend, reports safe HTTP/error diagnostics, and treats HTTP 200 with `[]` as a successful empty result. The check only issues SELECT requests; it also confirms intake tables reject anonymous reads.

## Phase 3

The civic interface uses cold gray, Memory red and Action blue, compact underline tabs, collapsible filters, sidebar details, readable local dates, record share links and related actions. Public intake remains closed. The existing Live connection works with the Phase 2 schema; the Phase 3 metadata migration is optional and has not been applied remotely.

See [中文交付与操作说明](docs/phase3-delivery.md), [来源调查](docs/data_sources.md), and [逐条候选清单](docs/data_collection_log.md). There are 10 historical cases, 6 recent cases and 3 action candidates; 16 cases and 2 actions have source-checked core facts, but **none is approved for publication**. One march remains held because its organizer was not established. Research files are separate from the unchanged fictional `public/data/` examples and official statistics.

```sh
npm run data:sources
npm run data:nyc -- --download
npm run data:prepare -- --download-places --check-links
npm run data:test
npm test
npm run test:browser
npm run build
```

Data commands use installed uv with Python 3.14 and the standard library; any Python 3.11+ can run the scripts directly. Raw files are ignored by Git. Download and link checks use public research sources; no data command connects to Supabase or executes SQL. Browser tests use isolated ports 5204/5205 and fake database credentials.

Review `data/curated/quality_report.json` and the source notes before deciding to import. The complete draft SQL requires `supabase/migrations/202612090002_archive_metadata.sql`; the alternative `import_legacy_day_drafts.sql` works with the current schema by excluding incomplete dates/times. **Choose one import path, do not run both.** Neither script publishes or overwrites existing rows. Live stays empty until you explicitly review and publish records by ID. Do not substitute candidates as live data.
