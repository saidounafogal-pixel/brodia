alter table public.atelier_clients add column campagne text check(campagne is null or campagne ~ '^[a-zA-Z0-9_-]{1,80}$');
create index brodia_campagne_idx on public.atelier_clients(campagne) where campagne is not null;
create table public.brodia_rappels(atelier_id uuid not null references public.ateliers(id) on delete cascade,echeance date not null,phase text not null check(phase in ('7j','1j','expire','bloque')),primary key(atelier_id,echeance,phase));
alter table public.brodia_rappels enable row level security;
revoke all on public.brodia_rappels from anon,authenticated;
grant select,insert,delete on public.brodia_rappels to service_role;
-- Les délais sont calculés à partir des événements de livraison, jamais déduits d'une commande ouverte.
create function public.brodia_date_livraison(h jsonb) returns timestamptz language plpgsql stable set search_path='' as $$
declare e jsonb; t timestamptz; r timestamptz;begin
if jsonb_typeof(h)<>'array' then return null;end if;
for e in select value from jsonb_array_elements(h) loop
 if coalesce(e->>'statut',e->>'etape')='livree' then
 begin t:=(e->>'date')::timestamptz; if r is null or t>r then r:=t;end if; exception when invalid_datetime_format or datetime_field_overflow then null;end;
 end if;
end loop; return r;end $$;
create or replace function public.brodia_directory(p_region text default null) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(x) order by livrees desc,note desc nulls last,nom),'[]'::jsonb) from (
select a.id,a.nom,a.slug,a.logo_path as logo,a.ville,a.region,a.description,a.specialites,
(select count(*) from public.commandes_atelier o where o.atelier_id=a.id and o.statut='livree') livrees,
(select round(avg(v.note),1) from public.brodia_avis v where v.atelier_id=a.id) note,
(select count(*) from public.brodia_avis v where v.atelier_id=a.id) avis,
d.mesurees,d.delai_jours,d.ponctualite
from public.ateliers a cross join lateral (
select count(*) mesurees, case when count(*)>=3 then round(avg(extract(epoch from (l.livraison-o.created_at))/86400),1) end delai_jours,
case when count(*) filter(where o.date_promise is not null)>=3 then round(100.0*count(*) filter(where (l.livraison at time zone 'Africa/Niamey')::date<=o.date_promise)/nullif(count(*) filter(where o.date_promise is not null),0),0) end ponctualite
from public.commandes_atelier o cross join lateral (select public.brodia_date_livraison(o.etapes_historique) livraison) l
where o.atelier_id=a.id and o.statut='livree' and l.livraison>=o.created_at and l.livraison>now()-interval '90 days'
) d where a.statut='actif' and a.annuaire_public and a.annuaire_verifie and a.region is not null and (p_region is null or a.region=p_region) and public.brodia_statut(a.id) in ('essai','actif','grace')
) x $$;
CREATE OR REPLACE FUNCTION public.atelier_rejoindre_lien(p_user uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a public.ateliers%rowtype; nom text:=trim(coalesce(p->>'nom','')); prenom text:=trim(coalesce(p->>'prenom',''));
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into a from public.ateliers where slug=p->>'slug' and statut='actif';
 if not found then raise exception 'Atelier introuvable'; end if;
 if exists(select 1 from public.atelier_membres where atelier_id=a.id and user_id=p_user)
  or exists(select 1 from public.atelier_clients where atelier_id=a.id and user_id=p_user) then
  if exists(select 1 from public.atelier_clients where atelier_id=a.id and user_id=p_user) then perform public.brodia_profile(p_user,jsonb_build_object('action','selection','atelier',a.id)); end if; return jsonb_build_object('id',a.id,'deja',true);
 end if;

 if exists(select 1 from public.atelier_membres where user_id=p_user) then raise exception 'Compte atelier'; end if;
 if exists(select 1 from public.brodia_preferences where user_id=p_user and type_compte='atelier') then raise exception 'Compte atelier';end if;
 if length(nom)<1 or length(prenom)<1 or coalesce(p->>'telephone','')!~'^\+?[0-9]{7,15}$' or p->>'sexe' not in ('homme','femme') then raise exception 'Informations incomplètes'; end if;
 insert into public.atelier_clients(atelier_id,user_id,nom,prenom,telephone,sexe,created_by,origine,campagne) values(a.id,p_user,left(nom,100),left(prenom,100),p->>'telephone',p->>'sexe',p_user,case when p->>'origine'='brodia' and a.annuaire_public and a.annuaire_verifie then 'brodia' else 'direct' end,case when p->>'origine'='brodia' and a.annuaire_public and a.annuaire_verifie and (p->>'campagne') ~ '^[a-zA-Z0-9_-]{1,80}$' then p->>'campagne' end) on conflict (atelier_id,user_id) do nothing;
 perform public.brodia_profile(p_user,jsonb_build_object('action','selection','atelier',a.id));
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouveau client',prenom||' '||nom||' a rejoint votre atelier.','/atelier?tab=clients' from public.atelier_membres where atelier_id=a.id and role='gerant';
 return jsonb_build_object('id',a.id);
end $function$
;
create function public.brodia_growth(p_user uuid) returns jsonb language plpgsql stable set search_path='' as $$
begin
if not exists(select 1 from public.user_roles where user_id=p_user and role='admin') then raise exception 'Accès refusé';end if;
return jsonb_build_object('campagnes',(select coalesce(jsonb_agg(to_jsonb(x) order by clients desc,campagne),'[]') from (
select coalesce(c.campagne,'Sans campagne') campagne,count(*) clients,count(distinct c.user_id) personnes,
sum((select count(*) from public.commandes_atelier o where o.client_id=c.id)) commandes,
sum((select count(*) from public.commandes_atelier o where o.client_id=c.id and o.statut='livree')) livrees
from public.atelier_clients c where c.origine='brodia' group by c.campagne) x));
end $$;
create function public.brodia_rappel_echeance(p_user uuid) returns integer language plpgsql set search_path='' as $$
declare n integer;begin
with candidats as (
 select b.atelier_id,(greatest(b.essai_fin,coalesce(b.paye_fin,b.essai_fin)) at time zone 'Africa/Niamey')::date echeance
 from public.brodia_abonnements b join public.ateliers a on a.id=b.atelier_id where not b.suspendu and a.statut='actif' and exists(select 1 from public.atelier_membres m where m.atelier_id=a.id and m.user_id=p_user and m.role='gerant')
), phases as (
 select *,case when echeance-(now() at time zone 'Africa/Niamey')::date between 2 and 7 then '7j' when echeance-(now() at time zone 'Africa/Niamey')::date=1 then '1j' when echeance-(now() at time zone 'Africa/Niamey')::date between -6 and 0 then 'expire' when echeance-(now() at time zone 'Africa/Niamey')::date=-7 then 'bloque' end phase from candidats
), nouveaux as (
 insert into public.brodia_rappels select atelier_id,echeance,phase from phases where phase is not null on conflict do nothing returning *
)
insert into public.notifications(user_id,title,body,link)
select distinct m.user_id,'Abonnement BrodIA',case n.phase when '7j' then 'Votre abonnement arrive à échéance dans les 7 prochains jours.' when '1j' then 'Votre abonnement arrive à échéance demain.' when 'expire' then 'Votre abonnement arrive à échéance ou est en période de grâce.' else 'Votre délai de grâce prend fin. Renouvelez pour continuer à recevoir de nouvelles commandes.' end||' Échéance : '||n.echeance::text,'/atelier?tab=abonnement' from nouveaux n join public.atelier_membres m on m.atelier_id=n.atelier_id and m.role='gerant';
get diagnostics n=row_count;return n;end $$;
revoke all on function public.brodia_date_livraison(jsonb) from public,anon,authenticated; grant execute on function public.brodia_date_livraison(jsonb) to service_role;
revoke all on function public.brodia_directory(text) from public,anon,authenticated; grant execute on function public.brodia_directory(text) to service_role;
revoke all on function public.atelier_rejoindre_lien(uuid,jsonb) from public,anon,authenticated; grant execute on function public.atelier_rejoindre_lien(uuid,jsonb) to service_role;
revoke all on function public.brodia_growth(uuid) from public,anon,authenticated; grant execute on function public.brodia_growth(uuid) to service_role;
revoke all on function public.brodia_rappel_echeance(uuid) from public,anon,authenticated; grant execute on function public.brodia_rappel_echeance(uuid) to service_role;
