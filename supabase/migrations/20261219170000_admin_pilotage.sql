-- Pilotage admin des ateliers et des commandes de couture (hors abonnements).
-- Lecture seule, sauf le marquage « atelier de test » qui permet d'exclure les données de test des statistiques.
alter table public.ateliers add column if not exists test boolean not null default false;
update public.ateliers set test=true where nom ilike '%test%';

create or replace function public.admin_pilotage(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 j int:=least(greatest(coalesce((p->>'jours')::int,30),1),3650);
 reg text:=nullif(p->>'region','');
 tests boolean:=coalesce((p->>'tests')::boolean,false);
 d1 timestamptz:=now()-make_interval(days=>j);
 d0 timestamptz:=now()-make_interval(days=>2*j);
 pre text[]:=array['nouvelle','etude','precisions','devis'];
 r jsonb;
begin
 if p->>'action'='test' then
  update public.ateliers set test=(p->>'test')::boolean where id=(p->>'atelier')::uuid;
  return '{}'::jsonb;
 end if;

 with at as (select a.* from public.ateliers a where (tests or not a.test) and (reg is null or a.region=reg)),
 cmd as (select o.*,public.brodia_date_livraison(o.etapes_historique) livraison from public.commandes_atelier o join at on at.id=o.atelier_id),
 fen as (select 'actuelle' k,d1 a,now() b union all select 'precedente',d0,d1),
 periodes as (
  select f.k,jsonb_build_object(
   'creees',count(c.id) filter (where c.created_at>=f.a and c.created_at<f.b),
   'confirmees',count(c.id) filter (where c.created_at>=f.a and c.created_at<f.b and c.statut<>'annulee' and not c.statut=any(pre)),
   'valeur',coalesce(sum(c.prix_total) filter (where c.created_at>=f.a and c.created_at<f.b and c.statut<>'annulee' and not c.statut=any(pre)),0),
   'livrees',count(c.id) filter (where c.statut='livree' and c.livraison>=f.a and c.livraison<f.b),
   'annulees',count(c.id) filter (where c.statut='annulee' and c.created_at>=f.a and c.created_at<f.b),
   'delai_jours',round((avg(extract(epoch from c.livraison-c.created_at)/86400) filter (where c.statut='livree' and c.livraison>=f.a and c.livraison<f.b and c.livraison>=c.created_at))::numeric,1),
   'ponctualite',round(100.0*count(c.id) filter (where c.statut='livree' and c.livraison>=f.a and c.livraison<f.b and (c.livraison at time zone 'Africa/Niamey')::date<=c.date_promise)
     /nullif(count(c.id) filter (where c.statut='livree' and c.livraison>=f.a and c.livraison<f.b),0),0),
   'via_brodia',count(c.id) filter (where c.created_at>=f.a and c.created_at<f.b and exists(select 1 from public.atelier_clients cl where cl.id=c.client_id and cl.origine='brodia')),
   'nouveaux_ateliers',(select count(*) from at where at.created_at>=f.a and at.created_at<f.b),
   'nouveaux_clients',(select count(*) from public.atelier_clients cl join at on at.id=cl.atelier_id where cl.created_at>=f.a and cl.created_at<f.b)
  ) v from fen f left join cmd c on true group by f.k,f.a,f.b),
 jours as (select g::date d from generate_series((now() at time zone 'Africa/Niamey')::date-least(j,90)+1,(now() at time zone 'Africa/Niamey')::date,interval '1 day') g)
 select jsonb_build_object(
  'periode',jsonb_build_object('jours',j,'region',reg,'tests',tests),
  'actuelle',(select v from periodes where k='actuelle'),
  'precedente',(select v from periodes where k='precedente'),
  'serie',(select coalesce(jsonb_agg(jsonb_build_object('jour',jr.d,
     'creees',(select count(*) from cmd c where (c.created_at at time zone 'Africa/Niamey')::date=jr.d),
     'livrees',(select count(*) from cmd c where c.statut='livree' and (c.livraison at time zone 'Africa/Niamey')::date=jr.d)) order by jr.d),'[]') from jours jr),
  'etat',jsonb_build_object(
   'recue',(select count(*) from cmd where statut in ('nouvelle','etude','precisions','devis','confirmee','acompte')),
   'cours',(select count(*) from cmd where statut in ('production','broderie','couture','finitions')),
   'terminee',(select count(*) from cmd where statut='prete'),
   'retard',(select count(*) from cmd where statut not in ('prete','livree','annulee') and date_promise<(now() at time zone 'Africa/Niamey')::date)),
  'motifs',(select coalesce(jsonb_agg(jsonb_build_object('motif',m,'n',n) order by n desc),'[]') from (select coalesce(nullif(trim(motif_refus),''),'Sans motif') m,count(*) n from cmd where statut='annulee' and created_at>=d1 group by 1 order by 2 desc limit 5) x),
  'regions',(select coalesce(jsonb_agg(jsonb_build_object('code',rg.code,'nom',rg.nom,
     'ateliers',(select count(*) from at where at.region=rg.code),
     'commandes',(select count(*) from cmd c join at on at.id=c.atelier_id where at.region=rg.code and c.created_at>=d1),
     'valeur',(select coalesce(sum(c.prix_total),0) from cmd c join at on at.id=c.atelier_id where at.region=rg.code and c.created_at>=d1 and c.statut<>'annulee' and not c.statut=any(pre))) order by rg.nom),'[]') from public.brodia_regions rg),
  'activation',(select jsonb_build_object(
     'crees',count(*),
     'profil_complet',count(*) filter (where at.logo_path is not null and at.latitude is not null and coalesce(at.horaires,'')<>''),
     'premier_client',count(*) filter (where exists(select 1 from public.atelier_clients cl where cl.atelier_id=at.id)),
     'premiere_commande',count(*) filter (where exists(select 1 from public.commandes_atelier o where o.atelier_id=at.id)),
     'premiere_livraison',count(*) filter (where exists(select 1 from public.commandes_atelier o where o.atelier_id=at.id and o.statut='livree')),
     'jours_premiere_commande',(select round(percentile_cont(0.5) within group (order by x)::numeric,1) from (select extract(epoch from min(o.created_at)-at2.created_at)/86400 x from at at2 join public.commandes_atelier o on o.atelier_id=at2.id group by at2.id,at2.created_at) t))
   from at),
  'sante',(select coalesce(jsonb_agg(s order by (s->>'risque')='ok',(s->>'derniere_activite') nulls first),'[]') from (
    select jsonb_build_object('id',at.id,'nom',at.nom,'slug',at.slug,'ville',at.ville,'region',at.region,'test',at.test,'cree_le',at.created_at,
     'derniere_activite',act.derniere,
     'clients',(select count(*) from public.atelier_clients cl where cl.atelier_id=at.id),
     'clients_app',(select count(*) from public.atelier_clients cl where cl.atelier_id=at.id and cl.user_id is not null),
     'commandes_periode',(select count(*) from public.commandes_atelier o where o.atelier_id=at.id and o.created_at>=d1),
     'en_cours',(select count(*) from public.commandes_atelier o where o.atelier_id=at.id and o.statut not in ('livree','annulee')),
     'en_retard',(select count(*) from public.commandes_atelier o where o.atelier_id=at.id and o.statut not in ('prete','livree','annulee') and o.date_promise<(now() at time zone 'Africa/Niamey')::date),
     'sans_reponse',(select count(*) from public.commandes_atelier o where o.atelier_id=at.id and o.statut='nouvelle' and o.created_at<now()-interval '48 hours'),
     'modules',jsonb_build_object(
       'mesures',exists(select 1 from public.fiches_mesures f where f.atelier_id=at.id),
       'finances',exists(select 1 from public.brodia_finances f where f.atelier_id=at.id),
       'messagerie',exists(select 1 from public.commande_messages m left join public.commandes_atelier o on o.id=m.commande_id left join public.atelier_clients cl on cl.id=coalesce(m.client_id,o.client_id) where cl.atelier_id=at.id),
       'catalogue',exists(select 1 from public.commandes_atelier o where o.atelier_id=at.id and (o.tenue_id is not null or o.broderie_item_id is not null)),
       'localisation',at.latitude is not null,
       'equipe',(select count(*) from public.atelier_membres m where m.atelier_id=at.id)>1),
     'risque',case when act.derniere is null and at.created_at<now()-interval '7 days' then 'jamais_actif'
                   when act.derniere<now()-interval '14 days' then 'inactif'
                   when exists(select 1 from public.commandes_atelier o where o.atelier_id=at.id and o.statut='nouvelle' and o.created_at<now()-interval '48 hours') then 'sans_reponse'
                   when exists(select 1 from public.commandes_atelier o where o.atelier_id=at.id and o.statut not in ('prete','livree','annulee') and o.date_promise<(now() at time zone 'Africa/Niamey')::date) then 'retard'
                   else 'ok' end) s
    from at cross join lateral (select greatest(
      (select max(cl.created_at) from public.atelier_clients cl where cl.atelier_id=at.id),
      (select max(o.created_at) from public.commandes_atelier o where o.atelier_id=at.id),
      (select max((e->>'date')::timestamptz) from public.commandes_atelier o cross join lateral jsonb_array_elements(case when jsonb_typeof(o.etapes_historique)='array' then o.etapes_historique else '[]' end) e where o.atelier_id=at.id and (e->>'date') ~ '^\d{4}-\d{2}-\d{2}'),
      (select max(f.prise_le) from public.fiches_mesures f where f.atelier_id=at.id),
      (select max(f.cree_le) from public.brodia_finances f where f.atelier_id=at.id),
      (select max(m.created_at) from public.commande_messages m left join public.commandes_atelier o on o.id=m.commande_id left join public.atelier_clients cl on cl.id=coalesce(m.client_id,o.client_id) where cl.atelier_id=at.id and m.de_atelier)) derniere) act) z),
  'a_traiter',jsonb_build_object(
   'annuaire',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'nom',a.nom,'ville',a.ville,'region',a.region) order by a.created_at),'[]') from public.ateliers a where a.annuaire_public and not a.annuaire_verifie and a.region is not null and (tests or not a.test)),
   'tickets',(select count(*) from public.support_tickets where status in ('open','in_progress')),
   'tickets_non_lus',(select count(*) from public.support_tickets where admin_unread),
   'numerisations_erreur',(select count(*) from public.designs where status='erreur' and created_at>=d1),
   'numerisations_bloquees',(select count(*) from public.designs where status='analyse' and created_at<now()-interval '1 hour'),
   'commandes_sans_reponse',(select count(*) from cmd where statut='nouvelle' and created_at<now()-interval '48 hours'),
   'commandes_retard',(select count(*) from cmd where statut not in ('prete','livree','annulee') and date_promise<(now() at time zone 'Africa/Niamey')::date))
 ) into r;
 return r;
end $$;
revoke all on function public.admin_pilotage(jsonb) from public,anon,authenticated;
grant execute on function public.admin_pilotage(jsonb) to service_role;
