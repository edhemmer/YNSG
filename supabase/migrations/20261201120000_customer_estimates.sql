-- Branded customer estimates: the owner sends a published quote version as an estimate email, and the
-- customer approves it from a private link. The estimate document (title, services, line items, conditions,
-- payment terms) is retained per quote version as sent evidence. Approval through the link records an
-- 'email_link' approval with the customer's typed name, creates the job exactly like approve_quote, and
-- notifies the owner.

-- 1. Approvals may now come from an emailed link, where there is no signed-in user.
alter table public.approvals alter column actor_id drop not null;
alter table public.approvals drop constraint approvals_method_check;
alter table public.approvals add constraint approvals_method_check check(method in ('portal','recorded_by_staff','email_link'));
alter table public.approvals add constraint approvals_actor_check check(actor_id is not null or method='email_link');

-- 2. The estimate document exactly as sent for one quote version.
create table public.estimate_documents(
 organization_id uuid not null,
 quote_id uuid not null,
 version integer not null,
 title text not null check(length(title) between 3 and 120),
 services jsonb not null check(jsonb_typeof(services)='array' and jsonb_array_length(services) between 1 and 12),
 lines jsonb not null check(jsonb_typeof(lines)='array' and jsonb_array_length(lines) between 1 and 40),
 total_cents integer not null check(total_cents between 0 and 999999999),
 conditions text not null check(length(conditions)<=4000),
 payment_terms text not null check(length(payment_terms)<=1000),
 valid_days integer not null check(valid_days between 1 and 180),
 recipient text not null,
 sent_by uuid not null,
 sent_at timestamptz not null default now(),
 primary key(organization_id,quote_id,version),
 foreign key(organization_id,quote_id,version) references public.quote_versions(organization_id,quote_id,version)
);
alter table public.estimate_documents enable row level security;
revoke all on public.estimate_documents from public,anon,authenticated,service_role;
grant select on public.estimate_documents to authenticated;
-- The mail worker reads the sent document to render the email.
grant select on public.estimate_documents to service_role;
create policy estimate_documents_staff_read on public.estimate_documents for select to authenticated using(private.staff(organization_id,array['owner','admin','dispatcher']));

-- 3. Customer approval links (bearer grant scoped to one quote version and one recipient).
create table private.estimate_links(
 organization_id uuid not null,
 id uuid not null default gen_random_uuid(),
 quote_id uuid not null,
 version integer not null,
 source_outbox_id uuid not null,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 recipient_hash text not null check(recipient_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 primary key(organization_id,id),
 unique(organization_id,source_outbox_id),
 foreign key(organization_id,quote_id,version) references public.quote_versions(organization_id,quote_id,version)
);
create index estimate_links_quote on private.estimate_links(organization_id,quote_id);
create table private.estimate_link_throttles(
 organization_id uuid not null, link_id uuid not null, window_start timestamptz not null, count integer not null,
 primary key(organization_id,link_id,window_start), foreign key(organization_id,link_id) references private.estimate_links(organization_id,id)
);
create table private.estimate_link_receipts(
 organization_id uuid not null, link_id uuid not null, key text not null, fingerprint text not null, result jsonb not null, created_at timestamptz not null default now(),
 primary key(organization_id,link_id,key), foreign key(organization_id,link_id) references private.estimate_links(organization_id,id)
);
alter table private.estimate_links enable row level security;
alter table private.estimate_link_throttles enable row level security;
alter table private.estimate_link_receipts enable row level security;
revoke all on private.estimate_links,private.estimate_link_throttles,private.estimate_link_receipts from public,anon,authenticated,service_role;
create policy estimate_links_deny on private.estimate_links to anon,authenticated using(false) with check(false);
create policy estimate_link_throttles_deny on private.estimate_link_throttles to anon,authenticated using(false) with check(false);
create policy estimate_link_receipts_deny on private.estimate_link_receipts to anon,authenticated using(false) with check(false);

-- Customer email for a quote: the customer's current contact, else the original request.
create function private.estimate_recipient(p_org uuid,p_quote uuid) returns text
language sql stable security definer set search_path='' as $$
 select lower(trim(e)) from (
  select c.email e,0 o,case c.relationship when 'requester' then 0 else 1 end p from public.contacts c join public.quotes q on q.organization_id=c.organization_id and q.customer_id=c.customer_id
   where q.organization_id=p_org and q.id=p_quote and c.email ~ '^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$'
  union all
  select r.original_submission->>'email',1,0 from public.service_requests r join public.quotes q on q.organization_id=r.organization_id and q.request_id=r.id
   where q.organization_id=p_org and q.id=p_quote and coalesce(r.original_submission->>'email','') ~ '^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$'
 ) x order by o,p limit 1
$$;
revoke all on function private.estimate_recipient(uuid,uuid) from public,anon,authenticated,service_role;

-- 4. Owner sends an estimate for the current published quote version.
create function private.send_estimate(p_org uuid,p_quote uuid,p_version integer,p_document jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare q public.quotes; v public.quote_versions; prior private.command_receipts; fingerprint text; result jsonb; notice public.outbox;
 recipient text; title text; services jsonb; lines jsonb; conditions text; terms text; days integer; line jsonb; item jsonb; priced integer:=0; sum bigint:=0;
begin
 if not private.staff(p_org,array['owner','admin']) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if not exists(select 1 from public.entitlements where organization_id=p_org and module='crm' and enabled) then raise exception 'SETUP_REQUIRED';end if;
 if p_key is null or length(p_key) not between 16 and 128 or jsonb_typeof(p_document) is distinct from 'object'
  or exists(select 1 from jsonb_object_keys(p_document) k where k not in('title','services','lines','conditions','paymentTerms','validDays')) then raise exception 'VALIDATION';end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(auth.uid(),p_quote,p_version,p_document)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':estimate:'||p_quote::text,0));
 select * into prior from private.command_receipts where organization_id=p_org and command='SendEstimate' and key=p_key;
 if found then if prior.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;return prior.result;end if;
 select * into q from public.quotes where organization_id=p_org and id=p_quote for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if q.current_version is distinct from p_version then raise exception 'STALE_REVISION';end if;
 if q.status<>'sent' then raise exception 'TRANSITION';end if;
 select * into v from public.quote_versions where organization_id=p_org and quote_id=p_quote and version=p_version;
 title:=trim(coalesce(p_document->>'title',''));services:=p_document->'services';lines:=p_document->'lines';
 conditions:=trim(coalesce(p_document->>'conditions',''));terms:=trim(coalesce(p_document->>'paymentTerms',''));
 days:=case when jsonb_typeof(p_document->'validDays')='number' then (p_document->>'validDays')::numeric::integer end;
 if length(title) not between 3 and 120 or title ~ '[<>[:cntrl:]]' or days is null or days not between 1 and 180
  or length(conditions)>4000 or length(terms)>1000 or conditions ~ '[<>]' or terms ~ '[<>]'
  or jsonb_typeof(services) is distinct from 'array' or jsonb_array_length(services) not between 1 and 12
  or jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 40 then raise exception 'VALIDATION';end if;
 for item in select * from jsonb_array_elements(services) loop
  if jsonb_typeof(item)<>'string' or length(trim(item#>>'{}')) not between 2 and 80 or item#>>'{}' ~ '[<>[:cntrl:]]' then raise exception 'VALIDATION';end if;
 end loop;
 for line in select * from jsonb_array_elements(lines) loop
  if jsonb_typeof(line)<>'object' or exists(select 1 from jsonb_object_keys(line) k where k not in('description','cents'))
   or length(trim(coalesce(line->>'description',''))) not between 2 and 200 or line->>'description' ~ '[<>[:cntrl:]]' then raise exception 'VALIDATION';end if;
  if jsonb_typeof(line->'cents')='number' then
   if (line->>'cents')::numeric<>trunc((line->>'cents')::numeric) or (line->>'cents')::numeric not between 0 and 999999999 then raise exception 'VALIDATION';end if;
   priced:=priced+1;sum:=sum+(line->>'cents')::bigint;
  elsif coalesce(jsonb_typeof(line->'cents'),'null')<>'null' then raise exception 'VALIDATION';end if;
 end loop;
 -- Line prices are all shown or all hidden, and shown prices must add up to the quoted total.
 if priced not in(0,jsonb_array_length(lines)) or (priced>0 and sum<>v.labor_cents) then raise exception 'ESTIMATE_TOTAL_MISMATCH';end if;
 recipient:=private.estimate_recipient(p_org,p_quote);
 if recipient is null then raise exception 'CUSTOMER_EMAIL_REQUIRED';end if;
 if not private.gmail_delivery_enabled(p_org) then raise exception 'GMAIL_RECEIPT_REQUIRED';end if;
 insert into public.estimate_documents(organization_id,quote_id,version,title,services,lines,total_cents,conditions,payment_terms,valid_days,recipient,sent_by)
  values(p_org,p_quote,p_version,title,(select jsonb_agg(trim(x#>>'{}')) from jsonb_array_elements(services) x),
   (select jsonb_agg(jsonb_build_object('description',trim(l->>'description'),'cents',l->'cents')) from jsonb_array_elements(lines) l),v.labor_cents,conditions,terms,days,recipient,auth.uid())
  on conflict(organization_id,quote_id,version) do update set title=excluded.title,services=excluded.services,lines=excluded.lines,conditions=excluded.conditions,
   payment_terms=excluded.payment_terms,valid_days=excluded.valid_days,recipient=excluded.recipient,sent_by=excluded.sent_by,sent_at=now();
 -- A new send replaces earlier links for this quote; only the newest email can approve.
 update private.estimate_links set revoked_at=clock_timestamp() where organization_id=p_org and quote_id=p_quote and revoked_at is null;
 update public.outbox set status='suppressed',lease_token=null,lease_until=null where organization_id=p_org and object_id=p_quote and kind='quote.published' and status in('pending','failed');
 insert into public.outbox(organization_id,event_key,kind,object_id,payload)
  values(p_org,'quote:'||p_quote||':v'||p_version||':estimate:'||p_key,'quote.published',p_quote,jsonb_build_object('schemaVersion',1,'version',p_version,'recipient',recipient)) returning * into notice;
 insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(p_org,auth.uid(),'quote.estimate_sent',p_quote,p_version,gen_random_uuid());
 result:=jsonb_build_object('id',notice.id,'status',notice.status,'recipient',recipient);
 insert into private.command_receipts values(p_org,'SendEstimate',p_key,fingerprint,result,now());return result;
end$$;
create function public.send_estimate(p_org uuid,p_quote uuid,p_version integer,p_document jsonb,p_key text) returns jsonb
language sql security invoker set search_path='' as $$select private.send_estimate(p_org,p_quote,p_version,p_document,p_key)$$;
revoke all on function private.send_estimate(uuid,uuid,integer,jsonb,text),public.send_estimate(uuid,uuid,integer,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function private.send_estimate(uuid,uuid,integer,jsonb,text),public.send_estimate(uuid,uuid,integer,jsonb,text) to authenticated;

-- 5. Outbox currency: an estimate email is only sent while that version is still the open quote.
create function private.estimate_notice_current(p_org uuid,p_outbox uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case o.kind
  when 'quote.published' then exists(select 1 from public.quotes q join public.estimate_documents d on d.organization_id=q.organization_id and d.quote_id=q.id and d.version=q.current_version
   where q.organization_id=o.organization_id and q.id=o.object_id and q.status='sent' and q.current_version=(o.payload->>'version')::integer)
  when 'quote.owner_approved' then true
  else true end
 from public.outbox o where o.organization_id=p_org and o.id=p_outbox
$$;
revoke all on function private.estimate_notice_current(uuid,uuid) from public,anon,authenticated,service_role;

do $$declare d text;name text;
 old_kinds text:=$k$'invoice.delivery','invoice.paid'$k$;
 new_kinds text:=$k$'invoice.delivery','invoice.paid','quote.published','quote.owner_approved'$k$;
begin
 foreach name in array array['private.claim_mail_company()','private.claim_outbox(uuid,integer)'] loop
  d:=pg_get_functiondef(name::regprocedure);
  if strpos(d,old_kinds)=0 then raise exception 'mail selector baseline changed: %',name;end if;
  execute replace(d,old_kinds,new_kinds);
 end loop;
 d:=pg_get_functiondef('private.claim_outbox(uuid,integer)'::regprocedure);
 if strpos(d,$k$(o.kind='request.declined' and not private.request_notice_current(p_org,o.id))$k$)=0 then raise exception 'claim suppression baseline changed';end if;
 execute replace(d,$k$(o.kind='request.declined' and not private.request_notice_current(p_org,o.id))$k$,
  $k$(o.kind='request.declined' and not private.request_notice_current(p_org,o.id)) or (o.kind='quote.published' and not private.estimate_notice_current(p_org,o.id))$k$);
 d:=pg_get_functiondef('private.begin_delivery(uuid,uuid,uuid)'::regprocedure);
 if strpos(d,$k$(o.kind='request.declined' and not private.request_notice_current(p_org,p_id))$k$)=0 then raise exception 'begin suppression baseline changed';end if;
 execute replace(d,$k$(o.kind='request.declined' and not private.request_notice_current(p_org,p_id))$k$,
  $k$(o.kind='request.declined' and not private.request_notice_current(p_org,p_id)) or (o.kind='quote.published' and not private.estimate_notice_current(p_org,p_id))$k$);
end$$;

-- 6. Mail worker issues the customer's approval link while it holds the outbox lease.
create function private.issue_estimate_link(p_org uuid,p_outbox uuid,p_lease uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.outbox;q public.quotes;doc public.estimate_documents;link private.estimate_links;moment timestamptz:=clock_timestamp();
begin
 if not private.mail_dispatch_actor(p_org) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if not private.gmail_delivery_enabled(p_org) then raise exception 'PROVIDER_DISABLED';end if;
 if coalesce(p_hash,'')!~'^[a-f0-9]{64}$' then raise exception 'VALIDATION';end if;
 select * into o from public.outbox where organization_id=p_org and id=p_outbox and status='leased' and lease_token=p_lease and lease_until>moment for update;
 if not found or o.kind<>'quote.published' then raise exception 'STALE_LEASE';end if;
 select * into q from public.quotes where organization_id=p_org and id=o.object_id for share;
 if q.id is null or q.status<>'sent' or q.current_version is distinct from (o.payload->>'version')::integer then raise exception 'STALE_REVISION';end if;
 select * into doc from public.estimate_documents where organization_id=p_org and quote_id=q.id and version=q.current_version;
 if doc.quote_id is null or doc.recipient is distinct from o.payload->>'recipient' then raise exception 'STALE_REVISION';end if;
 select * into link from private.estimate_links where organization_id=p_org and source_outbox_id=p_outbox;
 if found then
  if link.token_hash<>p_hash or link.revoked_at is not null or link.expires_at<=moment then raise exception 'LINK_REVIEW_REQUIRED';end if;
 else
  insert into private.estimate_links(organization_id,quote_id,version,source_outbox_id,token_hash,recipient_hash,expires_at)
   values(p_org,q.id,q.current_version,p_outbox,p_hash,encode(sha256(convert_to(doc.recipient,'UTF8')),'hex'),moment+make_interval(days=>doc.valid_days)) returning * into link;
 end if;
 return jsonb_build_object('expiresAt',link.expires_at,'recipient',doc.recipient,'version',q.current_version);
end$$;
create function public.issue_estimate_link(p_org uuid,p_outbox uuid,p_lease uuid,p_hash text) returns jsonb language sql security invoker set search_path='' as $$select private.issue_estimate_link(p_org,p_outbox,p_lease,p_hash)$$;
revoke all on function private.issue_estimate_link(uuid,uuid,uuid,text),public.issue_estimate_link(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.issue_estimate_link(uuid,uuid,uuid,text),public.issue_estimate_link(uuid,uuid,uuid,text) to service_role;

-- 7. Customer link: validate, read and approve. Server role only; clients have no grants.
create function private.validate_estimate_link(p_hash text,p_throttle boolean default true) returns private.estimate_links
language plpgsql security definer set search_path='' as $$
declare link private.estimate_links;attempts integer;moment timestamptz:=clock_timestamp();
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if coalesce(p_hash,'')!~'^[a-f0-9]{64}$' then raise exception 'LINK_UNAVAILABLE';end if;
 select * into link from private.estimate_links where token_hash=p_hash;
 if link.id is null or link.revoked_at is not null or link.expires_at<=moment then raise exception 'LINK_UNAVAILABLE';end if;
 if not exists(select 1 from public.organizations where id=link.organization_id and status='active') or not exists(select 1 from public.entitlements where organization_id=link.organization_id and module='crm' and enabled) then raise exception 'LINK_UNAVAILABLE';end if;
 if p_throttle then
  insert into private.estimate_link_throttles values(link.organization_id,link.id,date_trunc('minute',moment),1)
  on conflict(organization_id,link_id,window_start) do update set count=private.estimate_link_throttles.count+1 returning count into attempts;
  if attempts>30 then raise exception 'TRY_LATER';end if;
 end if;
 return link;
end$$;
revoke all on function private.validate_estimate_link(text,boolean) from public,anon,authenticated,service_role;

create function private.estimate_link_context(p_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link private.estimate_links;q public.quotes;doc public.estimate_documents;r public.service_requests;cfg public.configuration_versions;state text;approved timestamptz;
begin
 link:=private.validate_estimate_link(p_hash);
 select * into q from public.quotes where organization_id=link.organization_id and id=link.quote_id;
 select * into doc from public.estimate_documents where organization_id=link.organization_id and quote_id=link.quote_id and version=link.version;
 select * into r from public.service_requests where organization_id=link.organization_id and id=q.request_id;
 select * into cfg from public.configuration_versions where organization_id=link.organization_id order by version desc limit 1;
 select a.created_at into approved from public.approvals a where a.organization_id=link.organization_id and a.quote_id=link.quote_id and a.version=link.version;
 state:=case when approved is not null then 'approved' when q.current_version<>link.version then 'replaced' when q.status='sent' then 'open' else 'closed' end;
 return jsonb_build_object('company',cfg.settings->>'displayName','phone',coalesce(cfg.settings->'brand'->>'phone','815-680-1775'),'website',coalesce(cfg.settings->'brand'->>'website','yourneighborhoodserviceguy.com'),'logoUrl',cfg.settings->'brand'->>'logoUrl',
  'name',r.original_submission->>'name','address',concat_ws(', ',nullif(r.original_submission->>'street',''),nullif(r.original_submission->>'city',''),nullif(r.original_submission->>'state','')),
  'title',doc.title,'services',doc.services,'lines',doc.lines,'totalCents',doc.total_cents,'conditions',doc.conditions,'paymentTerms',doc.payment_terms,
  'sentAt',doc.sent_at,'validUntil',link.expires_at,'number',upper(substr(replace(q.id::text,'-',''),1,6))||'-'||link.version,
  'status',state,'approvedAt',approved);
end$$;
create function public.estimate_link_context(p_hash text) returns jsonb language sql security invoker set search_path='' as $$select private.estimate_link_context(p_hash)$$;
revoke all on function private.estimate_link_context(text),public.estimate_link_context(text) from public,anon,authenticated,service_role;
grant execute on function private.estimate_link_context(text),public.estimate_link_context(text) to service_role;

create function private.approve_estimate_link(p_hash text,p_name text,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link private.estimate_links;q public.quotes;prior private.estimate_link_receipts;fingerprint text;result jsonb;j uuid;signer text:=trim(coalesce(p_name,''));moment timestamptz;
begin
 link:=private.validate_estimate_link(p_hash);
 if p_key is null or length(p_key) not between 16 and 128 or length(signer) not between 2 and 120 or signer ~ '[<>[:cntrl:]]' then raise exception 'VALIDATION';end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(link.id,signer)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(link.organization_id::text||':estimate:'||link.quote_id::text,0));
 select * into prior from private.estimate_link_receipts where organization_id=link.organization_id and link_id=link.id and key=p_key;
 if found then if prior.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;return prior.result;end if;
 -- Revalidate under the lock: a newer estimate may have replaced this link.
 link:=private.validate_estimate_link(p_hash,false);moment:=clock_timestamp();
 select * into q from public.quotes where organization_id=link.organization_id and id=link.quote_id for update;
 if q.status='accepted' and exists(select 1 from public.approvals where organization_id=q.organization_id and quote_id=q.id and version=link.version) then
  select id into j from public.jobs where organization_id=q.organization_id and quote_id=q.id;
  return jsonb_build_object('status','approved','job',j);
 end if;
 if q.current_version<>link.version or q.status<>'sent' then raise exception 'LINK_UNAVAILABLE';end if;
 insert into public.approvals(organization_id,quote_id,version,actor_id,evidence,method)
  values(q.organization_id,q.id,link.version,null,'Customer approved the emailed estimate online, typing the name "'||signer||'", at '||to_char(moment at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC.','email_link');
 update public.quotes set status='accepted',revision=revision+1 where organization_id=q.organization_id and id=q.id;
 insert into public.jobs(organization_id,quote_id,approved_version,customer_id) values(q.organization_id,q.id,link.version,q.customer_id) returning id into j;
 insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(q.organization_id,null,'quote.accepted',q.id,link.version,gen_random_uuid());
 insert into public.outbox(organization_id,event_key,kind,object_id,payload)
  values(q.organization_id,'quote:'||q.id||':v'||link.version||':approved','quote.owner_approved',q.id,jsonb_build_object('schemaVersion',1,'version',link.version,'signer',signer,'job',j))
  on conflict(organization_id,event_key) do nothing;
 update private.estimate_links set revoked_at=moment where organization_id=link.organization_id and quote_id=link.quote_id and id<>link.id and revoked_at is null;
 result:=jsonb_build_object('status','approved','job',j);
 insert into private.estimate_link_receipts(organization_id,link_id,key,fingerprint,result) values(link.organization_id,link.id,p_key,fingerprint,result);
 return result;
end$$;
create function public.approve_estimate_link(p_hash text,p_name text,p_key text) returns jsonb language sql security invoker set search_path='' as $$select private.approve_estimate_link(p_hash,p_name,p_key)$$;
revoke all on function private.approve_estimate_link(text,text,text),public.approve_estimate_link(text,text,text) from public,anon,authenticated,service_role;
grant execute on function private.approve_estimate_link(text,text,text),public.approve_estimate_link(text,text,text) to service_role;

-- 8. Owner email after a customer approves (payload is read by the mail worker).
create function private.estimate_approval_notice(p_org uuid,p_outbox uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.outbox;q public.quotes;doc public.estimate_documents;r public.service_requests;
begin
 if not private.mail_dispatch_actor(p_org) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into o from public.outbox where organization_id=p_org and id=p_outbox and kind='quote.owner_approved';
 if not found then raise exception 'NOT_FOUND';end if;
 select * into q from public.quotes where organization_id=p_org and id=o.object_id;
 select * into doc from public.estimate_documents where organization_id=p_org and quote_id=q.id and version=(o.payload->>'version')::integer;
 select * into r from public.service_requests where organization_id=p_org and id=q.request_id;
 return jsonb_build_object('requestId',r.id,'name',r.original_submission->>'name','address',concat_ws(', ',nullif(r.original_submission->>'street',''),nullif(r.original_submission->>'city','')),
  'title',doc.title,'totalCents',doc.total_cents,'signer',o.payload->>'signer');
end$$;
create function public.estimate_approval_notice(p_org uuid,p_outbox uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.estimate_approval_notice(p_org,p_outbox)$$;
revoke all on function private.estimate_approval_notice(uuid,uuid),public.estimate_approval_notice(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.estimate_approval_notice(uuid,uuid),public.estimate_approval_notice(uuid,uuid) to service_role;
