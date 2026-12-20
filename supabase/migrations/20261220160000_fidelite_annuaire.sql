-- Fidélité des clients inscrits par leur atelier, annuaire avec position et avis positifs.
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
 -- Fidélité : un client inscrit par son couturier (QR code ou lien) ne peut pas être attiré par un autre atelier depuis l'annuaire BrodIA.
 if p->>'origine'='brodia' and exists(select 1 from public.atelier_clients where user_id=p_user and origine='direct' and atelier_id<>a.id) then raise exception 'Client fidèle'; end if;
 if exists(select 1 from public.brodia_preferences where user_id=p_user and type_compte='atelier') then raise exception 'Compte atelier';end if;
 if length(nom)<1 or length(prenom)<1 or coalesce(p->>'telephone','')!~'^\+?[0-9]{7,15}$' or p->>'sexe' not in ('homme','femme') then raise exception 'Informations incomplètes'; end if;
 insert into public.atelier_clients(atelier_id,user_id,nom,prenom,telephone,sexe,created_by,origine,campagne) values(a.id,p_user,left(nom,100),left(prenom,100),p->>'telephone',p->>'sexe',p_user,case when p->>'origine'='brodia' and a.annuaire_public and a.annuaire_verifie then 'brodia' else 'direct' end,case when p->>'origine'='brodia' and a.annuaire_public and a.annuaire_verifie and (p->>'campagne') ~ '^[a-zA-Z0-9_-]{1,80}$' then p->>'campagne' end) on conflict (atelier_id,user_id) do nothing;
 perform public.brodia_profile(p_user,jsonb_build_object('action','selection','atelier',a.id));
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouveau client',prenom||' '||nom||' a rejoint votre atelier.','/atelier?tab=clients' from public.atelier_membres where atelier_id=a.id and role='gerant';
 return jsonb_build_object('id',a.id);
end $function$;

CREATE OR REPLACE FUNCTION public.brodia_directory(p_region text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select coalesce(jsonb_agg(to_jsonb(x) - 'score' order by x.ouvert desc, x.score desc, x.nom),'[]'::jsonb) from (
select a.id,a.nom,a.slug,a.logo_path as logo,round(a.latitude::numeric,4) lat,round(a.longitude::numeric,4) lng,
 (select count(*) from public.brodia_avis v where v.atelier_id=a.id and v.note>=4) avis_positifs,a.ville,a.region,a.description,a.specialites,a.horaires,
 a.accepte_commandes ouvert, nullif(a.message_fermeture,'') message_fermeture,
 a.created_at>now()-interval '60 days' nouveau,
 (select count(*) from public.commandes_atelier o where o.atelier_id=a.id and o.statut='livree') livrees,
 (select round(avg(v.note),1) from public.brodia_avis v where v.atelier_id=a.id) note,
 (select count(*) from public.brodia_avis v where v.atelier_id=a.id) avis,
 d.mesurees,d.delai_jours,d.ponctualite,d.recentes,r.reponse_h,
 coalesce(d.recentes,0)*2 + least(coalesce(d.mesurees,0),20)
 + coalesce(((select avg(v.note) from public.brodia_avis v where v.atelier_id=a.id)-3)*least((select count(*) from public.brodia_avis v where v.atelier_id=a.id),10),0)
 + coalesce(d.ponctualite,0)/20.0
 + case when r.reponse_h is null then 0 when r.reponse_h<=24 then 3 when r.reponse_h<=72 then 1 else 0 end
 + case when a.created_at>now()-interval '60 days' then 6 else 0 end score
from public.ateliers a
cross join lateral (
 select count(*) mesurees,
  count(*) filter (where l.livraison>now()-interval '30 days') recentes,
  case when count(*)>=3 then round(avg(extract(epoch from (l.livraison-o.created_at))/86400),1) end delai_jours,
  case when count(*) filter(where o.date_promise is not null)>=3 then round(100.0*count(*) filter(where (l.livraison at time zone 'Africa/Niamey')::date<=o.date_promise)/nullif(count(*) filter(where o.date_promise is not null),0),0) end ponctualite
 from public.commandes_atelier o cross join lateral (select public.brodia_date_livraison(o.etapes_historique) livraison) l
 where o.atelier_id=a.id and o.statut='livree' and l.livraison>=o.created_at and l.livraison>now()-interval '90 days'
) d
cross join lateral (
 select case when count(*)>=3 then round(percentile_cont(0.5) within group (order by h)::numeric,0) end reponse_h from (
  select extract(epoch from (min((e->>'date')::timestamptz)-o.created_at))/3600 h
  from public.commandes_atelier o cross join lateral jsonb_array_elements(case when jsonb_typeof(o.etapes_historique)='array' then o.etapes_historique else '[]'::jsonb end) e
  where o.atelier_id=a.id and o.requete_catalogue is not null and o.created_at>now()-interval '90 days'
   and coalesce(e->>'statut',e->>'etape') is distinct from 'nouvelle' and (e->>'date') ~ '^\d{4}-\d{2}-\d{2}'
  group by o.id,o.created_at) t where h>=0
) r
where a.statut='actif' and a.annuaire_public and a.annuaire_verifie and a.region is not null and (p_region is null or a.region=p_region) and public.brodia_statut(a.id) in ('essai','actif','grace')
) x $function$;

CREATE OR REPLACE FUNCTION public.mon_espace(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('espace',public.espace_utilisateur(p_user),'region',(select region from public.brodia_preferences where user_id=p_user),'type_compte',(select type_compte from public.brodia_preferences where user_id=p_user),
  'fidele',exists(select 1 from public.atelier_clients where user_id=p_user and origine='direct'),'atelier',(
  select jsonb_build_object('id',a.id,'nom',a.nom,'slug',a.slug,'couleur',a.couleur,'logo',a.logo_path,'whatsapp',a.whatsapp,'role',x.role,'mode',a.mode_catalogue)
  from (select atelier_id,role::text as role,0 as o from public.atelier_membres where user_id=p_user
        union all select atelier_id,'client',1 from public.atelier_clients where user_id=p_user) x
  join public.ateliers a on a.id=x.atelier_id and a.statut='actif' order by x.o, (a.id=(select atelier_actif from public.brodia_preferences where user_id=p_user)) desc nulls last,a.id limit 1))
$function$;
