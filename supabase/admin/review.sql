-- Supabase Dashboard > SQL Editor > role postgres only.
select submission_id,title,format,start_datetime,timezone,official_url,submitted_at
from public.event_submissions where moderation_status='pending' order by submitted_at;

-- Inspect all fields, visit the announcement, verify public venue/privacy and times.
-- Replace UUID placeholders in the examples BELOW before running individual statements.
-- Correct content while leaving moderation fields alone:
-- update public.event_submissions set title='Corrected public title', public_location='Verified public venue'
-- where submission_id='REPLACE-WITH-SUBMISSION-UUID'::uuid and moderation_status='pending';

-- Approve atomically (repeat approve returns the same event UUID):
-- select public.review_event_submission('REPLACE-WITH-SUBMISSION-UUID'::uuid,'approve','Official announcement and public venue verified; no private participant data.');
-- Reject without creating an event:
-- select public.review_event_submission('REPLACE-WITH-SUBMISSION-UUID'::uuid,'reject','State the editorial reason.');

-- Resolve a correction after reviewing and updating the affected published record:
-- update public.correction_reports set status='resolved',reviewed_at=now(),moderation_notes='Describe verification and correction'
-- where report_id='REPLACE-WITH-REPORT-UUID'::uuid;

-- Mark cancellation; retain historical archive:
-- update public.events set event_status='cancelled',last_verified=now() where id='REPLACE-WITH-EVENT-UUID'::uuid;
