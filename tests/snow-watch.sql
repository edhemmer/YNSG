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
-- Saved dates keep this fixture on call whatever day the suite runs.
insert into private.snow_windows values('20000000-0000-4000-8000-000000000001',(select j.id from public.jobs j join public.quotes q on q.id=j.quote_id join snow_est e on e.k='snow' and q.id=(e.r->>'quote')::uuid),'2026-12-01','2100-01-01');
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
-- A one-month client is on call only for that month, both days included.
update private.snow_windows set starts_on='2027-01-01',ends_on='2027-01-31' where job_id=(select j.id from public.jobs j join public.quotes q on q.id=j.quote_id join snow_est e on e.k='snow' and q.id=(e.r->>'quote')::uuid);
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2026-12-31','2026-12-31')) x)='','not on call the day before the start');
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2027-01-01','2027-01-01')) x)='Snowy Neighbor','on call on the first day');
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2027-01-31','2027-01-31')) x)='Snowy Neighbor','on call on the last day');
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2027-02-01','2027-02-01')) x)='','off call the day after the end');
-- The storm email goes by the days snow is due, not the day the forecast is read.
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select pg_temp.assert_true(jsonb_array_length(public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[{"date":"2026-12-31","inches":0},{"date":"2027-01-01","inches":3}],"level":"likely","stormKey":"window-in","headline":"Snow"}')->'clients')=1,'snow due on the first day includes the client');
select pg_temp.assert_true(not (public.record_snow_forecast('20000000-0000-4000-8000-000000000001','{"days":[{"date":"2027-01-31","inches":0},{"date":"2027-02-01","inches":3}],"level":"likely","stormKey":"window-out","headline":"Snow"}')->>'notify')::boolean,'snow due after the end sends no email');
reset role;
-- Without saved dates a job runs through April 30 of its season.
delete from private.snow_windows;
update public.jobs set created_at='2026-12-15T18:00:00Z' where id=(select j.id from public.jobs j join public.quotes q on q.id=j.quote_id join snow_est e on e.k='snow' and q.id=(e.r->>'quote')::uuid);
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2027-04-30','2027-04-30')) x)='Snowy Neighbor','default season includes April 30');
select pg_temp.assert_true((select coalesce(string_agg(x->>'name',','),'') from jsonb_array_elements(private.snow_on_call_between('20000000-0000-4000-8000-000000000001','2027-05-01','2027-05-01')) x)='','default season ends after April 30');
-- Permanent delete works for a request with an estimate document, and refuses one with a cleared visit.
insert into public.snow_visits(organization_id,job_id,cleared_on,created_by) values('20000000-0000-4000-8000-000000000001',(select j.id from public.jobs j join public.quotes q on q.id=j.quote_id join snow_est e on e.k='snow' and q.id=(e.r->>'quote')::uuid),'2027-01-05','00000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
create temporary table snow_requests as select e.k,r.id,r.revision from snow_est e join public.quotes q on q.id=(e.r->>'quote')::uuid join public.service_requests r on r.id=q.request_id;
do $$begin begin perform public.erase_service_request('20000000-0000-4000-8000-000000000001',(select id from snow_requests where k='snow'),(select revision from snow_requests where k='snow'),'erase-snow-visit-0001');raise exception 'TEST FAILED erased a cleared visit';exception when raise_exception then if sqlerrm<>'ERASE_HAS_BILLING' then raise;end if;end;end$$;
select pg_temp.assert_true((public.erase_service_request('20000000-0000-4000-8000-000000000001',(select id from snow_requests where k='lawn'),(select revision from snow_requests where k='lawn'),'erase-estimate-0001')->>'erased')::boolean,'a request with an estimate document can be erased');
reset role;
select pg_temp.assert_true((select count(*)=1 from public.estimate_documents) and (select count(*)=1 from public.jobs) and not exists(select 1 from public.service_requests r join snow_requests s on s.id=r.id where s.k='lawn'),'only the erased request, its estimate and its job are gone');
rollback;
