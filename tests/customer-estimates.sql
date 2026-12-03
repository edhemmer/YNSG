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
do $$declare doc jsonb:='{"title":"Snow Clearing Estimate","services":["Snow Clearing"],"lines":[{"description":"Driveway and walks, per visit","cents":7000}],"conditions":"Service starts at 2 inches.","paymentTerms":"Zelle or cash.","validDays":30}';r jsonb;r2 jsonb;begin
 begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,jsonb_set(doc,'{lines,0,cents}','6000'),'estimate-send-key-bad-1');raise exception 'TEST FAILED mismatched total';exception when raise_exception then if sqlerrm<>'ESTIMATE_TOTAL_MISMATCH' then raise;end if;end;
 begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,jsonb_set(doc,'{title}','"<b>x</b>"'),'estimate-send-key-bad-2');raise exception 'TEST FAILED markup title';exception when raise_exception then if sqlerrm<>'VALIDATION' then raise;end if;end;
 begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',2,doc,'estimate-send-key-bad-3');raise exception 'TEST FAILED stale version';exception when raise_exception then if sqlerrm<>'STALE_REVISION' then raise;end if;end;
 -- Prices hidden on every line is allowed (total still comes from the quote).
 r:=public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,jsonb_set(doc,'{lines,0,cents}','null'),'estimate-send-key-0001');
 r:=public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,doc,'estimate-send-key-0002');
 r2:=public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,doc,'estimate-send-key-0002');
 perform pg_temp.assert_true(r=r2 and r->>'recipient'='snow@example.invalid','same key replays the same send to the request email');
 begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,jsonb_set(doc,'{title}','"Other Estimate"'),'estimate-send-key-0002');raise exception 'TEST FAILED key reuse';exception when raise_exception then if sqlerrm<>'IDEMPOTENCY_CONFLICT' then raise;end if;end;
end$$;
select pg_temp.assert_true((select count(*)=1 from public.outbox where kind='quote.published' and status='pending' and object_id='74000000-0000-4000-8000-000000000001'),'a newer send replaces the earlier queued estimate email');
select pg_temp.assert_true((select lines->0->>'cents'='7000' and total_cents=7000 from public.estimate_documents where quote_id='74000000-0000-4000-8000-000000000001'),'owner reads the estimate as sent');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002","session_id":"10000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$begin begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,'{}','estimate-cross-tenant-1');raise exception 'TEST FAILED cross tenant';exception when insufficient_privilege then null;end;end$$;
select pg_temp.assert_true((select count(*)=0 from public.estimate_documents),'another tenant cannot read estimates');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000003","session_id":"10000000-0000-4000-8000-000000000003","aal":"aal1"}',true);
do $$begin begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,'{}','estimate-customer-1');raise exception 'TEST FAILED customer send';exception when insufficient_privilege then null;end;end$$;
reset role;
select pg_temp.assert_true(not has_function_privilege('anon','public.estimate_link_context(text)','EXECUTE') and not has_function_privilege('authenticated','public.approve_estimate_link(text,text,text)','EXECUTE') and not has_function_privilege('authenticated','public.issue_estimate_link(uuid,uuid,uuid,text)','EXECUTE'),'customer link functions are server-only');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select count(*) from public.claim_outbox('20000000-0000-4000-8000-000000000001',5);
reset role;
create table pg_temp.estimate_claim as select id,lease_token from public.outbox where kind='quote.published' and status='leased';
grant select on pg_temp.estimate_claim to service_role;
set local role service_role;
do $$declare c record;issued jsonb;ctx jsonb;a jsonb;b jsonb;h text:=encode(sha256(convert_to('synthetic-estimate-token','UTF8')),'hex');begin
 select * into c from pg_temp.estimate_claim;
 perform pg_temp.assert_true(c.id is not null,'worker leases the estimate email');
 begin perform public.issue_estimate_link('20000000-0000-4000-8000-000000000001',c.id,gen_random_uuid(),h);raise exception 'TEST FAILED wrong lease';exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;end;
 issued:=public.issue_estimate_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,h);
 perform pg_temp.assert_true(issued->>'recipient'='snow@example.invalid' and (issued->>'expiresAt')::timestamptz>now()+interval '29 days','link goes to the estimate recipient for the valid days');
 perform pg_temp.assert_true(public.issue_estimate_link('20000000-0000-4000-8000-000000000001',c.id,c.lease_token,h)->>'version'='1','retry under the same lease reuses the link');
 ctx:=public.estimate_link_context(h);
 perform pg_temp.assert_true(ctx->>'status'='open' and ctx->>'title'='Snow Clearing Estimate' and ctx->>'name'='Synthetic Snow' and (ctx->>'totalCents')::int=7000,'customer sees the open branded estimate');
 begin perform public.estimate_link_context(encode(sha256(convert_to('wrong','UTF8')),'hex'));raise exception 'TEST FAILED unknown link';exception when raise_exception then if sqlerrm<>'LINK_UNAVAILABLE' then raise;end if;end;
 begin perform public.approve_estimate_link(h,'x','estimate-approve-key-001');raise exception 'TEST FAILED short name';exception when raise_exception then if sqlerrm<>'VALIDATION' then raise;end if;end;
 a:=public.approve_estimate_link(h,'Synthetic Snow','estimate-approve-key-001');
 b:=public.approve_estimate_link(h,'Synthetic Snow','estimate-approve-key-001');
 perform pg_temp.assert_true(a=b and a->>'status'='approved' and a->>'job' is not null,'approval replays to the same job');
 perform pg_temp.assert_true(public.approve_estimate_link(h,'Synthetic Snow','estimate-approve-key-002')->>'job'=a->>'job','a second tap returns the existing approval');
 perform pg_temp.assert_true(public.estimate_link_context(h)->>'status'='approved','link shows approved');
end$$;
reset role;
select pg_temp.assert_true((select status='accepted' from public.quotes where id='74000000-0000-4000-8000-000000000001'),'quote is accepted');
select pg_temp.assert_true((select count(*)=1 from public.approvals where quote_id='74000000-0000-4000-8000-000000000001' and method='email_link' and actor_id is null and evidence like '%Synthetic Snow%'),'approval evidence records the typed name');
select pg_temp.assert_true((select count(*)=1 from public.jobs where quote_id='74000000-0000-4000-8000-000000000001' and approved_version=1),'one job is created');
select pg_temp.assert_true((select count(*)=1 from public.outbox where kind='quote.owner_approved' and object_id='74000000-0000-4000-8000-000000000001'),'owner is notified once');
do $$begin begin insert into public.approvals(organization_id,quote_id,version,actor_id,evidence,method) values('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,null,'missing actor for staff','recorded_by_staff');raise exception 'TEST FAILED actorless staff approval';exception when check_violation or unique_violation then null;end;end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
do $$begin begin perform public.send_estimate('20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001',1,'{"title":"Snow Clearing Estimate","services":["Snow Clearing"],"lines":[{"description":"Driveway","cents":7000}],"conditions":"","paymentTerms":"","validDays":30}','estimate-after-approval-1');raise exception 'TEST FAILED send after approval';exception when raise_exception then if sqlerrm<>'TRANSITION' then raise;end if;end;end$$;
reset role;
rollback;
