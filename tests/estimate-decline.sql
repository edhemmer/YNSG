-- Synthetic fixture transaction starts in foundation.sql; no real customers, links or emails.
update public.organizations set status='active' where id='20000000-0000-4000-8000-000000000001';
insert into public.configuration_versions(organization_id,version,settings) values('20000000-0000-4000-8000-000000000001',2,'{"displayName":"Synthetic Company","sender":"owner@example.invalid","notificationRecipient":"owner@example.invalid"}');
insert into private.google_accounts(organization_id,revision,encrypted_tokens,email,subject,scopes,gmail_test,test_key) values('20000000-0000-4000-8000-000000000001',1,'synthetic-ciphertext','owner@example.invalid','synthetic-account',array['https://www.googleapis.com/auth/gmail.send'],'accepted','90000000-0000-4000-8000-000000000001');
insert into public.service_requests(organization_id,id,customer_id,service_id,privacy_version,original_submission)
 select s.organization_id,'73000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',s.id,'test-only','{"name":"Synthetic Snow","street":"1 Test St","city":"DeKalb","state":"IL","email":"snow@example.invalid","service":"Snow clearing"}'
 from public.catalog_services s where s.organization_id='20000000-0000-4000-8000-000000000001' limit 1;
insert into public.quotes(organization_id,id,request_id,customer_id) values('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
insert into public.quote_versions(organization_id,quote_id,version,scope,labor_cents,duration_minutes,snapshot) values('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,'Driveway and walks snow clearing per visit',7000,60,'{}');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
select public.configure_mail_delivery('20000000-0000-4000-8000-000000000001',true,1,'90000000-0000-4000-8000-000000000001',2,'estimate-mail-enable-0001');
do $$declare doc jsonb:='{"title":"Lawn Care Estimate","services":["Lawn Care"],"lines":[{"description":"Front yard mow, blow and trim","cents":7000}],"conditions":"Backyard not viewed.","paymentTerms":"Zelle or cash.","validDays":30}';begin
 perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,doc,'decline-send-key-0001');
end$$;
reset role;
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select count(*) from public.claim_outbox('20000000-0000-4000-8000-000000000001',5);
reset role;
create table pg_temp.estimate_claim as select id,lease_token from public.outbox where kind='quote.published' and status='leased';
grant select on pg_temp.estimate_claim to service_role;
set local role service_role;
do $$declare c record;a jsonb;b jsonb;h text:=encode(sha256(convert_to('synthetic-decline-token','UTF8')),'hex');begin
 select * into c from pg_temp.estimate_claim;
 perform public.issue_estimate_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,h);
 perform pg_temp.assert_true(public.estimate_link_context(h)->>'status'='open','estimate starts open');
 begin perform public.decline_estimate_link(h,'<b>no</b>','decline-key-000000001');raise exception 'TEST FAILED markup reason';exception when raise_exception then if sqlerrm<>'VALIDATION' then raise;end if;end;
 begin perform public.decline_estimate_link(h,'','short');raise exception 'TEST FAILED short key';exception when raise_exception then if sqlerrm<>'VALIDATION' then raise;end if;end;
 a:=public.decline_estimate_link(h,'Found someone closer','decline-key-000000001');
 b:=public.decline_estimate_link(h,'Found someone closer','decline-key-000000001');
 perform pg_temp.assert_true(a=b and a->>'status'='declined','decline replays the same result');
 begin perform public.decline_estimate_link(h,'Different reason','decline-key-000000001');raise exception 'TEST FAILED key reuse';exception when raise_exception then if sqlerrm<>'IDEMPOTENCY_CONFLICT' then raise;end if;end;
 perform pg_temp.assert_true(public.decline_estimate_link(h,'','decline-key-000000002')->>'status'='declined','a second tap shows the decline again');
 perform pg_temp.assert_true(public.estimate_link_context(h)->>'status'='declined','link shows declined');
 begin perform public.approve_estimate_link(h,'Synthetic Snow','approve-after-decline-1');raise exception 'TEST FAILED approve after decline';exception when raise_exception then if sqlerrm<>'LINK_UNAVAILABLE' then raise;end if;end;
end$$;
reset role;
select pg_temp.assert_true((select status='declined' from public.quotes where id='74000000-0000-4000-8000-000000000001'),'quote is declined');
select pg_temp.assert_true((select count(*)=0 from public.jobs where quote_id='74000000-0000-4000-8000-000000000001'),'no job is created');
select pg_temp.assert_true((select count(*)=1 from public.outbox where kind='quote.owner_declined' and payload->>'reason'='Found someone closer'),'owner is notified once with the reason');
select pg_temp.assert_true((select count(*)=1 from public.audit_events where action='quote.customer_declined'),'decline is audited');
select pg_temp.assert_true(not has_function_privilege('anon','public.decline_estimate_link(text,text,text)','EXECUTE') and not has_function_privilege('authenticated','public.decline_estimate_link(text,text,text)','EXECUTE'),'decline is server-only');
rollback;
