-- Permanent delete of an unbilled request failed once it had an estimate document: tables added after the
-- delete was written (estimate documents and links, owner pricing) still pointed at the rows being removed.
-- They are now removed inside the same action. A job with a cleared snow visit is refused, because that is
-- work to be paid for, not a mistake to erase.
do $migration$ declare d text;old text;begin
 d:=pg_get_functiondef('private.erase_service_request(uuid,uuid,integer,text)'::regprocedure);
 if strpos(d,'public.estimate_documents')>0 then raise exception 'erase request already updated';end if;
 old:=E' if exists(select 1 from private.mileage_trips where organization_id=p_org';
 if strpos(d,old)=0 then raise exception 'erase request baseline changed';end if;
 d:=replace(d,old,E' if exists(select 1 from public.snow_visits where organization_id=p_org and job_id=any(j_ids)) then raise exception ''ERASE_HAS_BILLING'';end if;\n'||old);
 old:=E' delete from public.jobs where organization_id=p_org';
 if strpos(d,old)=0 then raise exception 'erase request baseline changed';end if;
 d:=replace(d,old,E' delete from private.job_working_price where organization_id=p_org and job_id=any(j_ids);\n delete from private.invoice_owner_pricing where organization_id=p_org and job_id=any(j_ids);\n delete from private.invoice_owner_pricing_history where organization_id=p_org and job_id=any(j_ids);\n'||old);
 old:=E' delete from public.quote_versions where organization_id=p_org';
 if strpos(d,old)=0 then raise exception 'erase request baseline changed';end if;
 d:=replace(d,old,E' delete from private.estimate_link_receipts where organization_id=p_org and link_id in (select id from private.estimate_links where organization_id=p_org and quote_id=any(q_ids));\n delete from private.estimate_link_throttles where organization_id=p_org and link_id in (select id from private.estimate_links where organization_id=p_org and quote_id=any(q_ids));\n delete from private.estimate_links where organization_id=p_org and quote_id=any(q_ids);\n delete from public.estimate_documents where organization_id=p_org and quote_id=any(q_ids);\n'||old);
 execute d;
end $migration$;
