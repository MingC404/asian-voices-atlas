# Data dictionary

All Phase 1 JSON records include `record_origin: fictional_demo`. Coordinates use WGS84 `[longitude, latitude]`. Dates use ISO 8601; datetime strings include UTC offsets. IANA timezone names describe the event's local timezone. `last_verified` is the demo review date, not verification of a real event.

## Historical incidents — public/data/incidents.json

| Field | Meaning |
| --- | --- |
| id | Stable unique string |
| title, description | Respectful description; demo titles explicitly say fictional |
| date | ISO calendar date |
| city, state | Generalized locality |
| coordinates | Generalized city-level point |
| location_precision | Description of geographic uncertainty |
| incident_type | Reported category, independent of legal classification |
| bias_status | Evidence and uncertainty about motivation |
| legal_status | Separate legal classification or finding |
| source_urls | Source URL array; empty for fictional records |
| last_verified | Last editorial review date |

## Community actions — public/data/in-person-actions.json and online-actions.json

| Field | Meaning |
| --- | --- |
| id, title, description | Stable identifier and public description |
| action_type | March, Rally, Vigil, Memorial, Petition, Fundraiser, Community Forum, Other |
| format | In person, Online, Hybrid |
| start_datetime, end_datetime | ISO datetime with offset |
| timezone | IANA timezone identifier |
| city, state | Public locality; null for online examples |
| coordinates | Optional public location; always null for online actions |
| public_location | Public venue name; null for online examples |
| organizer | Public organizing entity; fictional in demo |
| official_url | Official public announcement; null in demo |
| related_incident_ids | References to incident identifiers |
| event_status | Scheduled, changed, canceled, completed in future; fictional label in demo |
| moderation_status | demo_only in demo; pending/approved/rejected in future live workflow |
| last_verified | Last announcement review date |

`kind` is added by the UI, with values memory/action. Search and filters operate across all records; date ranges include both endpoints and use each record's local calendar date. Upcoming/ongoing/past/cancelled filters affect only actions. Cancellation overrides time; without an end the record becomes past at its start to avoid an invented, indefinite ongoing status. The shared server validator converts named-zone local times to instants and rejects ambiguous or nonexistent DST wall times.

## Phase 2 live database

The complete SQL definition is `supabase/migrations/202612090001_community.sql`. Live records use UUIDs and separate `longitude`/`latitude` columns, adapted to `[longitude,latitude]` for MapLibre. `related_incident_id` is a nullable foreign key adapted to the UI's original array. Online records must have null coordinates, locality, and venue. `title_zh` and `description_zh` provide optional editorial translations, falling back to English.

`publication_status` is draft/published/archived. `source_type` is curated/community_submission/test (incidents allow curated/test). Public RLS hides all test records even if marked published. `event_status` is scheduled/changed/cancelled/completed; computed temporal status is a separate UI concern. Published records require `last_verified` and published incidents require a nonempty source list. Source credibility and legal classifications remain administrator responsibilities.

`event_submissions` stores normalized activity data, two public/privacy attestations, a unique SHA-256 semantic fingerprint, pending/approved/rejected status, review date/notes, and a unique `published_event_id`. `correction_reports` stores a polymorphic record UUID/type, issue type, explanation, optional source URL, fingerprint, timestamps, and private pending/resolved/dismissed handling status. The server verifies a correction target is published before intake; no submitter contacts are collected.

Internal rate tables store hourly HMAC actor/global counters and short-lived token digests; raw network IPs and CAPTCHA tokens are not stored. See the Chinese operations guide for permission boundaries, retention, and deployment gates.

## Phase 3 archive extensions and research artifacts

The optional manual migration `202612090002_archive_metadata.sql` changes no table privileges, RLS or intake functions. `incidents.date` may be null only with explicit precision metadata: day uses a real DATE, month/year uses `date_text` (`YYYY-MM` / `YYYY`), unknown keeps both null. No artificial January 1 is stored for a known year. `source_names` is aligned with `source_urls`; legacy rows may have no names and display source hostnames.

Events add `time_precision` (`minute` or `day`) and `start_date`. A day-only archive action has null `start_datetime` and `end_datetime`; exact-time actions keep their original offset-bearing timestamp. Submission validation still requires an exact local start time. Date-only actions on the current day have unknown time status; no indefinite Ongoing is invented. Ended actions remain archived. Events also have optional aligned `source_urls`/`source_names` alongside the required official announcement URL.

The frontend reads the Phase 2 projection first and loads optional metadata only when records exist. A missing-column error for the extension permits a legacy-schema fallback; unrelated errors remain errors. Empty Live databases continue to return zero records without schema changes or Demo substitution.

Research input adds `slug`, `period`, `place_name`, `research_status` and `review_notes`. IDs are UUIDv5 of a fixed project/table/slug namespace. `source_verified` means limited core facts were checked against cited sources on the stated date, not human approval, complete docket verification or proof of bias. `needs_verification` is excluded from imports. All export files force draft/curated; repeated SQL uses ON CONFLICT DO NOTHING. CSV candidates encode arrays as JSON; import-ready CSV uses PostgreSQL text-array syntax. Prefer the explicit-column SQL for manual import.

Generalized coordinates come from Census Gazetteer 2025 representative place points rounded to two decimal places; they are not historical crime scenes, private addresses or occurrence coordinates. Washington/Sacramento policy markers are enactment reference locations, not the geographic extent of harm. Manzanar coordinates remain null pending a checked public-site point.

NYPD statistics count distinct `full_complaint_id` within each reporting group, separately from raw rows. `complaint_year_number` is the grouping year; `record_create_date` is a record-creation timestamp, not a verified occurrence date. Actual fields include precinct/patrol borough/county, not coordinates. FBI 2019 Table 1 and the 2025 release summary are different snapshots and cannot be treated as one current series. Community self-reports, official police statistics and curated cases are never added together.
# Phase 6 additions

`event_submissions.organizer_contact` and `submitter_contact` are nullable private text (maximum 240 characters; validated email, phone or HTTP(S) contact URL). Only Owner/Moderator intake RPCs expose them. They do not exist in `events`; approval never copies them. Audit snapshots redact these keys, and Data Editors only see Memory editing audit rows.

`incidents.location_precision` additionally supports `site`, `street`, and `region` (legacy `public_site` retained). Public `location_source_url`, `location_note`, and `location_note_zh` document the reference point and uncertainty. `events` has the same spatial metadata and `country` (`US`/`CA`). Online records retain null coordinates. A geocoded address is a street reference, not participant tracking or a surveyed entrance.

Local-time conversion uses the shared versioned IANA transition table for supported North American zones, including the 2026 British Columbia rule change. Stored `timestamptz` values represent instants; display uses the named zone, not the viewer's system timezone. Unknown event end times remain null.
