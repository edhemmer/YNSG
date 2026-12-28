-- Snow jobs get a start and an end date. Without saved dates a job runs through April 30 of its season.
-- The on-call list uses today's date; storm emails use the days the snow is due; a visit is checked against its own date.
create table private.snow_windows(
 organization_id uuid not null,
 job_id uuid not null,
 starts_on date not null,
 ends_on date not null check(ends_on>=starts_on),
 primary key(organization_id,job_id),
 foreign key(organization_id,job_id) references public.jobs(organization_id,id) on delete cascade
);
alter table private.snow_windows enable row level security;
revoke all on private.snow_windows from public,anon,authenticated,service_role;
create policy snow_windows_deny on private.snow_windows to anon,authenticated using(false) with check(false);

do $migration$ declare d text;old text;begin
 d:=pg_get_functiondef('private.snow_on_call(uuid)'::regprocedure);
 d:=replace(d,'private.snow_on_call(p_org uuid)','private.snow_on_call_between(p_org uuid, p_from date, p_to date)');
 old:=E'  left join public.estimate_documents d on';
 if strpos(d,old)=0 then raise exception 'snow list baseline changed';end if;
 d:=replace(d,old,E'  left join private.snow_windows w on w.organization_id=j.organization_id and w.job_id=j.id\n'||old);
 old:=E'  where j.organization_id=p_org and j.status<>''canceled''';
 if strpos(d,old)=0 then raise exception 'snow list baseline changed';end if;
 d:=replace(d,old,old||E'\n   and coalesce(w.starts_on,p_from)<=p_to\n   and coalesce(w.ends_on,make_date(extract(year from j.created_at)::int+case when extract(month from j.created_at)>=7 then 1 else 0 end,4,30))>=p_from');
 execute d;
 d:=pg_get_functiondef('private.set_snow_cleared(uuid,uuid,date,boolean)'::regprocedure);
 old:='jsonb_array_elements(private.snow_on_call(p_org)) x';
 if strpos(d,old)=0 then raise exception 'snow visit baseline changed';end if;
 execute replace(d,old,'jsonb_array_elements(private.snow_on_call_between(p_org,p_on,p_on)) x');
 d:=pg_get_functiondef('private.record_snow_forecast(uuid,jsonb)'::regprocedure);
 if strpos(d,'cfg public.configuration_versions;')=0 or strpos(d,' select * into cfg')=0 then raise exception 'snow forecast baseline changed';end if;
 d:=replace(d,'cfg public.configuration_versions;','cfg public.configuration_versions;first_day date;last_day date;due jsonb;');
 d:=replace(d,' select * into cfg',E' select min((x->>''date'')::date),max((x->>''date'')::date) into first_day,last_day from jsonb_array_elements(p_forecast->''days'') x where (x->>''inches'')::numeric>0;\n due:=private.snow_on_call_between(p_org,coalesce(first_day,(now() at time zone ''America/Chicago'')::date),coalesce(last_day,(now() at time zone ''America/Chicago'')::date));\n select * into cfg');
 d:=replace(d,'jsonb_array_length(private.snow_on_call(p_org))','jsonb_array_length(due)');
 d:=replace(d,'''clients'',private.snow_on_call(p_org)','''clients'',due');
 execute d;
end $migration$;
revoke all on function private.snow_on_call_between(uuid,date,date) from public,anon,authenticated,service_role;
create or replace function private.snow_on_call(p_org uuid) returns jsonb language sql stable security definer set search_path to '' as $f$
 select private.snow_on_call_between(p_org,(now() at time zone 'America/Chicago')::date,(now() at time zone 'America/Chicago')::date)
$f$;
