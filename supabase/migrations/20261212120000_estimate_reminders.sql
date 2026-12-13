-- Estimate reminders. When an estimate goes out, three follow-up emails are queued with it:
--   1. 48 hours later: "In case you didn't see your earlier estimate", with the full estimate again.
--   2. 24 hours after that: the same estimate once more.
--   3. 24 hours after that: a short final note (questions welcome, and how long the estimate is good).
-- Nothing after that. Every reminder reuses the private link from the original estimate email (no new
-- link, no extended expiry). Sends land between 8am and 7pm Central, Monday to Saturday.
--
-- The moment the customer accepts or declines (or the owner resends, changes or closes the estimate),
-- every reminder still waiting is suppressed, and the customer is handed to the marketing list so they
-- receive future marketing campaigns. Marketing email holds off while someone has an open estimate,
-- and the older single "estimate follow-up" marketing email is retired in favor of this sequence.

-- 1. Send window: keep the time if it falls 8am-7pm Central Monday-Saturday, otherwise move it to the next 8am.
create function private.estimate_reminder_slot(p_at timestamptz) returns timestamptz
language plpgsql immutable set search_path='' as $$
declare v_local timestamp:=p_at at time zone 'America/Chicago';
begin
 if extract(hour from v_local)<8 then v_local:=date_trunc('day',v_local)+interval '8 hours';
 elsif extract(hour from v_local)>=19 then v_local:=date_trunc('day',v_local)+interval '1 day 8 hours';end if;
 if extract(dow from v_local)=0 then v_local:=date_trunc('day',v_local)+interval '1 day 8 hours';end if;
 return v_local at time zone 'America/Chicago';
end$$;
revoke all on function private.estimate_reminder_slot(timestamptz) from public,anon,authenticated,service_role;

-- 2. Queue the three reminders for one sent estimate. p_source is the original estimate email (its link
--    is the one the reminders carry); p_first is the earliest moment the first reminder may go out.
create function private.queue_estimate_reminders(p_org uuid,p_quote uuid,p_version integer,p_source uuid,p_recipient text,p_first timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare first_at timestamptz:=private.estimate_reminder_slot(p_first);second_at timestamptz;final_at timestamptz;base jsonb;
begin
 second_at:=private.estimate_reminder_slot(first_at+interval '24 hours');
 final_at:=private.estimate_reminder_slot(second_at+interval '24 hours');
 update public.outbox set status='suppressed',lease_token=null,lease_until=null
  where organization_id=p_org and object_id=p_quote and kind in('quote.reminder','quote.final_note') and status in('pending','failed');
 base:=jsonb_build_object('schemaVersion',1,'version',p_version,'recipient',p_recipient,'source',p_source);
 insert into public.outbox(organization_id,event_key,kind,object_id,payload,next_attempt_at) values
  (p_org,'quote:'||p_quote||':v'||p_version||':reminder:1:'||p_source,'quote.reminder',p_quote,base||'{"step":1}',first_at),
  (p_org,'quote:'||p_quote||':v'||p_version||':reminder:2:'||p_source,'quote.reminder',p_quote,base||'{"step":2}',second_at),
  (p_org,'quote:'||p_quote||':v'||p_version||':reminder:3:'||p_source,'quote.final_note',p_quote,base||'{"step":3}',final_at)
 on conflict(organization_id,event_key) do nothing;
end$$;
revoke all on function private.queue_estimate_reminders(uuid,uuid,integer,uuid,text,timestamptz) from public,anon,authenticated,service_role;

-- 3. Every estimate send queues its reminders, and a newer send retires the older reminders.
do $migration$
declare d text;
begin
 d:=pg_get_functiondef('private.send_estimate(uuid,uuid,integer,jsonb,text)'::regprocedure);
 if strpos(d,$k$kind='quote.published' and status in('pending','failed');$k$)=0
  or strpos(d,$k$jsonb_build_object('schemaVersion',1,'version',p_version,'recipient',recipient)) returning * into notice;$k$)=0 then raise exception 'send_estimate baseline changed';end if;
 d:=replace(d,$k$kind='quote.published' and status in('pending','failed');$k$,$k$kind in('quote.published','quote.reminder','quote.final_note') and status in('pending','failed');$k$);
 d:=replace(d,$k$jsonb_build_object('schemaVersion',1,'version',p_version,'recipient',recipient)) returning * into notice;$k$,
  $k$jsonb_build_object('schemaVersion',1,'version',p_version,'recipient',recipient)) returning * into notice;
 perform private.queue_estimate_reminders(p_org,p_quote,p_version,notice.id,recipient,clock_timestamp()+interval '48 hours');$k$);
 execute d;
end $migration$;

-- 4. A reminder is only current while the estimate is still open at the same version and recipient, and
--    the original email's link is still good (or that email simply hasn't gone out yet).
create or replace function private.estimate_notice_current(p_org uuid,p_outbox uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case
  when o.kind='quote.published' then exists(select 1 from public.quotes q join public.estimate_documents d on d.organization_id=q.organization_id and d.quote_id=q.id and d.version=q.current_version
   where q.organization_id=o.organization_id and q.id=o.object_id and q.status='sent' and q.current_version=(o.payload->>'version')::integer)
  when o.kind in('quote.reminder','quote.final_note') then exists(select 1 from public.quotes q join public.estimate_documents d on d.organization_id=q.organization_id and d.quote_id=q.id and d.version=q.current_version
   where q.organization_id=o.organization_id and q.id=o.object_id and q.status='sent' and q.current_version=(o.payload->>'version')::integer and d.recipient=o.payload->>'recipient')
   and (exists(select 1 from private.estimate_links l where l.organization_id=o.organization_id and l.source_outbox_id=(o.payload->>'source')::uuid and l.revoked_at is null and l.expires_at>clock_timestamp())
    or (not exists(select 1 from private.estimate_links l where l.organization_id=o.organization_id and l.source_outbox_id=(o.payload->>'source')::uuid)
     and exists(select 1 from public.outbox s where s.organization_id=o.organization_id and s.id=(o.payload->>'source')::uuid and s.status in('pending','leased','sending','failed'))))
  else true end
 from public.outbox o where o.organization_id=p_org and o.id=p_outbox
$$;
revoke all on function private.estimate_notice_current(uuid,uuid) from public,anon,authenticated,service_role;

-- 5. The mail worker picks up the reminder kinds (only once they are due) and suppresses stale ones.
do $migration$
declare d text;name text;
 old_kinds text:=$k$'quote.published','quote.owner_approved','quote.owner_declined'$k$;
 new_kinds text:=$k$'quote.published','quote.owner_approved','quote.owner_declined','quote.reminder','quote.final_note'$k$;
 old_check text:=$k$(o.kind='quote.published' and not private.estimate_notice_current(p_org,o.id))$k$;
 new_check text:=$k$(o.kind in('quote.published','quote.reminder','quote.final_note') and not private.estimate_notice_current(p_org,o.id))$k$;
begin
 foreach name in array array['private.claim_mail_company()','private.claim_outbox(uuid,integer)'] loop
  d:=pg_get_functiondef(name::regprocedure);
  if strpos(d,old_kinds)=0 then raise exception 'mail selector baseline changed: %',name;end if;
  execute replace(d,old_kinds,new_kinds);
 end loop;
 -- A company is only woken for a reminder once it is due, not every minute for two days.
 d:=pg_get_functiondef('private.claim_mail_company()'::regprocedure);
 if strpos(d,$k$o.status in('pending','failed','leased','sending') and o.kind in($k$)=0 then raise exception 'mail company baseline changed';end if;
 execute replace(d,$k$o.status in('pending','failed','leased','sending') and o.kind in($k$,
  $k$o.status in('pending','failed','leased','sending') and (o.kind not in('quote.reminder','quote.final_note') or o.status in('leased','sending') or o.next_attempt_at<=moment) and o.kind in($k$);
 d:=pg_get_functiondef('private.claim_outbox(uuid,integer)'::regprocedure);
 if strpos(d,old_check)=0 then raise exception 'claim suppression baseline changed';end if;
 execute replace(d,old_check,new_check);
 d:=pg_get_functiondef('private.begin_delivery(uuid,uuid,uuid)'::regprocedure);
 if strpos(d,replace(old_check,'o.id','p_id'))=0 then raise exception 'begin suppression baseline changed';end if;
 execute replace(d,replace(old_check,'o.id','p_id'),replace(new_check,'o.id','p_id'));
end $migration$;

-- 6. Worker check under its lease: the reminder carries the original email's link. The worker derives
--    that link's token from the original email and this confirms it is the live link for this estimate.
create function private.estimate_reminder_link(p_org uuid,p_outbox uuid,p_lease uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.outbox;q public.quotes;doc public.estimate_documents;link private.estimate_links;moment timestamptz:=clock_timestamp();
begin
 if not private.mail_dispatch_actor(p_org) then raise exception 'FORBIDDEN' using errcode='42501';end if;
 if not private.gmail_delivery_enabled(p_org) then raise exception 'PROVIDER_DISABLED';end if;
 if coalesce(p_hash,'')!~'^[a-f0-9]{64}$' then raise exception 'VALIDATION';end if;
 select * into o from public.outbox where organization_id=p_org and id=p_outbox and status='leased' and lease_token=p_lease and lease_until>moment;
 if not found or o.kind not in('quote.reminder','quote.final_note') then raise exception 'STALE_LEASE';end if;
 select * into q from public.quotes where organization_id=p_org and id=o.object_id;
 if q.id is null or q.status<>'sent' or q.current_version is distinct from (o.payload->>'version')::integer then raise exception 'STALE_REVISION';end if;
 select * into doc from public.estimate_documents where organization_id=p_org and quote_id=q.id and version=q.current_version;
 if doc.quote_id is null or doc.recipient is distinct from o.payload->>'recipient' then raise exception 'STALE_REVISION';end if;
 select * into link from private.estimate_links where organization_id=p_org and source_outbox_id=(o.payload->>'source')::uuid;
 if link.id is null or link.quote_id<>q.id or link.version<>q.current_version or link.token_hash<>p_hash or link.revoked_at is not null or link.expires_at<=moment then raise exception 'LINK_UNAVAILABLE';end if;
 return jsonb_build_object('expiresAt',link.expires_at,'recipient',doc.recipient,'version',q.current_version,'step',(o.payload->>'step')::integer,'validDays',doc.valid_days);
end$$;
create function public.estimate_reminder_link(p_org uuid,p_outbox uuid,p_lease uuid,p_hash text) returns jsonb language sql security invoker set search_path='' as $$select private.estimate_reminder_link(p_org,p_outbox,p_lease,p_hash)$$;
revoke all on function private.estimate_reminder_link(uuid,uuid,uuid,text),public.estimate_reminder_link(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.estimate_reminder_link(uuid,uuid,uuid,text),public.estimate_reminder_link(uuid,uuid,uuid,text) to service_role;

-- 7. Accept or decline: stop every reminder now and add the customer to the marketing list.
--    (The list keeps its own rules: opt-outs stay opted out, and the CRM feed must be on.)
--    The estimate's email address is kept on the customer's contacts so the list can reach them.
create function private.estimate_answered() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_email text;
begin
 update public.outbox set status='suppressed',lease_token=null,lease_until=null
  where organization_id=new.organization_id and object_id=new.id and kind in('quote.reminder','quote.final_note') and status in('pending','failed','leased');
 begin
  select lower(btrim(d.recipient)) into v_email from public.estimate_documents d where d.organization_id=new.organization_id and d.quote_id=new.id order by d.version desc limit 1;
  if v_email is not null and not exists(select 1 from public.contacts where organization_id=new.organization_id and customer_id=new.customer_id and lower(btrim(email))=v_email) then
   insert into public.contacts(organization_id,customer_id,name,email,relationship)
    select new.organization_id,new.customer_id,c.display_name,v_email,'estimate recipient' from public.customers c where c.organization_id=new.organization_id and c.id=new.customer_id;
  end if;
  perform private.sync_marketing_customer(new.organization_id,new.customer_id);
 exception when others then null; end;
 return null;
end$$;
revoke all on function private.estimate_answered() from public,anon,authenticated,service_role;
create trigger estimate_answered after update of status on public.quotes for each row
 when (old.status='sent' and new.status is distinct from 'sent') execute function private.estimate_answered();

-- 8. Marketing: the reminders replace the single "estimate follow-up" email, and marketing email
--    waits while someone has an open estimate, then picks up once they accept or decline.
do $migration$
declare d text;
begin
 d:=pg_get_functiondef('public.marketing_automation_plan(uuid)'::regprocedure);
 if strpos(d,$k$if not 'quote_followup'=any(s.journeys_off) then$k$)=0 then raise exception 'marketing plan baseline changed';end if;
 execute replace(d,$k$if not 'quote_followup'=any(s.journeys_off) then$k$,$k$if false then -- retired: estimate reminders (20261212120000) cover this$k$);
 d:=pg_get_functiondef('private.marketing_claim_at(uuid,integer,timestamp with time zone)'::regprocedure);
 if strpos(d,$k$and ms.scheduled_for<=p_now and m.subscribed$k$)=0 then raise exception 'marketing claim baseline changed';end if;
 execute replace(d,$k$and ms.scheduled_for<=p_now and m.subscribed$k$,
  $k$and ms.scheduled_for<=p_now and m.subscribed and (m.customer_id is null or private.marketing_stage(p_org,m.customer_id)<>'quoted')$k$);
end $migration$;
update public.marketing_sends set status='skipped',error='no_longer_relevant' where journey='quote_followup' and status='queued';

-- 9. Estimates already out and waiting for an answer get the same sequence, starting no earlier than
--    48 hours after they were sent (or the next send window, if that has passed).
do $migration$
declare e record;
begin
 for e in
  select q.organization_id,q.id quote,q.current_version version,d.recipient,d.sent_at,l.source_outbox_id source
  from public.quotes q
  join public.estimate_documents d on d.organization_id=q.organization_id and d.quote_id=q.id and d.version=q.current_version
  join private.estimate_links l on l.organization_id=q.organization_id and l.quote_id=q.id and l.version=q.current_version and l.revoked_at is null and l.expires_at>now()
  join public.outbox s on s.organization_id=q.organization_id and s.id=l.source_outbox_id and s.status='accepted' and s.payload->>'recipient'=d.recipient
  where q.status='sent'
 loop
  perform private.queue_estimate_reminders(e.organization_id,e.quote,e.version,e.source,e.recipient,greatest(e.sent_at+interval '48 hours',now()));
 end loop;
end $migration$;

-- 10. Customer email history lists the reminders next to the estimate.
do $migration$
declare d text;
begin
 d:=pg_get_functiondef('private.owner_customer_email_history(uuid,uuid)'::regprocedure);
 if strpos(d,$k$'request.declined','quote.published',$k$)=0 then raise exception 'email history baseline changed';end if;
 execute replace(d,$k$'request.declined','quote.published',$k$,$k$'request.declined','quote.published','quote.reminder','quote.final_note',$k$);
end $migration$;
