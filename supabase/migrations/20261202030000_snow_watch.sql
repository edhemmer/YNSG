-- Snow watch: on-call snow clients (approved snow estimates, no schedule) surface when the National Weather
-- Service forecast shows snow. The hourly worker stores the forecast; the owner is emailed once per storm;
-- each storm visit is logged with one tap so nobody is forgotten.

create table private.snow_watch_state(
 organization_id uuid primary key references public.organizations(id),
 forecast jsonb not null check(jsonb_typeof(forecast)='object'),
 checked_at timestamptz not null,
 notified_key text,
 notified_at timestamptz
);
alter table private.snow_watch_state enable row level security;
revoke all on private.snow_watch_state from public,anon,authenticated,service_role;
create policy snow_watch_state_deny on private.snow_watch_state to anon,authenticated using(false) with check(false);

create table public.snow_visits(
 organization_id uuid not null,
 id uuid not null default gen_random_uuid(),
 job_id uuid not null,
 cleared_on date not null,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 primary key(organization_id,id),
 unique(organization_id,job_id,cleared_on),
 foreign key(organization_id,job_id) references public.jobs(organization_id,id)
);
alter table public.snow_visits enable row level security;
revoke all on public.snow_visits from public,anon,authenticated,service_role;
grant select on public.snow_visits to authenticated;
create policy snow_visits_staff_read on public.snow_visits for select to authenticated using(private.staff(organization_id,array['owner','admin','dispatcher']));

-- On-call snow clients: approved, not canceled, and the approved estimate or request is for snow.
create function private.snow_on_call(p_org uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x order by x->>'name'),'[]'::jsonb) from (
  select jsonb_build_object('job',j.id,'request',r.id,'name',coalesce(r.original_submission->>'name',c.display_name),
   'address',concat_ws(', ',nullif(r.original_submission->>'street',''),nullif(r.original_submission->>'city','')),
   'phone',coalesce(nullif(r.original_submission->>'phone',''),(select k.phone from public.contacts k where k.organization_id=j.organization_id and k.customer_id=j.customer_id and coalesce(k.phone,'')<>'' order by k.id limit 1)),
   'perVisitCents',coalesce(d.total_cents,v.labor_cents),'service',coalesce(d.title,r.original_submission->>'service'),
   'lastCleared',(select max(s.cleared_on) from public.snow_visits s where s.organization_id=j.organization_id and s.job_id=j.id),
   'visits',(select count(*) from public.snow_visits s where s.organization_id=j.organization_id and s.job_id=j.id),
   'clearedToday',exists(select 1 from public.snow_visits s where s.organization_id=j.organization_id and s.job_id=j.id and s.cleared_on=(now() at time zone 'America/Chicago')::date)) x
  from public.jobs j
  join public.quotes q on q.organization_id=j.organization_id and q.id=j.quote_id
  join public.quote_versions v on v.organization_id=q.organization_id and v.quote_id=q.id and v.version=j.approved_version
  join public.service_requests r on r.organization_id=q.organization_id and r.id=q.request_id
  join public.customers c on c.organization_id=j.organization_id and c.id=j.customer_id
  left join public.estimate_documents d on d.organization_id=q.organization_id and d.quote_id=q.id and d.version=j.approved_version
  where j.organization_id=p_org and j.status<>'canceled'
   and (exists(select 1 from jsonb_array_elements_text(coalesce(d.services,'[]'::jsonb)) s where s ilike '%snow%') or coalesce(r.original_submission->>'service','') ilike '%snow%')
 ) y
$$;
revoke all on function private.snow_on_call(uuid) from public,anon,authenticated,service_role;

-- Owner view: latest forecast and on-call clients.
create function private.snow_watch(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s private.snow_watch_state;
begin
 if not private.staff(p_org,array['owner','admin','dispatcher']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into s from private.snow_watch_state where organization_id=p_org;
 return jsonb_build_object('forecast',s.forecast,'checkedAt',s.checked_at,'clients',private.snow_on_call(p_org));
end$$;
create function public.snow_watch(p_org uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.snow_watch(p_org)$$;
revoke all on function private.snow_watch(uuid),public.snow_watch(uuid) from public,anon,authenticated,service_role;
grant execute on function private.snow_watch(uuid),public.snow_watch(uuid) to authenticated;

-- Worker: store the newest forecast. Returns whether the owner still needs an email for this storm.
create function private.record_snow_forecast(p_org uuid,p_forecast jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s private.snow_watch_state;storm text:=nullif(p_forecast->>'stormKey','');cfg public.configuration_versions;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if jsonb_typeof(p_forecast) is distinct from 'object' or jsonb_typeof(p_forecast->'days') is distinct from 'array' or length(p_forecast::text)>20000
  or coalesce(p_forecast->>'level','') not in('none','possible','likely') then raise exception 'VALIDATION';end if;
 insert into private.snow_watch_state(organization_id,forecast,checked_at) values(p_org,p_forecast,now())
  on conflict(organization_id) do update set forecast=excluded.forecast,checked_at=excluded.checked_at returning * into s;
 select * into cfg from public.configuration_versions where organization_id=p_org order by version desc limit 1;
 -- Email once per storm and level; an upgrade from possible to likely sends one more.
 return jsonb_build_object('notify',storm is not null and s.notified_key is distinct from storm and jsonb_array_length(private.snow_on_call(p_org))>0,
  'to',cfg.settings->>'notificationRecipient','company',cfg.settings->>'displayName','clients',private.snow_on_call(p_org));
end$$;
create function public.record_snow_forecast(p_org uuid,p_forecast jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.record_snow_forecast(p_org,p_forecast)$$;
create function private.mark_snow_notified(p_org uuid,p_key text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'FORBIDDEN' using errcode='42501';end if;
 update private.snow_watch_state set notified_key=left(p_key,80),notified_at=now() where organization_id=p_org;
end$$;
create function public.mark_snow_notified(p_org uuid,p_key text) returns void language sql security invoker set search_path='' as $$select private.mark_snow_notified(p_org,p_key)$$;
revoke all on function private.record_snow_forecast(uuid,jsonb),public.record_snow_forecast(uuid,jsonb),private.mark_snow_notified(uuid,text),public.mark_snow_notified(uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.record_snow_forecast(uuid,jsonb),public.record_snow_forecast(uuid,jsonb),private.mark_snow_notified(uuid,text),public.mark_snow_notified(uuid,text) to service_role;

-- Owner taps Cleared (or undoes it) for a storm visit.
create function private.set_snow_cleared(p_org uuid,p_job uuid,p_on date,p_cleared boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not private.staff(p_org,array['owner','admin']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_on is null or p_cleared is null or p_on>(now() at time zone 'America/Chicago')::date+1 or p_on<(now() at time zone 'America/Chicago')::date-60 then raise exception 'VALIDATION';end if;
 if not exists(select 1 from jsonb_array_elements(private.snow_on_call(p_org)) x where (x->>'job')::uuid=p_job) then raise exception 'NOT_FOUND';end if;
 if p_cleared then
  insert into public.snow_visits(organization_id,job_id,cleared_on,created_by) values(p_org,p_job,p_on,auth.uid()) on conflict(organization_id,job_id,cleared_on) do nothing;
  insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(p_org,auth.uid(),'snow.cleared',p_job,1,gen_random_uuid());
 else
  delete from public.snow_visits where organization_id=p_org and job_id=p_job and cleared_on=p_on;
  insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(p_org,auth.uid(),'snow.cleared_undone',p_job,1,gen_random_uuid());
 end if;
 return private.snow_on_call(p_org);
end$$;
create function public.set_snow_cleared(p_org uuid,p_job uuid,p_on date,p_cleared boolean) returns jsonb language sql security invoker set search_path='' as $$select private.set_snow_cleared(p_org,p_job,p_on,p_cleared)$$;
revoke all on function private.set_snow_cleared(uuid,uuid,date,boolean),public.set_snow_cleared(uuid,uuid,date,boolean) from public,anon,authenticated,service_role;
grant execute on function private.set_snow_cleared(uuid,uuid,date,boolean),public.set_snow_cleared(uuid,uuid,date,boolean) to authenticated;
