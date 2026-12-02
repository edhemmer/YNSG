-- One-screen estimate (Jobber-style): pick an existing client or add a new one, price services from the job
-- menu, and save or send in one atomic command. Reuses the request, quote and estimate commands, so approval,
-- jobs, invoices and history work exactly as before. No dates are needed to estimate.

-- Client search for the estimate screen: name, best contact and newest address.
create function private.estimate_clients(p_org uuid,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text:=btrim(coalesce(p_query,''));
begin
 if not private.staff(p_org,array['owner','admin']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if length(q)>80 then raise exception 'VALIDATION';end if;
 return coalesce((select jsonb_agg(x order by x->>'name') from (
  select jsonb_build_object('id',c.id,'name',c.display_name,
   'phone',(select k.phone from public.contacts k where k.organization_id=c.organization_id and k.customer_id=c.id and coalesce(k.phone,'')<>'' order by k.id limit 1),
   'email',(select k.email from public.contacts k where k.organization_id=c.organization_id and k.customer_id=c.id and coalesce(k.email,'')<>'' order by k.id limit 1),
   'street',p.street,'city',p.city,'state',p.region,'postalCode',p.postal_code) x
  from public.customers c
  left join lateral (select * from public.properties p where p.organization_id=c.organization_id and p.customer_id=c.id order by p.created_at desc limit 1) p on true
  where c.organization_id=p_org and c.archived_at is null
   and (q='' or c.display_name ilike '%'||replace(replace(q,'%',''),'_','')||'%'
    or exists(select 1 from public.contacts k where k.organization_id=c.organization_id and k.customer_id=c.id and (k.phone ilike '%'||replace(replace(q,'%',''),'_','')||'%' or k.email ilike '%'||replace(replace(q,'%',''),'_','')||'%'))
    or p.street ilike '%'||replace(replace(q,'%',''),'_','')||'%')
  order by c.display_name limit 12) s),'[]'::jsonb);
end$$;
create function public.estimate_clients(p_org uuid,p_query text) returns jsonb language sql stable security invoker set search_path='' as $$select private.estimate_clients(p_org,p_query)$$;
revoke all on function private.estimate_clients(uuid,text),public.estimate_clients(uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.estimate_clients(uuid,text),public.estimate_clients(uuid,text) to authenticated;

-- Create (and optionally send) an estimate in one step.
-- p_input: {customerId?|client:{name,phone,email,street,city,state,postalCode}, serviceId, minutes, document:{...estimate document}, send}
create function private.create_estimate(p_org uuid,p_input jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cfg public.configuration_versions;s public.catalog_services;c uuid;prop uuid;r uuid;prior private.command_receipts;fingerprint text;result jsonb;
 cl jsonb:=p_input->'client';doc jsonb:=p_input->'document';minutes integer;total bigint:=0;line jsonb;quote jsonb;sent jsonb;
 nm text;em text;ph text;st text;ci text;rg text;zp text;summary text;
begin
 if not private.staff(p_org,array['owner','admin']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if p_key is null or length(p_key) not between 16 and 100 or jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(doc) is distinct from 'object'
  or jsonb_typeof(doc->'lines') is distinct from 'array' or jsonb_array_length(doc->'lines') not between 1 and 40
  or jsonb_typeof(p_input->'minutes') is distinct from 'number' or jsonb_typeof(p_input->'send') is distinct from 'boolean' then raise exception 'VALIDATION';end if;
 minutes:=(p_input->>'minutes')::numeric::integer;if minutes not between 1 and 1440 then raise exception 'VALIDATION';end if;
 for line in select * from jsonb_array_elements(doc->'lines') loop
  if jsonb_typeof(line->'cents')<>'number' then raise exception 'VALIDATION';end if;total:=total+(line->>'cents')::numeric::bigint;
 end loop;
 if total not between 0 and 999999999 then raise exception 'VALIDATION';end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),p_input)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':create-estimate:'||p_key,0));
 select * into prior from private.command_receipts where organization_id=p_org and command='CreateEstimate' and key=p_key;
 if found then if prior.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;return prior.result;end if;
 select * into cfg from public.configuration_versions where organization_id=p_org order by version desc limit 1;
 if cfg.version is null then raise exception 'SETUP_REQUIRED';end if;
 select * into s from public.catalog_services where organization_id=p_org and id=(p_input->>'serviceId')::uuid and compliance in('approved','review');
 if s.id is null then raise exception 'SERVICE_REVIEW_REQUIRED';end if;
 if p_input ? 'customerId' then
  select id into c from public.customers where organization_id=p_org and id=(p_input->>'customerId')::uuid and archived_at is null;
  if c is null then raise exception 'NOT_FOUND';end if;
  select display_name into nm from public.customers where organization_id=p_org and id=c;
  select k.email into em from public.contacts k where k.organization_id=p_org and k.customer_id=c and coalesce(k.email,'')<>'' order by k.id limit 1;
  select k.phone into ph from public.contacts k where k.organization_id=p_org and k.customer_id=c and coalesce(k.phone,'')<>'' order by k.id limit 1;
  select p.id,p.street,p.city,p.region,p.postal_code into prop,st,ci,rg,zp from public.properties p where p.organization_id=p_org and p.customer_id=c order by p.created_at desc limit 1;
  em:=coalesce(nullif(lower(btrim(coalesce(cl->>'email',''))),''),em);ph:=coalesce(nullif(btrim(coalesce(cl->>'phone','')),''),ph);
  if prop is null and length(btrim(coalesce(cl->>'street','')))>=2 and length(btrim(coalesce(cl->>'city','')))>=2 then
   st:=btrim(cl->>'street');ci:=btrim(cl->>'city');rg:=coalesce(nullif(btrim(cl->>'state'),''),cfg.settings->>'region','IL');zp:=nullif(btrim(coalesce(cl->>'postalCode','')),'');
   insert into public.properties(organization_id,customer_id,street,city,region,postal_code) values(p_org,c,st,ci,rg,zp) returning id into prop;
  end if;
  if prop is null then raise exception 'ADDRESS_REQUIRED';end if;
  if em is not null and (length(em)>254 or em!~'^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$') then raise exception 'VALIDATION';end if;
 else
  if jsonb_typeof(cl) is distinct from 'object' then raise exception 'VALIDATION';end if;
  nm:=btrim(coalesce(cl->>'name',''));em:=nullif(lower(btrim(coalesce(cl->>'email',''))),'');ph:=nullif(btrim(coalesce(cl->>'phone','')),'');
  st:=btrim(coalesce(cl->>'street',''));ci:=btrim(coalesce(cl->>'city',''));rg:=btrim(coalesce(cl->>'state',''));zp:=nullif(btrim(coalesce(cl->>'postalCode','')),'');
  if length(nm) not between 2 and 160 or (em is null and ph is null) or length(st) not between 2 and 200 or length(ci) not between 2 and 80 or length(rg) not between 2 and 80
   or coalesce(zp,'')!~'^[0-9]{5}(-[0-9]{4})?$' or length(coalesce(ph,''))>35 or length(coalesce(em,''))>254
   or (em is not null and em!~'^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$') or concat(nm,ph,st,ci,rg) ~ '[<>[:cntrl:]]' then raise exception 'VALIDATION';end if;
  insert into public.customers(organization_id,display_name) values(p_org,nm) returning id into c;
  insert into public.contacts(organization_id,customer_id,name,email,phone,relationship) values(p_org,c,nm,em,ph,'owner-entered contact');
  insert into public.properties(organization_id,customer_id,street,city,region,postal_code) values(p_org,c,st,ci,rg,zp) returning id into prop;
 end if;
 summary:=left(coalesce(nullif(btrim(doc->>'title'),''),s.name||' estimate'),120);
 insert into public.service_requests(organization_id,customer_id,property_id,service_id,original_submission,privacy_version,status)
  values(p_org,c,prop,s.id,jsonb_build_object('name',nm,'email',coalesce(em,''),'phone',coalesce(ph,''),'street',st,'city',ci,'state',rg,'postalCode',coalesce(zp,''),
   'source','owner_estimate','service',s.name,'task',summary,'services',jsonb_build_array(jsonb_build_object('service',s.name,'task',summary))),
   coalesce(cfg.settings->>'privacyVersion',cfg.settings->>'policyVersion'),'reviewing') returning id into r;
 insert into public.service_request_items(organization_id,request_id,position,service_id,task) values(p_org,r,1,s.id,summary);
 insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(p_org,auth.uid(),'request.owner_created',r,1,gen_random_uuid());
 quote:=private.publish_flexible_quote(p_org,r,1,
  left((select string_agg('- '||(l->>'description'),E'\n') from jsonb_array_elements(doc->'lines') l),4000)||E'\n',minutes,false,false,c,p_key||':quote',1,null,total::integer);
 if (p_input->>'send')::boolean then
  sent:=private.send_estimate(p_org,(quote->>'id')::uuid,(quote->>'version')::integer,doc||jsonb_build_object('recipient',coalesce(em,'')),p_key||':send');
 else
  perform private.save_estimate_document(p_org,(quote->>'id')::uuid,(quote->>'version')::integer,doc,coalesce(em,''));
 end if;
 result:=jsonb_build_object('request',r,'quote',quote->>'id','version',(quote->>'version')::integer,'customer',c,'sent',sent is not null,'recipient',sent->>'recipient');
 insert into private.command_receipts values(p_org,'CreateEstimate',p_key,fingerprint,result,now());return result;
end$$;
create function public.create_estimate(p_org uuid,p_input jsonb,p_key text) returns jsonb language sql security invoker set search_path='' as $$select private.create_estimate(p_org,p_input,p_key)$$;
revoke all on function private.create_estimate(uuid,jsonb,text),public.create_estimate(uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function private.create_estimate(uuid,jsonb,text),public.create_estimate(uuid,jsonb,text) to authenticated;

-- Saving without sending keeps the same document so it can be sent later with one tap.
create function private.save_estimate_document(p_org uuid,p_quote uuid,p_version integer,p_document jsonb,p_recipient text) returns void
language plpgsql security definer set search_path='' as $$
declare v public.quote_versions;
begin
 if not private.staff(p_org,array['owner','admin']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into v from public.quote_versions where organization_id=p_org and quote_id=p_quote and version=p_version;
 if v.quote_id is null then raise exception 'NOT_FOUND';end if;
 if length(btrim(coalesce(p_document->>'title',''))) not between 3 and 120 or btrim(p_document->>'title') ~ '[<>[:cntrl:]]'
  or jsonb_typeof(p_document->'services') is distinct from 'array' or jsonb_array_length(p_document->'services') not between 1 and 12
  or length(coalesce(p_document->>'conditions',''))>4000 or length(coalesce(p_document->>'paymentTerms',''))>1000
  or coalesce(p_document->>'conditions','') ~ '[<>]' or coalesce(p_document->>'paymentTerms','') ~ '[<>]'
  or exists(select 1 from jsonb_array_elements(p_document->'lines') l where length(btrim(coalesce(l->>'description',''))) not between 2 and 200 or l->>'description' ~ '[<>[:cntrl:]]')
  or (select coalesce(sum((l->>'cents')::numeric),0) from jsonb_array_elements(p_document->'lines') l)<>v.labor_cents then raise exception 'VALIDATION';end if;
 insert into public.estimate_documents(organization_id,quote_id,version,title,services,lines,total_cents,conditions,payment_terms,valid_days,recipient,sent_by,sent_at)
  values(p_org,p_quote,p_version,btrim(p_document->>'title'),p_document->'services',p_document->'lines',v.labor_cents,coalesce(p_document->>'conditions',''),coalesce(p_document->>'paymentTerms',''),
   least(greatest(coalesce((p_document->>'validDays')::numeric::integer,30),1),180),p_recipient,auth.uid(),now())
  on conflict(organization_id,quote_id,version) do nothing;
end$$;
revoke all on function private.save_estimate_document(uuid,uuid,integer,jsonb,text) from public,anon,authenticated,service_role;

-- Estimates may carry the email typed on the estimate screen; it becomes the customer's contact if new.
do $$declare d text;
 old_keys text:=$k$k not in('title','services','lines','conditions','paymentTerms','validDays')$k$;
 new_keys text:=$k$k not in('title','services','lines','conditions','paymentTerms','validDays','recipient')$k$;
 old_recipient text:=$k$ recipient:=private.estimate_recipient(p_org,p_quote);$k$;
 new_recipient text:=$k$ recipient:=nullif(lower(btrim(coalesce(p_document->>'recipient',''))),'');
 if recipient is not null then
  if length(recipient)>254 or recipient!~'^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$' then raise exception 'VALIDATION';end if;
  if not exists(select 1 from public.contacts where organization_id=p_org and customer_id=q.customer_id and lower(email)=recipient) then
   insert into public.contacts(organization_id,customer_id,name,email,relationship) select p_org,q.customer_id,c.display_name,recipient,'owner-entered contact' from public.customers c where c.organization_id=p_org and c.id=q.customer_id;
  end if;
 else recipient:=private.estimate_recipient(p_org,p_quote);end if;
 p_document:=p_document-'recipient';$k$;
begin
 d:=pg_get_functiondef('private.send_estimate(uuid,uuid,integer,jsonb,text)'::regprocedure);
 if strpos(d,old_keys)=0 or strpos(d,old_recipient)=0 then raise exception 'send_estimate baseline changed';end if;
 execute replace(replace(d,old_keys,new_keys),old_recipient,new_recipient);
end$$;
