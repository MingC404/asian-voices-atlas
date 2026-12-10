-- Optional Phase 3 metadata extension. Run manually after 202612090001.
-- No records are inserted/published; RLS, grants, intake and admin functions stay unchanged.
begin;
alter table public.incidents alter column date drop not null;
alter table public.incidents add column date_precision text not null default 'day' check(date_precision in ('day','month','year','unknown'));
alter table public.incidents add column date_text text;
alter table public.incidents add column source_names text[] not null default '{}';
alter table public.incidents add constraint incident_date_precision_valid check (
 (date_precision='day' and date is not null and date_text is null)
 or (date_precision='month' and date is null and date_text is not null and date_text ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
 or (date_precision='year' and date is null and date_text is not null and date_text ~ '^[0-9]{4}$')
 or (date_precision='unknown' and date is null and date_text is null)
);
alter table public.events alter column start_datetime drop not null;
alter table public.events add column time_precision text not null default 'minute' check(time_precision in ('minute','day'));
alter table public.events add column start_date date;
alter table public.events add column source_urls text[] not null default '{}';
alter table public.events add column source_names text[] not null default '{}';
alter table public.events add constraint event_time_precision_valid check (
 (time_precision='minute' and start_datetime is not null and start_date is null)
 or (time_precision='day' and start_datetime is null and end_datetime is null and start_date is not null)
);
comment on column public.incidents.date_text is 'Only known year or month, e.g. 1913 or 1885-09; do not invent a day.';
comment on column public.events.start_date is 'Known calendar date without an invented hour. Public submissions still require an exact local start time.';
notify pgrst, 'reload schema';
commit;
