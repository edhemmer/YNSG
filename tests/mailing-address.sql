-- Synthetic fixture transaction starts in foundation.sql. One-screen estimate: new client + send, existing client + save.
update public.organizations set status='active' where id='20000000-0000-4000-8000-000000000001';
insert into public.configuration_versions(organization_id,version,settings) values('20000000-0000-4000-8000-000000000001',2,'{"displayName":"Synthetic Company","sender":"owner@example.invalid","notificationRecipient":"owner@example.invalid","region":"IL","policyVersion":"test","privacyVersion":"test-only","hourly":{"standardCents":7000,"communityCents":4500,"minimumMinutes":120}}');
update public.catalog_services set compliance='approved' where organization_id='20000000-0000-4000-8000-000000000001';
insert into private.google_accounts(organization_id,revision,encrypted_tokens,email,subject,scopes,gmail_test,test_key) values('20000000-0000-4000-8000-000000000001',1,'synthetic-ciphertext','owner@example.invalid','synthetic-account',array['https://www.googleapis.com/auth/gmail.send'],'accepted','90000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
select public.configure_mail_delivery('20000000-0000-4000-8000-000000000001',true,1,'90000000-0000-4000-8000-000000000001',2,'one-screen-mail-enable-01');
do $$declare svc uuid:=(select id from public.catalog_services where organization_id='20000000-0000-4000-8000-000000000001' limit 1);
 doc jsonb:='{"title":"Lawn Care Estimate","services":["Lawn Care"],"lines":[{"description":"Front yard mow, blow and trim","cents":8500}],"conditions":"Backyard not viewed.","paymentTerms":"Zelle or cash.","validDays":30}';
 client jsonb:='{"name":"Synthetic Landlord","email":"landlord@example.invalid","street":"1 Rental St","city":"DeKalb","state":"IL","postalCode":"60115"}';
 mailing jsonb:='{"street":"9 Owner Ct","city":"St. Charles","state":"IL","postalCode":"60174"}';a jsonb;b jsonb;c uuid;
begin
 begin perform public.create_estimate_with_mailing('20000000-0000-4000-8000-000000000001',jsonb_build_object('client',client,'serviceId',svc,'minutes',60,'document',doc,'send',false,'mailing','{"street":"9 Owner Ct"}'::jsonb),'mailing-key-bad-000001');raise exception 'TEST FAILED incomplete mailing';exception when raise_exception then if sqlerrm<>'MAILING_ADDRESS_INCOMPLETE' then raise;end if;end;
 a:=public.create_estimate_with_mailing('20000000-0000-4000-8000-000000000001',jsonb_build_object('client',client,'serviceId',svc,'minutes',60,'document',doc,'send',false,'mailing',mailing),'mailing-key-0000000001');
 b:=public.create_estimate_with_mailing('20000000-0000-4000-8000-000000000001',jsonb_build_object('client',client,'serviceId',svc,'minutes',60,'document',doc,'send',false,'mailing',mailing),'mailing-key-0000000001');
 c:=(a->>'customer')::uuid;
 perform pg_temp.assert_true(a=b,'estimate with mailing replays');
 perform pg_temp.assert_true((select mailing_street='9 Owner Ct' and mailing_city='St. Charles' and mailing_region='IL' and mailing_postal_code='60174' from public.customers where id=c),'mailing address saved on the customer');
 perform pg_temp.assert_true((select street='1 Rental St' from public.properties where customer_id=c),'service location stays the property');
 perform pg_temp.assert_true(private.customer_mailing_text('20000000-0000-4000-8000-000000000001',c)='9 Owner Ct, St. Charles, IL 60174','owner reads the mailing line');
 perform pg_temp.assert_true((public.set_customer_mailing('20000000-0000-4000-8000-000000000001',c,'{}'))->>'mailing' is null,'mailing address can be cleared');
 perform pg_temp.assert_true((select mailing_street is null from public.customers where id=c),'cleared');
 perform public.set_customer_mailing('20000000-0000-4000-8000-000000000001',c,mailing);
 begin perform public.set_customer_mailing('20000000-0000-4000-8000-000000000001',c,'{"street":"<b>x</b>","city":"St. Charles"}');raise exception 'TEST FAILED markup';exception when check_violation then null;end;
 begin perform public.set_customer_mailing('20000000-0000-4000-8000-000000000001',c,'{"street":"9 Owner Ct","city":"St. Charles","country":"US"}');raise exception 'TEST FAILED key';exception when raise_exception then if sqlerrm<>'VALIDATION' then raise;end if;end;
 perform pg_temp.assert_true((select count(*)>=2 from public.audit_events where object_id=c and action='customer.mailing_updated'),'mailing changes are audited');
 create temporary table mailing_customer on commit drop as select c id;
end$$;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002","session_id":"10000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$begin
 begin perform public.set_customer_mailing('20000000-0000-4000-8000-000000000001',(select id from mailing_customer),'{}');raise exception 'TEST FAILED cross tenant';exception when insufficient_privilege then null;end;
 perform pg_temp.assert_true(private.customer_mailing_text('20000000-0000-4000-8000-000000000001',(select id from mailing_customer)) is null,'another tenant cannot read the mailing address');
end$$;
reset role;
select pg_temp.assert_true(position('owner_estimate' in pg_get_functiondef('private.freeze_invoice_recipient()'::regprocedure))>0 and position('customer_mailing_text' in pg_get_functiondef('private.freeze_invoice_recipient()'::regprocedure))>0,'invoices freeze the mailing address and accept owner-estimate clients without a phone');
select pg_temp.assert_true(position('mailingAddress' in pg_get_functiondef('private.estimate_link_context(text)'::regprocedure))>0,'estimate page gets the mailing address');
rollback;
