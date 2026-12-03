-- Synthetic fixture transaction starts in foundation.sql. On-call snow clients and the forecast watch.
update public.organizations set status='active' where id='20000000-0000-4000-8000-000000000001';
insert into public.configuration_versions(organization_id,version,settings) values('20000000-0000-4000-8000-000000000001',2,'{"displayName":"Synthetic Company","sender":"owner@example.invalid","notificationRecipient":"owner@example.invalid","region":"IL","policyVersion":"test","privacyVersion":"test-only","hourly":{"standardCents":7000,"communityCents":4500,"minimumMinutes":120}}');
update public.catalog_services set compliance='approved' where organization_id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
create temporary table snow_est(k text,r jsonb) on commit drop;
insert into snow_est select 'snow',public.create_estimate('20000000-0000-4000-8000-000000000001',jsonb_build_object('client','{"name":"Snowy Neighbor","phone":"815-555-0100","email":"","street":"1 Test St","city":"DeKalb","state":"IL","postalCode":"60115"}'::jsonb,'serviceId',(select id from public.catalog_services where organization_id='20000000-0000-4000-8000-000000000001' limit 1),'minutes',30,'send',false,
 'document','{"title":"Snow Clearing Estimate","services":["Snow Clearing"],"lines":[{"description":"Driveway and walks, per visit","cents":7000}],"conditions":"","paymentTerms":"","validDays":30}'::jsonb),'snow-watch-estimate-key-01');
insert into snow_est select 'lawn',public.create_estimate('20000000-0000-4000-8000-000000000001',jsonb_build_object('client','{"name":"Lawn Neighbor","phone":"815-555-0101","email":"","street":"2 Test St","city":"DeKalb","state":"IL","postalCode":"60115"}'::jsonb,'serviceId',(select id from public.catalog_services where organization_id='20000000-0000-4000-8000-000000000001' limit 1),'minutes',30,'send',false,
 'document','{"title":"Lawn Care Estimate","services":["Lawn Care"],"lines":[{"description":"Mow, trim, edge","cents":4000}],"conditions":"","paymentTerms":"","validDays":30}'::jsonb),'snow-watch-estimate-key-02');
select pg_temp.assert_true(jsonb_array_length(public.snow_watch('20000000-0000-4000-8000-000000000001')->'clients')=0,'sent estimates are not on call until approved');
reset role;
insert into public.approvals(organization_id,quote_id,version,actor_id,evidence,method) select q.organization_id,q.id,1,'00000000-0000-4000-8000-000000000001','Synthetic approval for snow watch test','recorded_by_staff' from public.quotes q join snow_est e on q.id=(e.r->>'quote')::uuid;
update public.quotes q set status='accepted',revision=revision+1 from snow_est e where q.id=(e.r->>'quote')::uuid;
insert into public.jobs(organization_id,quote_id,approved_version,customer_id) select q.organization_id,q.id,1,q.customer_id from public.quotes q join snow_est e on q.id=(e.r->>'quote')::uuid;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
create temporary table snow_view as select public.snow_watch('20000000-0000-4000-8000-000000000001') v;
select pg_temp.assert_true(jsonb_array_length((select v->'clients' from snow_view))=1 and (select v->'clients'->0->>'name' from snow_view)='Snowy Neighbor' and (select (v->'clients'->0->>'perVisitCents')::int from snow_view)=7000,'only approved snow clients are on call, with their per-visit price');
select pg_temp.assert_true(jsonb_array_length(public.set_snow_cleared('20000000-0000-4000-8000-000000000001',(select (v->'clients'->0->>'job')::uuid from snow_view),(now() at time zone 'America/Chicago')::date,true))=1,'mark cleared');
select pg_temp.assert_true((public.snow_watch('20000000-0000-4000-8000-000000000001')->'clients'->0->>'clearedToday')::boolean,'cleared today shows');
select public.set_snow_cleared('20000000-0000-4000-8000-000000000001',(select (v->'clients'->0->>'job')::uuid from snow_view),(now() at time zone 'America/Chicago')::date,true);
select pg_temp.assert_true((select count(*)=1 from public.snow_visits),'tapping twice logs one visit');
select public.set_snow_cleared('20000000-0000-4000-8000-000000000001',(select (v->'clients'->0->>'job')::uuid from snow_view),(now() at time zone 'America/Chicago')::date,false);
select pg_temp.assert_true((select count(*)=0 from public.snow_visits),'undo removes the visit');
do $$begin begin perform public.set_snow_cleared('20000000-0000-4000-8000-000000000001',(select j.id from public.jobs j join public.quotes q on q.id=j.quote_id join snow_est e on e.k='lawn' and q.id=(e.r->>'quote')::uuid),(now() at time zone 'America/Chicago')::date,true);raise exception 'TEST FAILED lawn job';exception when raise_exception then if sqlerrm<>'NOT_FOUND' then raise;end if;end;end$$;
do $$begin begin perform public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[],"level":"none"}');raise exception 'TEST FAILED owner records forecast';exception when insufficient_privilege then null;end;end$$;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002","session_id":"10000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$begin begin perform public.snow_watch('20000000-0000-4000-8000-000000000001');raise exception 'TEST FAILED cross tenant';exception when insufficient_privilege then null;end;end$$;
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select pg_temp.assert_true((public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[{"date":"2026-12-03","inches":3}],"level":"likely","stormKey":"2026-12-03:likely","headline":"Snow"}')->>'notify')::boolean,'new storm with on-call clients needs an email');
select public.mark_snow_notified('20000000-0000-4000-8000-000000000001','2026-12-03:likely');
select pg_temp.assert_true(not (public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[],"level":"likely","stormKey":"2026-12-03:likely","headline":"Snow"}')->>'notify')::boolean,'same storm emails once');
select pg_temp.assert_true(not (public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[],"level":"none","stormKey":null,"headline":"No snow"}')->>'notify')::boolean,'no snow, no email');
reset role;
rollback;
