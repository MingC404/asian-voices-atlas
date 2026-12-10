-- Run once as postgres in Supabase SQL Editor. No demo data is inserted.
begin;
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
create schema if not exists ava_private;
revoke all on schema ava_private from public, anon, authenticated;

create table public.incidents (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 160), title_zh text,
 description text not null check (char_length(description) between 1 and 4000), description_zh text,
 date date not null, city text not null, state text not null,
 longitude double precision, latitude double precision,
 location_precision text not null check (location_precision in ('city','neighborhood','public_site')),
 incident_type text not null, bias_status text not null default 'Not established',
 legal_status text not null default 'No legal determination recorded',
 source_urls text[] not null default '{}', last_verified timestamptz,
 publication_status text not null default 'draft' check (publication_status in ('draft','published','archived')),
 source_type text not null default 'curated' check (source_type in ('curated','test')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check ((longitude is null) = (latitude is null)),
 check (longitude between -180 and 180 and latitude between -90 and 90),
 check (publication_status <> 'published' or (cardinality(source_urls)>0 and last_verified is not null))
);
comment on column public.incidents.bias_status is 'Document supported evidence and uncertainty. Never infer racial motivation from identity.';
comment on column public.incidents.legal_status is 'Legal determinations are separate from reported harm and allegations of bias.';

create table public.events (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 160), title_zh text,
 action_type text not null check (action_type in ('March','Rally','Vigil','Memorial','Petition','Fundraiser','Community Forum','Other')),
 format text not null check (format in ('In person','Online','Hybrid')),
 start_datetime timestamptz not null, end_datetime timestamptz,
 timezone text not null, city text, state text, public_location text,
 longitude double precision, latitude double precision,
 organizer text not null check (char_length(organizer) between 1 and 160),
 description text not null check (char_length(description) between 1 and 4000), description_zh text,
 official_url text not null check (char_length(official_url)<=1000 and official_url ~ '^https?://[^[:space:]]+$'),
 related_incident_id uuid references public.incidents(id) on delete set null,
 event_status text not null default 'scheduled' check (event_status in ('scheduled','changed','cancelled','completed')),
 publication_status text not null default 'draft' check (publication_status in ('draft','published','archived')),
 source_type text not null default 'curated' check (source_type in ('curated','community_submission','test')),
 last_verified timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check (end_datetime is null or end_datetime>start_datetime),
 check ((longitude is null) = (latitude is null)),
 check (longitude between -180 and 180 and latitude between -90 and 90),
 check ((format='Online' and longitude is null and city is null and state is null and public_location is null)
   or (format<>'Online' and city is not null and state is not null and public_location is not null and char_length(city) between 1 and 100 and char_length(state) between 1 and 50 and char_length(public_location) between 1 and 240)),
 check (publication_status <> 'published' or last_verified is not null)
);

create table public.event_submissions (
 submission_id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 160),
 action_type text not null check (action_type in ('March','Rally','Vigil','Memorial','Petition','Fundraiser','Community Forum','Other')),
 format text not null check (format in ('In person','Online','Hybrid')),
 start_datetime timestamptz not null, end_datetime timestamptz,
 timezone text not null, city text, state text, public_location text,
 longitude double precision, latitude double precision,
 organizer text not null check (char_length(organizer) between 1 and 160),
 description text not null check (char_length(description) between 1 and 4000),
 official_url text not null check (char_length(official_url)<=1000 and official_url ~ '^https?://[^[:space:]]+$'),
 related_incident_id uuid references public.incidents(id) on delete set null,
 event_status text not null default 'scheduled' check (event_status in ('scheduled','changed','cancelled','completed')),
 source_type text not null default 'community_submission' check (source_type in ('community_submission','test')),
 publicly_announced boolean not null check (publicly_announced),
 public_venue_confirmed boolean not null check (public_venue_confirmed),
 submitted_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
 reviewed_at timestamptz, moderation_notes text check (char_length(moderation_notes)<=4000),
 published_event_id uuid unique references public.events(id),
 dedupe_hash text not null unique check (char_length(dedupe_hash)=64),
 check (end_datetime is null or end_datetime>start_datetime),
 check ((longitude is null) = (latitude is null)),
 check (longitude between -180 and 180 and latitude between -90 and 90),
 check ((format='Online' and longitude is null and city is null and state is null and public_location is null)
   or (format<>'Online' and city is not null and state is not null and public_location is not null and char_length(city) between 1 and 100 and char_length(state) between 1 and 50 and char_length(public_location) between 1 and 240)),
 check ((moderation_status='approved')=(published_event_id is not null)),
 check ((moderation_status='pending' and reviewed_at is null) or (moderation_status<>'pending' and reviewed_at is not null))
);

create table public.correction_reports (
 report_id uuid primary key default gen_random_uuid(),
 record_id uuid not null, record_type text not null check (record_type in ('incident','event')),
 issue_type text not null check (issue_type in ('incorrect_information','cancelled','privacy','unsafe','other')),
 description text not null check (char_length(description) between 10 and 2000),
 source_url text check (char_length(source_url)<=1000 and source_url ~ '^https?://[^[:space:]]+$'),
 submitted_at timestamptz not null default now(),
 status text not null default 'pending' check (status in ('pending','resolved','dismissed')),
 reviewed_at timestamptz, moderation_notes text,
 source_type text not null default 'community_submission' check (source_type in ('community_submission','test')),
 dedupe_hash text not null unique check (char_length(dedupe_hash)=64)
);

create table ava_private.rate_limits (
 bucket text primary key, window_start timestamptz not null, count integer not null check (count>0)
);
create table ava_private.used_tokens (token_hash text primary key, expires_at timestamptz not null);
alter table ava_private.rate_limits enable row level security;
alter table ava_private.used_tokens enable row level security;
revoke all on all tables in schema ava_private from public, anon, authenticated, service_role;

create function ava_private.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
create function ava_private.validate_timezone() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then
   raise exception 'Invalid IANA timezone';
 end if;
 return new;
end $$;
create trigger incidents_updated before update on public.incidents for each row execute function ava_private.touch_updated_at();
create trigger events_updated before update on public.events for each row execute function ava_private.touch_updated_at();
create trigger submissions_updated before update on public.event_submissions for each row execute function ava_private.touch_updated_at();
create trigger events_timezone before insert or update on public.events for each row execute function ava_private.validate_timezone();
create trigger submissions_timezone before insert or update on public.event_submissions for each row execute function ava_private.validate_timezone();
revoke execute on all functions in schema ava_private from public, anon, authenticated, service_role;

alter table public.incidents enable row level security;
alter table public.events enable row level security;
alter table public.event_submissions enable row level security;
alter table public.correction_reports enable row level security;
revoke all on public.incidents, public.events, public.event_submissions, public.correction_reports from public, anon, authenticated, service_role;
grant select on public.incidents, public.events to anon, authenticated;
create policy published_incidents on public.incidents for select to anon, authenticated using (publication_status='published' and source_type<>'test');
create policy published_events on public.events for select to anon, authenticated using (publication_status='published' and source_type<>'test');
-- No anonymous INSERT policy, including on intake tables. No admin RPC for service_role.
grant select on public.incidents, public.events to service_role;
grant insert, select on public.event_submissions, public.correction_reports to service_role;
create index events_public_start on public.events(start_datetime) where publication_status='published';
create index submissions_pending on public.event_submissions(submitted_at) where moderation_status='pending';
create index reports_pending on public.correction_reports(submitted_at) where status='pending';

-- Shared atomic rate limits (all instances), plus one-use CAPTCHA replay defense.
create function public.consume_intake_limit(p_actor text, p_route text, p_token_hash text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; k text; t timestamptz:=clock_timestamp();
begin
 if p_actor is null or p_route is null or p_actor !~ '^[0-9a-f]{64}$' or p_route not in ('event','correction') then raise exception 'Invalid rate key'; end if;
 -- Serialize both counters and replay check, so rejected calls cannot partially spend a token.
 perform pg_catalog.pg_advisory_xact_lock(71834901);
 delete from ava_private.rate_limits where window_start<t-interval '2 hours';
 delete from ava_private.used_tokens where expires_at<t;
 if p_token_hash is not null then
   if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token digest'; end if;
   if exists(select 1 from ava_private.used_tokens where token_hash=p_token_hash) then return false; end if;
 end if;
 for k in select unnest(array['global:'||p_route, 'actor:'||p_actor||':'||p_route]) loop
   select count into n from ava_private.rate_limits where bucket=k and window_start>t-interval '1 hour';
   if coalesce(n,0)>=(case when k like 'global:%' then 100 else 5 end) then return false; end if;
 end loop;
 for k in select unnest(array['global:'||p_route, 'actor:'||p_actor||':'||p_route]) loop
   insert into ava_private.rate_limits as limits values(k,t,1)
   on conflict(bucket) do update set count=case when limits.window_start<=t-interval '1 hour' then 1 else limits.count+1 end,
   window_start=case when limits.window_start<=t-interval '1 hour' then t else limits.window_start end;
 end loop;
 if p_token_hash is not null then insert into ava_private.used_tokens values(p_token_hash,t+interval '10 minutes'); end if;
 return true;
end $$;
revoke all on function public.consume_intake_limit(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.consume_intake_limit(text,text,text) to service_role;

-- SQL Editor postgres only. Row locking + unique origin links make approval idempotent.
create function public.review_event_submission(p_submission_id uuid, p_decision text, p_notes text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s public.event_submissions%rowtype; new_id uuid;
begin
 if p_decision is null or p_decision not in ('approve','reject') or p_notes is null or char_length(trim(p_notes)) not between 1 and 4000 then
   raise exception 'Decision and review notes required';
 end if;
 select * into s from public.event_submissions where submission_id=p_submission_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if s.moderation_status='approved' and p_decision='approve' then return s.published_event_id; end if;
 if s.moderation_status<>'pending' then raise exception 'Submission already reviewed'; end if;
 if p_decision='reject' then
   update public.event_submissions set moderation_status='rejected',reviewed_at=now(),moderation_notes=p_notes where submission_id=p_submission_id;
   return null;
 end if;
 if s.source_type='test' then raise exception 'TEST submissions cannot be publicly approved'; end if;
 if s.related_incident_id is not null and not exists(select 1 from public.incidents where id=s.related_incident_id and publication_status='published' and source_type<>'test') then
   raise exception 'Related incident must be published';
 end if;
 insert into public.events(title,action_type,format,start_datetime,end_datetime,timezone,city,state,public_location,longitude,latitude,organizer,description,official_url,related_incident_id,event_status,publication_status,source_type,last_verified)
 values(s.title,s.action_type,s.format,s.start_datetime,s.end_datetime,s.timezone,s.city,s.state,s.public_location,s.longitude,s.latitude,s.organizer,s.description,s.official_url,s.related_incident_id,s.event_status,'published','community_submission',now()) returning id into new_id;
 update public.event_submissions set moderation_status='approved',reviewed_at=now(),moderation_notes=p_notes,published_event_id=new_id where submission_id=p_submission_id;
 return new_id;
end $$;
revoke all on function public.review_event_submission(uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.review_event_submission(uuid,text,text) to postgres;
-- All functions above are created and locked down in this transaction.
notify pgrst, 'reload schema';
commit;
