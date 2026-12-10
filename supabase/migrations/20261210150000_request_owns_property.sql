-- Public request form: "Do you own the property where the work will be done?" (Yes / No), so the owner
-- knows whether he is talking with the property owner or a tenant before quoting. Optional for pages
-- opened before this change; when present it must be exactly Yes or No. Same guarded-patch pattern as
-- the lead-source and referral answers, so every existing intake check stays intact.
do $migration$
declare d text; old text; sig regprocedure := 'public.submit_service_request(uuid,text,text,jsonb)'::regprocedure;
begin
 d:=pg_get_functiondef(sig);
 old:='''preferredTime'',''website'',''leadSource'',''referredBy''))';
 if strpos(d,old)=0 then raise exception 'INTAKE_OWNS_PROPERTY_KEYS_CHANGED';end if;
 d:=replace(d,old,'''preferredTime'',''website'',''leadSource'',''referredBy'',''ownsProperty''))');
 old:='v_description := coalesce(p_data->>''description'','''');';
 if strpos(d,old)=0 then raise exception 'INTAKE_OWNS_PROPERTY_VALIDATION_CHANGED';end if;
 d:=replace(d,old,$guard$if p_data ? 'ownsProperty' and p_data->>'ownsProperty' not in ('Yes','No') then raise exception 'VALIDATION';end if;
 v_description := coalesce(p_data->>'description','');$guard$);
 execute d;
end $migration$;
