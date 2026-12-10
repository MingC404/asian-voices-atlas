-- OPTIONAL, MANUAL SETUP ONLY. Not executed remotely by Phase 5.
-- Once installed, subsequent verified batches need no schema migration.
begin;
create table ava_private.memory_import_state (
 id uuid primary key references public.incidents(id), last_record jsonb not null, batch_id text not null, applied_at timestamptz not null default now()
);
create table ava_private.data_update_history (
 sequence bigint generated always as identity primary key, record_type text not null check(record_type in ('incident','event')),
 record_id uuid not null,batch_id text not null,before_record jsonb,after_record jsonb not null, applied_at timestamptz not null default now()
);
alter table ava_private.memory_import_state enable row level security;
alter table ava_private.data_update_history enable row level security;
revoke all on ava_private.memory_import_state,ava_private.data_update_history from public,anon,authenticated,service_role;
revoke all on all sequences in schema ava_private from public,anon,authenticated,service_role;
create function public.import_verified_memory(p_batch_id text,p_items jsonb) returns table(record_id uuid,result text)
language plpgsql security invoker set search_path='' as $$
declare item jsonb; patch jsonb; current_row public.incidents; target public.incidents; previous jsonb; state_row jsonb; expected jsonb; key text; u text;
begin
 if p_batch_id is null or length(p_batch_id) not between 1 and 160 or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)>500 then raise exception 'Invalid batch'; end if;
 perform pg_catalog.pg_advisory_xact_lock(71834905);
 for item in select value from jsonb_array_elements(p_items) order by value->'payload'->>'id' loop
  patch=item->'payload';
  if item->>'recheck_after' is not null and (now() at time zone 'America/New_York')::date >= (item->>'recheck_after')::date then raise exception 'Evidence expired; recheck source before importing'; end if;
  if item->>'verification_status' is distinct from 'verified' or jsonb_typeof(patch)<>'object' then raise exception 'Source/fact verification required'; end if;
  for key in select jsonb_object_keys(patch) loop
   if not(key=any(array['id','title','title_zh','description','description_zh','date','date_precision','date_text','city','state','longitude','latitude','location_precision','incident_type','bias_status','legal_status','source_urls','source_names','last_verified','publication_status','source_type'])) then raise exception 'Disallowed import field'; end if;
  end loop;
  if patch->>'publication_status' is distinct from 'published' or patch->>'source_type' is distinct from 'curated' then raise exception 'Verified Memory only'; end if;
  if coalesce(length(trim(patch->>'bias_status')),0)=0 or coalesce(length(trim(patch->>'legal_status')),0)=0 or coalesce(jsonb_array_length(patch->'source_urls'),0)=0 then raise exception 'Sources and separate bias/legal assessment required'; end if;
  for u in select jsonb_array_elements_text(patch->'source_urls') loop if u is null or length(u)>1000 or u !~ '^https?://[^/@[:space:]]+([/?#][^[:space:]]*)?$' then raise exception 'Invalid public source'; end if;end loop;
  record_id=(patch->>'id')::uuid;
  select * into current_row from public.incidents where id=record_id for update;
  if found then
   previous=to_jsonb(current_row);
   if current_row.source_type<>'curated' or current_row.publication_status='archived' then result='skipped_protected';return next;continue;end if;
   select last_record into state_row from ava_private.memory_import_state where id=record_id;
   if found then expected=state_row;
   elsif item->'expected' is not null and item->'expected'<>'null'::jsonb then expected=to_jsonb(jsonb_populate_record(null::public.incidents,item->'expected'));
   else result='conflict_missing_baseline';return next;continue;end if;
   if previous is distinct from expected then result='conflict_manual_or_concurrent_edit';return next;continue;end if;
   target=jsonb_populate_record(current_row,patch);
   if to_jsonb(target)=previous then result='unchanged';return next;continue;end if;
   update public.incidents set title=target.title,title_zh=target.title_zh,description=target.description,description_zh=target.description_zh,date=target.date,date_precision=target.date_precision,date_text=target.date_text,city=target.city,state=target.state,longitude=target.longitude,latitude=target.latitude,location_precision=target.location_precision,incident_type=target.incident_type,bias_status=target.bias_status,legal_status=target.legal_status,source_urls=target.source_urls,source_names=target.source_names,last_verified=target.last_verified,publication_status=target.publication_status where id=record_id returning * into target;
   result='updated';
  else
   previous=null;target=jsonb_populate_record(null::public.incidents,patch);
   insert into public.incidents(id,title,title_zh,description,description_zh,date,date_precision,date_text,city,state,longitude,latitude,location_precision,incident_type,bias_status,legal_status,source_urls,source_names,last_verified,publication_status,source_type)
   values(target.id,target.title,target.title_zh,target.description,target.description_zh,target.date,target.date_precision,target.date_text,target.city,target.state,target.longitude,target.latitude,target.location_precision,target.incident_type,target.bias_status,target.legal_status,target.source_urls,target.source_names,target.last_verified,'published','curated') returning * into target;
   result='inserted';
  end if;
  insert into ava_private.memory_import_state(id,last_record,batch_id) values(record_id,to_jsonb(target),p_batch_id) on conflict(id) do update set last_record=excluded.last_record,batch_id=excluded.batch_id,applied_at=now();
  insert into ava_private.data_update_history(record_type,record_id,batch_id,before_record,after_record) values('incident',record_id,p_batch_id,previous,to_jsonb(target));
  return next;
 end loop;
end $$;
revoke all on function public.import_verified_memory(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.import_verified_memory(text,jsonb) to postgres;
notify pgrst,'reload schema';
commit;
