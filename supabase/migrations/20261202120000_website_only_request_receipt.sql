-- "Request received" email is only for requests the customer submitted on the website.
-- Owner-entered requests ('owner', 'owner_estimate') and recurring visits never send it.
create or replace function private.queue_customer_request_receipt() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if coalesce(new.original_submission->>'email','')<>''
  and coalesce(new.original_submission->>'source','website')='website'
  and not coalesce((new.original_submission->>'recurringVisit')::boolean,false) then
  insert into public.outbox(organization_id,event_key,kind,object_id,payload) values(new.organization_id,'request:'||new.id||':customer-receipt','request.customer_receipt',new.id,jsonb_build_object('schemaVersion',1,'recipient',new.original_submission->>'email')) on conflict(organization_id,event_key) do nothing;
 end if;
 return new;
end $$;
revoke all on function private.queue_customer_request_receipt() from public,anon,authenticated;
drop trigger if exists queue_customer_request_receipt on public.service_requests;
create trigger queue_customer_request_receipt after insert on public.service_requests for each row execute function private.queue_customer_request_receipt();
