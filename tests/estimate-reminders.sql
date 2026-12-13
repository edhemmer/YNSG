-- Synthetic fixture transaction starts in foundation.sql; no real customers, links or emails.
-- Estimate reminders: queued with each send, carry the original link, stop on accept/decline/resend,
-- and an answered estimate puts the customer on the marketing list.
update public.organizations set status='active' where id='20000000-0000-4000-8000-000000000001';
insert into public.configuration_versions(organization_id,version,settings) values('20000000-0000-4000-8000-000000000001',2,'{"displayName":"Synthetic Company","sender":"owner@example.invalid","notificationRecipient":"owner@example.invalid"}');
insert into private.google_accounts(organization_id,revision,encrypted_tokens,email,subject,scopes,gmail_test,test_key) values('20000000-0000-4000-8000-000000000001',1,'synthetic-ciphertext','owner@example.invalid','synthetic-account',array['https://www.googleapis.com/auth/gmail.send'],'accepted','90000000-0000-4000-8000-000000000001');
insert into private.marketing_settings(organization_id,crm_feed_starts_at) values('20000000-0000-4000-8000-000000000001',now()-interval '1 day');
insert into public.customers(organization_id,id,display_name) values('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000009','Synthetic Landlord');
insert into public.service_requests(organization_id,id,customer_id,service_id,privacy_version,original_submission)
 select s.organization_id,r.id,r.customer,s.id,'test-only',r.sub
 from public.catalog_services s,(values
  ('75000000-0000-4000-8000-000000000001'::uuid,'30000000-0000-4000-8000-000000000009'::uuid,'{"name":"Synthetic Landlord","street":"9 Test St","city":"DeKalb","state":"IL","email":"landlord@example.invalid","service":"Lawn care"}'::jsonb),
  ('75000000-0000-4000-8000-000000000002'::uuid,'30000000-0000-4000-8000-000000000002'::uuid,'{"name":"Synthetic Decline","street":"8 Test St","city":"DeKalb","state":"IL","email":"decline@example.invalid","service":"Lawn care"}'::jsonb)) r(id,customer,sub)
 where s.organization_id='20000000-0000-4000-8000-000000000001' and s.name='Lawn care';
insert into public.quotes(organization_id,id,request_id,customer_id) values
 ('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000001','75000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000009'),
 ('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000002','75000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002');
insert into public.quote_versions(organization_id,quote_id,version,scope,labor_cents,duration_minutes,snapshot) values
 ('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000001',1,'Mow, trim, edge and blow',4000,60,'{}'),
 ('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000002',1,'Mow, trim, edge and blow',4000,60,'{}');

-- Send window: evenings, nights and Sundays move to the next 8am Central.
select pg_temp.assert_true(private.estimate_reminder_slot('2026-12-14 10:00 America/Chicago')='2026-12-14 10:00 America/Chicago','a weekday morning keeps its time');
select pg_temp.assert_true(private.estimate_reminder_slot('2026-12-14 21:30 America/Chicago')='2026-12-15 08:00 America/Chicago','an evening moves to the next morning');
select pg_temp.assert_true(private.estimate_reminder_slot('2026-12-14 03:00 America/Chicago')='2026-12-14 08:00 America/Chicago','early morning waits until 8am');
select pg_temp.assert_true(private.estimate_reminder_slot('2026-12-12 20:00 America/Chicago')='2026-12-14 08:00 America/Chicago','Saturday night skips Sunday');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
select public.configure_mail_delivery('20000000-0000-4000-8000-000000000001',true,1,'90000000-0000-4000-8000-000000000001',2,'reminder-mail-enable-0001');
do $$declare doc jsonb:='{"title":"Lawn Care Estimate","services":["Lawn Care"],"lines":[{"description":"Mow, trim, edge and blow","cents":4000}],"conditions":"Visits may move for rain.","paymentTerms":"Zelle or cash.","validDays":14}';begin
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000001',1,doc,'reminder-send-key-0001');
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000001',1,doc,'reminder-send-key-0001');
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000002',1,doc,'reminder-send-key-0002');
end$$;
reset role;

-- Three reminders per send: two resends 24 hours apart starting at 48 hours, then the final note.
select pg_temp.assert_true((select count(*)=3 from public.outbox where object_id='76000000-0000-4000-8000-000000000001' and kind in('quote.reminder','quote.final_note') and status='pending'),'a send queues exactly three reminders, and a replayed send adds none');
select pg_temp.assert_true((select array_agg(payload->>'step' order by next_attempt_at)=array['1','2','3'] and array_agg(kind order by next_attempt_at)=array['quote.reminder','quote.reminder','quote.final_note']
 from public.outbox where object_id='76000000-0000-4000-8000-000000000001' and kind in('quote.reminder','quote.final_note')),'reminder, reminder, then final note');
select pg_temp.assert_true((select bool_and(r.next_attempt_at>=now()+interval '48 hours' and r.payload->>'source'=s.id::text and r.payload->>'recipient'='landlord@example.invalid')
 from public.outbox r join public.outbox s on s.object_id=r.object_id and s.kind='quote.published'
 where r.object_id='76000000-0000-4000-8000-000000000001' and r.kind in('quote.reminder','quote.final_note')),'nothing goes before 48 hours, and each reminder points at the original email');
select pg_temp.assert_true((select bool_and(b.next_attempt_at>=a.next_attempt_at+interval '24 hours') from public.outbox a join public.outbox b on b.object_id=a.object_id and (b.payload->>'step')::int=(a.payload->>'step')::int+1
 where a.object_id='76000000-0000-4000-8000-000000000001' and a.kind in('quote.reminder','quote.final_note') and b.kind in('quote.reminder','quote.final_note')),'each later step is at least 24 hours after the one before');

-- The worker claims the estimate emails but not reminders that aren't due yet.
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select count(*) from public.claim_outbox('20000000-0000-4000-8000-000000000001',10);
reset role;
select pg_temp.assert_true((select count(*)=0 from public.outbox where kind in('quote.reminder','quote.final_note') and status<>'pending'),'reminders that are not due stay waiting');
create table pg_temp.first_claim as select id,object_id,lease_token from public.outbox where kind='quote.published' and status='leased';
grant select on pg_temp.first_claim to service_role;
set local role service_role;
do $$declare c record;begin
 for c in select * from pg_temp.first_claim loop
  perform public.issue_estimate_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,encode(sha256(convert_to('token-'||c.object_id,'UTF8')),'hex'));
  perform public.begin_delivery('20000000-0000-4000-8000-000000000001',c.id,c.lease_token);
  perform public.finish_delivery('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,'accepted','synthetic-provider',null);
 end loop;
end$$;
reset role;
select pg_temp.assert_true((select count(*)=2 from public.outbox where kind='quote.published' and status='accepted'),'both estimate emails went out');

-- Time passes: the first reminder is due.
update public.outbox set next_attempt_at=now()-interval '1 minute' where kind='quote.reminder' and payload->>'step'='1';
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select count(*) from public.claim_outbox('20000000-0000-4000-8000-000000000001',10);
reset role;
create table pg_temp.reminder_claim as select id,object_id,lease_token from public.outbox where kind='quote.reminder' and status='leased';
grant select on pg_temp.reminder_claim to service_role;
select pg_temp.assert_true((select count(*)=2 from pg_temp.reminder_claim),'only the due first reminders are claimed');
set local role service_role;
do $$declare c record;r jsonb;begin
 select * into c from pg_temp.reminder_claim where object_id='76000000-0000-4000-8000-000000000001';
 begin perform public.estimate_reminder_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,encode(sha256(convert_to('a-new-token','UTF8')),'hex'));raise exception 'TEST FAILED new link';exception when raise_exception then if sqlerrm<>'LINK_UNAVAILABLE' then raise;end if;end;
 begin perform public.estimate_reminder_link('20000000-0000-4000-8000-000000000001',c.id,gen_random_uuid(),encode(sha256(convert_to('token-'||c.object_id,'UTF8')),'hex'));raise exception 'TEST FAILED wrong lease';exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;end;
 r:=public.estimate_reminder_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,encode(sha256(convert_to('token-'||c.object_id,'UTF8')),'hex'));
 perform pg_temp.assert_true(r->>'recipient'='landlord@example.invalid' and (r->>'step')::int=1 and (r->>'validDays')::int=14
  and (r->>'expiresAt')::timestamptz<now()+interval '15 days','the reminder carries the original link and its original expiry');
 perform public.begin_delivery('20000000-0000-4000-8000-000000000001',c.id,c.lease_token);
 perform public.finish_delivery('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,'accepted','synthetic-provider',null);
end$$;
reset role;
select pg_temp.assert_true(not has_function_privilege('authenticated','public.estimate_reminder_link(uuid,uuid,uuid,text)','EXECUTE') and not has_function_privilege('anon','public.estimate_reminder_link(uuid,uuid,uuid,text)','EXECUTE'),'reminder link check is server-only');

-- The customer accepts: every remaining reminder stops, including one already leased, and they join the marketing list.
select pg_temp.assert_true(not exists(select 1 from public.marketing_contacts where email='landlord@example.invalid'),'no marketing entry while the estimate is open');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.approve_estimate_link(encode(sha256(convert_to('token-76000000-0000-4000-8000-000000000001','UTF8')),'hex'),'Synthetic Landlord','reminder-approve-key-01');
reset role;
select pg_temp.assert_true((select count(*)=2 from public.outbox where object_id='76000000-0000-4000-8000-000000000001' and kind in('quote.reminder','quote.final_note') and status='suppressed'),'accepting stops the rest of the reminders');
select pg_temp.assert_true((select count(*)=1 from public.outbox where object_id='76000000-0000-4000-8000-000000000001' and kind='quote.reminder' and status='accepted'),'the reminder already sent stays on record');
select pg_temp.assert_true(exists(select 1 from public.marketing_contacts where email='landlord@example.invalid' and subscribed and customer_id='30000000-0000-4000-8000-000000000009'),'an accepted estimate puts the customer on the marketing list');

-- The other customer declines while their first reminder is leased: it is suppressed before sending.
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.decline_estimate_link(encode(sha256(convert_to('token-76000000-0000-4000-8000-000000000002','UTF8')),'hex'),'','reminder-decline-key-01');
do $$declare c record;begin
 select * into c from pg_temp.reminder_claim where object_id='76000000-0000-4000-8000-000000000002';
 perform pg_temp.assert_true(coalesce(public.begin_delivery('20000000-0000-4000-8000-000000000001',c.id,c.lease_token)->>'status','suppressed')='suppressed','a declined estimate gets no further reminder');
exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;
end$$;
reset role;
select pg_temp.assert_true((select count(*)=3 from public.outbox where object_id='76000000-0000-4000-8000-000000000002' and kind in('quote.reminder','quote.final_note') and status='suppressed'),'declining stops every reminder');
select pg_temp.assert_true(exists(select 1 from public.marketing_contacts where email='decline@example.invalid' and subscribed),'a declined estimate also puts the customer on the marketing list');
select pg_temp.assert_true((select count(*)=0 from public.outbox where kind in('quote.reminder','quote.final_note') and status in('pending','leased','failed')),'no reminder is left waiting');

-- A resend of an open estimate retires the old reminders and starts a fresh sequence.
insert into public.quotes(organization_id,id,request_id,customer_id) values('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000003','75000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000009');
insert into public.quote_versions(organization_id,quote_id,version,scope,labor_cents,duration_minutes,snapshot) values('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000003',1,'Mow, trim, edge and blow',4000,60,'{}');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
do $$declare doc jsonb:='{"title":"Lawn Care Estimate","services":["Lawn Care"],"lines":[{"description":"Mow, trim, edge and blow","cents":4000}],"conditions":"","paymentTerms":"","validDays":14}';begin
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000003',1,doc,'reminder-send-key-0003');
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','76000000-0000-4000-8000-000000000003',1,jsonb_set(doc,'{title}','"Lawn Care Estimate (updated)"'),'reminder-send-key-0004');
end$$;
reset role;
select pg_temp.assert_true((select count(*) filter(where status='pending')=3 and count(*) filter(where status='suppressed')=3 from public.outbox where object_id='76000000-0000-4000-8000-000000000003' and kind in('quote.reminder','quote.final_note')),'a resend replaces the reminder sequence');

-- Marketing: the retired estimate follow-up is no longer queued.
select pg_temp.assert_true(position('if false then' in pg_get_functiondef('public.marketing_automation_plan(uuid)'::regprocedure))>0,'marketing estimate follow-up retired');
rollback;
