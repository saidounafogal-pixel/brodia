-- Ateliers enrôlés sur le terrain par un administrateur (QR code brodia.site/pro).
alter table public.ateliers add column if not exists source text check (source in ('terrain'));
comment on column public.ateliers.source is 'terrain = atelier inscrit en scannant le QR code d''enrôlement d''un administrateur BrodIA';
do $$ declare d text; begin
 d := pg_get_functiondef('public.carnet_action(uuid,text,jsonb)'::regprocedure);
 d := replace(d, 'insert into public.ateliers(nom,slug,owner_id,ville,whatsapp,region) values(trim(p->>''nom''),lower(regexp_replace(trim(p->>''nom''),''[^a-zA-Z0-9]+'',''-'',''g''))||''-''||left(gen_random_uuid()::text,8),p_user,coalesce(p->>''ville'',''''),coalesce(p->>''whatsapp'',''''),p->>''region'') returning * into a;',
  'insert into public.ateliers(nom,slug,owner_id,ville,whatsapp,region,source) values(trim(p->>''nom''),lower(regexp_replace(trim(p->>''nom''),''[^a-zA-Z0-9]+'',''-'',''g''))||''-''||left(gen_random_uuid()::text,8),p_user,coalesce(p->>''ville'',''''),coalesce(p->>''whatsapp'',''''),p->>''region'',case when p->>''source''=''terrain'' then ''terrain'' end) returning * into a;');
 if position('case when p->>''source''=''terrain''' in d)=0 then raise exception 'remplacement non appliqué'; end if;
 execute d;
end $$;
