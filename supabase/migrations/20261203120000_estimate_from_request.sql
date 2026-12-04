-- Estimate from a request already in the inbox: the request's "Create estimate" opens the same one-screen
-- estimate (client, services, editable prices, send). create_estimate now accepts requestId + revision and
-- keeps that request's client, address and service instead of creating a new request.
create or replace function private.create_estimate(p_org uuid,p_input jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cfg public.configuration_versions;s public.catalog_services;c uuid;prop uuid;r uuid;prior private.command_receipts;fingerprint text;result jsonb;
 cl jsonb:=p_input->'client';doc jsonb:=p_input->'document';minutes integer;total bigint:=0;line jsonb;quote jsonb;sent jsonb;
 nm text;em text;ph text;st text;ci text;rg text;zp text;summary text;req public.service_requests;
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
 if p_input ? 'requestId' then
  -- Estimate for a request already in the inbox (website or phone): keep its client, address and service.
  select * into req from public.service_requests where organization_id=p_org and id=(p_input->>'requestId')::uuid for update;
  if req.id is null then raise exception 'NOT_FOUND';end if;
  if req.revision is distinct from (p_input->>'revision')::integer then raise exception 'STALE_REVISION';end if;
  if req.status not in('submitted','reviewing','quoted') then raise exception 'TRANSITION';end if;
  if exists(select 1 from public.quotes q where q.organization_id=p_org and q.request_id=req.id and q.status='accepted') then raise exception 'CHANGE_ORDER_REQUIRED';end if;
  select * into s from public.catalog_services where organization_id=p_org and id=req.service_id;
 else
  select * into s from public.catalog_services where organization_id=p_org and id=(p_input->>'serviceId')::uuid and compliance in('approved','review');
  if s.id is null then raise exception 'SERVICE_REVIEW_REQUIRED';end if;
 end if;
 if req.id is not null and req.customer_id is not null and p_input ? 'customerId' and (p_input->>'customerId')::uuid<>req.customer_id then raise exception 'CUSTOMER_CONFLICT';end if;
 if req.id is not null and req.customer_id is not null and not p_input ? 'customerId' then p_input:=p_input||jsonb_build_object('customerId',req.customer_id);end if;
 if p_input ? 'customerId' then
  select id into c from public.customers where organization_id=p_org and id=(p_input->>'customerId')::uuid and archived_at is null;
  if c is null then raise exception 'NOT_FOUND';end if;
  select display_name into nm from public.customers where organization_id=p_org and id=c;
  select k.email into em from public.contacts k where k.organization_id=p_org and k.customer_id=c and coalesce(k.email,'')<>'' order by k.id limit 1;
  select k.phone into ph from public.contacts k where k.organization_id=p_org and k.customer_id=c and coalesce(k.phone,'')<>'' order by k.id limit 1;
  select p.id,p.street,p.city,p.region,p.postal_code into prop,st,ci,rg,zp from public.properties p where p.organization_id=p_org and p.customer_id=c order by (p.id=req.property_id) desc nulls last,p.created_at desc limit 1;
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
 if req.id is not null then r:=req.id;
 else
 insert into public.service_requests(organization_id,customer_id,property_id,service_id,original_submission,privacy_version,status)
  values(p_org,c,prop,s.id,jsonb_build_object('name',nm,'email',coalesce(em,''),'phone',coalesce(ph,''),'street',st,'city',ci,'state',rg,'postalCode',coalesce(zp,''),
   'source','owner_estimate','service',s.name,'task',summary,'services',jsonb_build_array(jsonb_build_object('service',s.name,'task',summary))),
   coalesce(cfg.settings->>'privacyVersion',cfg.settings->>'policyVersion'),'reviewing') returning id into r;
 insert into public.service_request_items(organization_id,request_id,position,service_id,task) values(p_org,r,1,s.id,summary);
 insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(p_org,auth.uid(),'request.owner_created',r,1,gen_random_uuid());
 end if;
 quote:=private.publish_flexible_quote(p_org,r,coalesce(req.revision,1),
  left((select string_agg('- '||(l->>'description'),E'\n') from jsonb_array_elements(doc->'lines') l),4000)||E'\n',minutes,false,false,c,p_key||':quote',1,null,total::integer);
 if (p_input->>'send')::boolean then
  sent:=private.send_estimate(p_org,(quote->>'id')::uuid,(quote->>'version')::integer,doc||jsonb_build_object('recipient',coalesce(em,'')),p_key||':send');
 else
  perform private.save_estimate_document(p_org,(quote->>'id')::uuid,(quote->>'version')::integer,doc,coalesce(em,''));
 end if;
 result:=jsonb_build_object('request',r,'quote',quote->>'id','version',(quote->>'version')::integer,'customer',c,'sent',sent is not null,'recipient',sent->>'recipient');
 insert into private.command_receipts values(p_org,'CreateEstimate',p_key,fingerprint,result,now());return result;
end$$;
