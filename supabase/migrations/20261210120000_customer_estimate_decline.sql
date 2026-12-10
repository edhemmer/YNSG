-- Customers can decline an emailed estimate from the same private link they use to approve it.
-- A decline is a committed answer: the quote becomes 'declined', other links for it are revoked,
-- the event is audited, and the owner gets a notice (with the customer's optional reason).
-- An already-approved estimate can never be declined from the link.

-- 1. The customer link shows 'declined' once the quote was declined.
do $migration$
declare d text;needle text;
begin
 d:=pg_get_functiondef('private.estimate_link_context(text)'::regprocedure);
 needle:=$k$when q.status='sent' then 'open'$k$;
 if strpos(d,needle)=0 then raise exception 'estimate link state baseline changed';end if;
 execute replace(d,needle,$k$when q.status='declined' then 'declined' when q.status='sent' then 'open'$k$);
end $migration$;

-- 2. Customer decline through the link. Server role only; clients have no grants.
create function private.decline_estimate_link(p_hash text,p_reason text,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link private.estimate_links;q public.quotes;prior private.estimate_link_receipts;fingerprint text;result jsonb;reason text:=trim(coalesce(p_reason,''));moment timestamptz;
begin
 link:=private.validate_estimate_link(p_hash);
 if p_key is null or length(p_key) not between 16 and 128 or length(reason)>500 or reason ~ '[<>]' or reason ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then raise exception 'VALIDATION';end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(link.id,'decline',reason)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(link.organization_id::text||':estimate:'||link.quote_id::text,0));
 select * into prior from private.estimate_link_receipts where organization_id=link.organization_id and link_id=link.id and key=p_key;
 if found then if prior.fingerprint<>fingerprint then raise exception 'IDEMPOTENCY_CONFLICT';end if;return prior.result;end if;
 link:=private.validate_estimate_link(p_hash,false);moment:=clock_timestamp();
 select * into q from public.quotes where organization_id=link.organization_id and id=link.quote_id for update;
 -- A second tap after a decline just shows the decline again.
 if q.status='declined' and q.current_version=link.version then return jsonb_build_object('status','declined');end if;
 if q.status='accepted' then raise exception 'ALREADY_APPROVED';end if;
 if q.current_version<>link.version or q.status<>'sent' then raise exception 'LINK_UNAVAILABLE';end if;
 update public.quotes set status='declined',revision=revision+1 where organization_id=q.organization_id and id=q.id;
 insert into public.audit_events(organization_id,actor_id,action,object_id,object_revision,correlation_id) values(q.organization_id,null,'quote.customer_declined',q.id,link.version,gen_random_uuid());
 insert into public.outbox(organization_id,event_key,kind,object_id,payload)
  values(q.organization_id,'quote:'||q.id||':v'||link.version||':declined','quote.owner_declined',q.id,jsonb_build_object('schemaVersion',1,'version',link.version,'reason',reason))
  on conflict(organization_id,event_key) do nothing;
 update private.estimate_links set revoked_at=moment where organization_id=link.organization_id and quote_id=link.quote_id and id<>link.id and revoked_at is null;
 result:=jsonb_build_object('status','declined');
 insert into private.estimate_link_receipts(organization_id,link_id,key,fingerprint,result) values(link.organization_id,link.id,p_key,fingerprint,result);
 return result;
end$$;
create function public.decline_estimate_link(p_hash text,p_reason text,p_key text) returns jsonb language sql security invoker set search_path='' as $$select private.decline_estimate_link(p_hash,p_reason,p_key)$$;
revoke all on function private.decline_estimate_link(text,text,text),public.decline_estimate_link(text,text,text) from public,anon,authenticated,service_role;
grant execute on function private.decline_estimate_link(text,text,text),public.decline_estimate_link(text,text,text) to service_role;

-- 3. Owner notice data for a declined estimate (read by the mail worker).
create function private.estimate_decline_notice(p_org uuid,p_outbox uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.outbox;q public.quotes;doc public.estimate_documents;r public.service_requests;
begin
 if not private.mail_dispatch_actor(p_org) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 select * into o from public.outbox where organization_id=p_org and id=p_outbox and kind='quote.owner_declined';
 if not found then raise exception 'NOT_FOUND';end if;
 select * into q from public.quotes where organization_id=p_org and id=o.object_id;
 select * into doc from public.estimate_documents where organization_id=p_org and quote_id=q.id and version=(o.payload->>'version')::integer;
 select * into r from public.service_requests where organization_id=p_org and id=q.request_id;
 return jsonb_build_object('requestId',r.id,'name',r.original_submission->>'name','address',concat_ws(', ',nullif(r.original_submission->>'street',''),nullif(r.original_submission->>'city','')),
  'title',doc.title,'totalCents',doc.total_cents,'reason',coalesce(o.payload->>'reason',''));
end$$;
create function public.estimate_decline_notice(p_org uuid,p_outbox uuid) returns jsonb language sql stable security invoker set search_path='' as $$select private.estimate_decline_notice(p_org,p_outbox)$$;
revoke all on function private.estimate_decline_notice(uuid,uuid),public.estimate_decline_notice(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.estimate_decline_notice(uuid,uuid),public.estimate_decline_notice(uuid,uuid) to service_role;

-- 4. The mail worker picks up the new owner notice kind.
do $migration$
declare d text;name text;
 old_kinds text:=$k$'quote.published','quote.owner_approved'$k$;
 new_kinds text:=$k$'quote.published','quote.owner_approved','quote.owner_declined'$k$;
begin
 foreach name in array array['private.claim_mail_company()','private.claim_outbox(uuid,integer)'] loop
  d:=pg_get_functiondef(name::regprocedure);
  if strpos(d,old_kinds)=0 then raise exception 'mail selector baseline changed: %',name;end if;
  execute replace(d,old_kinds,new_kinds);
 end loop;
end $migration$;
