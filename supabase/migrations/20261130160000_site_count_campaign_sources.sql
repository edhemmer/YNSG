-- Campaign sources for anonymous site counts: Google Business Profile links (gbp) and
-- print/QR/truck/yard-sign links (flyer), tagged with ?utm_source=. Only widens allowed values.
alter table private.site_daily_counts drop constraint if exists site_daily_counts_source_check;
alter table private.site_daily_counts add constraint site_daily_counts_source_check
 check(source in ('direct','google','bing','facebook','nextdoor','other_search','other_site','email','gbp','flyer'));
do $migration$
declare d text; old text:='p_source not in (''direct'',''google'',''bing'',''facebook'',''nextdoor'',''other_search'',''other_site'',''email'')';
begin
 d:=pg_get_functiondef('public.record_site_event(uuid,text,text,text,text)'::regprocedure);
 if strpos(d,old)=0 then raise exception 'record_site_event source baseline changed';end if;
 execute replace(d,old,'p_source not in (''direct'',''google'',''bing'',''facebook'',''nextdoor'',''other_search'',''other_site'',''email'',''gbp'',''flyer'')');
end $migration$;
