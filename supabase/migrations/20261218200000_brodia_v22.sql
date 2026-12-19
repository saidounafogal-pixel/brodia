-- BrodIA 2.2 : finances complètes, disponibilité de l'atelier, classement enrichi,
-- statistiques d'acquisition côté atelier, import des anciens clients.
-- Migration additive : aucune donnée supprimée.

-- 1. Finances : catégories de dépenses, coûts liés à une commande, corrections traçables
alter table public.brodia_finances
  add column if not exists categorie text check (categorie is null or categorie in ('tissu','fil','fournitures','electricite','salaires','loyer','transport','materiel','autre')),
  add column if not exists annulee boolean not null default false,
  add column if not exists annule_le timestamptz,
  add column if not exists annule_par uuid,
  add column if not exists motif_annulation text;

-- 2. Disponibilité : fermeture temporaire des demandes en ligne
alter table public.ateliers
  add column if not exists accepte_commandes boolean not null default true,
  add column if not exists message_fermeture text not null default '' check (length(message_fermeture)<=200);

-- Les commandes envoyées depuis l'application client portent requete_catalogue.
-- Celles saisies par l'atelier lui-même restent possibles pendant la fermeture.
create or replace function public.brodia_garde_disponibilite() returns trigger language plpgsql set search_path='' as $$
begin
 if new.requete_catalogue is not null and not coalesce((select accepte_commandes from public.ateliers where id=new.atelier_id),true) then
  raise exception 'L''atelier ne prend pas de nouvelles commandes pour le moment';
 end if; return new;
end $$;
drop trigger if exists brodia_garde_disponibilite on public.commandes_atelier;
create trigger brodia_garde_disponibilite before insert on public.commandes_atelier for each row execute function public.brodia_garde_disponibilite();

-- 3. Annuaire : disponibilité, activité récente, délai de réponse, mise en avant des nouveaux ateliers
create or replace function public.brodia_directory(p_region text default null) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(x) - 'score' order by x.ouvert desc, x.score desc, x.nom),'[]'::jsonb) from (
select a.id,a.nom,a.slug,a.logo_path as logo,a.ville,a.region,a.description,a.specialites,a.horaires,
 a.accepte_commandes ouvert, nullif(a.message_fermeture,'') message_fermeture,
 a.created_at>now()-interval '60 days' nouveau,
 (select count(*) from public.commandes_atelier o where o.atelier_id=a.id and o.statut='livree') livrees,
 (select round(avg(v.note),1) from public.brodia_avis v where v.atelier_id=a.id) note,
 (select count(*) from public.brodia_avis v where v.atelier_id=a.id) avis,
 d.mesurees,d.delai_jours,d.ponctualite,d.recentes,r.reponse_h,
 -- Score de recommandation : activité récente, satisfaction, ponctualité, réactivité, bonus nouvel atelier.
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
) x $$;

-- 4. Actions SaaS (gérant, client, super admin)
create or replace function public.brodia_saas(p_user uuid, p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare act text:=p->>'action'; aid uuid:=nullif(p->>'atelier','')::uuid; admin_ok boolean; gerant boolean; o public.commandes_atelier%rowtype; facture public.brodia_factures%rowtype; fin public.brodia_finances%rowtype; montant integer; typ text; mode text; req uuid; cat text; cmd uuid; n integer:=0; e jsonb; tel text;
begin
if p_user is null then raise exception 'Connexion requise';end if;
select exists(select 1 from public.user_roles where user_id=p_user and role='admin') into admin_ok;
select exists(select 1 from public.atelier_membres where user_id=p_user and atelier_id=aid and role='gerant') into gerant;
if act='admin' and admin_ok then
 return jsonb_build_object('ateliers',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select a.id,a.nom,a.region,a.ville,a.annuaire_verifie,a.annuaire_public,a.accepte_commandes,public.brodia_statut(a.id) statut,b.essai_fin,b.paye_fin,(select count(*) from public.atelier_clients c where c.atelier_id=a.id and c.origine='brodia') acquisition from public.ateliers a join public.brodia_abonnements b on b.atelier_id=a.id order by a.nom) x),
 'factures',(select coalesce(jsonb_agg(to_jsonb(f) order by cree_le desc),'[]') from public.brodia_factures f));
elsif act='verification' and admin_ok then
 update public.ateliers set annuaire_verifie=(p->>'verifie')::boolean where id=aid and region is not null;return '{}'::jsonb;
elsif act='valider_facture' and admin_ok then
 select * into facture from public.brodia_factures where id=(p->>'facture')::uuid for update;
 if not found or facture.statut<>'attente' then raise exception 'Facture déjà traitée ou introuvable';end if;
 update public.brodia_factures set statut=case when (p->>'valider')::boolean then 'validee' else 'refusee' end,traite_par=p_user,traite_le=now() where id=facture.id;
 if (p->>'valider')::boolean then update public.brodia_abonnements set paye_fin=greatest(now(),essai_fin,coalesce(paye_fin,now()))+interval '1 month' where atelier_id=facture.atelier_id;end if;
 return '{}'::jsonb;
elsif act='favoris' then return (select coalesce(jsonb_agg(item_id),'[]') from public.brodia_favoris where user_id=p_user);
elsif act='favori' then
 if (p->>'actif')::boolean then insert into public.brodia_favoris(user_id,item_id) select p_user,id from public.catalogue_items where published and id=(p->>'item')::uuid on conflict do nothing;
 else delete from public.brodia_favoris where user_id=p_user and item_id=(p->>'item')::uuid;end if;return '{}'::jsonb;
elsif act='avis' then
 select c.* into o from public.commandes_atelier c join public.atelier_clients a on a.id=c.client_id and a.atelier_id=c.atelier_id where a.user_id=p_user and c.id=(p->>'commande')::uuid and c.statut='livree';
 if not found then raise exception 'Commande non livrée';end if;
 insert into public.brodia_avis(commande_id,atelier_id,note,commentaire) values(o.id,o.atelier_id,(p->>'note')::int,left(coalesce(p->>'commentaire',''),500)) on conflict(commande_id) do nothing;return '{}'::jsonb;
end if;
if not gerant then raise exception 'Accès réservé au gérant';end if;
if act='atelier' then
 return jsonb_build_object('abonnement',(select to_jsonb(b)||jsonb_build_object('statut',public.brodia_statut(aid)) from public.brodia_abonnements b where b.atelier_id=aid),
 'localisation',(select jsonb_build_object('region',a.region,'ville',a.ville,'public',a.annuaire_public,'verifie',a.annuaire_verifie) from public.ateliers a where a.id=aid),
 'disponibilite',(select jsonb_build_object('ouvert',a.accepte_commandes,'message',a.message_fermeture) from public.ateliers a where a.id=aid),
 'acquisition',(select jsonb_build_object(
   'clients',count(*),
   'commandes',coalesce(sum((select count(*) from public.commandes_atelier oc where oc.client_id=c.id and oc.statut<>'annulee')),0),
   'livrees',coalesce(sum((select count(*) from public.commandes_atelier oc where oc.client_id=c.id and oc.statut='livree')),0),
   'chiffre',coalesce(sum((select sum(coalesce(oc.prix_total,0)) from public.commandes_atelier oc where oc.client_id=c.id and oc.statut='livree')),0),
   'encaisse',coalesce(sum((select sum(oc.acompte) from public.commandes_atelier oc where oc.client_id=c.id and oc.statut<>'annulee')),0))
  from public.atelier_clients c where c.atelier_id=aid and c.origine='brodia'),
 'factures',(select coalesce(jsonb_agg(to_jsonb(f) order by cree_le desc),'[]') from public.brodia_factures f where f.atelier_id=aid));
elsif act='localisation' then
 if not exists(select 1 from public.brodia_regions where code=p->>'region') or length(trim(coalesce(p->>'ville','')))<2 then raise exception 'Région et ville obligatoires';end if;
 update public.ateliers set annuaire_verifie=case when region is distinct from p->>'region' or ville is distinct from trim(p->>'ville') then false else annuaire_verifie end,region=p->>'region',ville=left(trim(p->>'ville'),100),annuaire_public=(p->>'public')::boolean where id=aid;return '{}'::jsonb;
elsif act='disponibilite' then
 update public.ateliers set accepte_commandes=(p->>'ouvert')::boolean,message_fermeture=left(trim(coalesce(p->>'message','')),200) where id=aid;return '{}'::jsonb;
elsif act='facture' then
 if length(trim(coalesce(p->>'reference','')))<5 then raise exception 'Référence de paiement obligatoire';end if;
 insert into public.brodia_factures(atelier_id,reference) values(aid,left(trim(p->>'reference'),100));return '{}'::jsonb;
elsif act='finance' then
 return jsonb_build_object(
 'operations',(select coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('numero',c.numero) order by x.date_operation desc,x.cree_le desc),'[]') from public.brodia_finances x left join public.commandes_atelier c on c.id=x.commande_id where x.atelier_id=aid),
 'reste',(select coalesce(sum(greatest(0,coalesce(reste,0))),0) from public.commandes_atelier where atelier_id=aid and statut not in ('annulee','nouvelle','etude','precisions','devis')),
 'commandes',(select coalesce(jsonb_agg(jsonb_build_object('id',oc.id,'numero',oc.numero,'prix_total',oc.prix_total,'acompte',oc.acompte,'reste',oc.reste,'statut',oc.statut,'cree_le',oc.created_at,
    'client',cl.prenom||' '||cl.nom,'client_id',cl.id,'telephone',cl.telephone,
    'couts',(select coalesce(sum(f.montant),0) from public.brodia_finances f where f.commande_id=oc.id and f.type='depense' and not f.annulee))),'[]')
   from public.commandes_atelier oc join public.atelier_clients cl on cl.id=oc.client_id where oc.atelier_id=aid and oc.prix_total is not null),
 'atelier',(select jsonb_build_object('nom',nom,'telephone',whatsapp,'adresse',adresse,'ville',ville) from public.ateliers where id=aid));
elsif act='operation' then
 montant:=(p->>'montant')::integer;typ:=p->>'type';mode:=p->>'mode';req:=(p->>'requete')::uuid;cat:=nullif(p->>'categorie','');cmd:=nullif(p->>'commande','')::uuid;
 if montant is null or montant<=0 or montant>100000000 or mode not in ('especes','mobile','virement','autre') then raise exception 'Opération invalide';end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 if exists(select 1 from public.brodia_finances where requete=req and atelier_id=aid) then return '{}'::jsonb;end if;
 if typ in ('encaissement','remboursement') then
  select * into o from public.commandes_atelier where id=cmd and atelier_id=aid for update;
  if not found or (typ='encaissement' and (o.statut in ('annulee','nouvelle','etude','precisions','devis') or o.prix_total is null or montant>o.prix_total-o.acompte)) or (typ='remboursement' and montant>o.acompte) then raise exception 'Montant ou commande invalide';end if;
  perform set_config('brodia.mode',mode,true);perform set_config('brodia.auteur',p_user::text,true);
  perform set_config('brodia.requete',req::text,true);
  update public.commandes_atelier set acompte=acompte+case when typ='encaissement' then montant else -montant end where id=o.id;
 else
  if typ not in ('depense','recette') or length(trim(coalesce(p->>'libelle','')))<2 then raise exception 'Libellé obligatoire';end if;
  if typ='depense' and (cat is null or cat not in ('tissu','fil','fournitures','electricite','salaires','loyer','transport','materiel','autre')) then raise exception 'Catégorie obligatoire';end if;
  if cmd is not null and not exists(select 1 from public.commandes_atelier where id=cmd and atelier_id=aid) then raise exception 'Commande invalide';end if;
  insert into public.brodia_finances(atelier_id,type,montant,libelle,mode,auteur,requete,categorie,commande_id) values(aid,typ,montant,left(trim(p->>'libelle'),200),mode,p_user,req,case when typ='depense' then cat end,cmd);
 end if; return '{}'::jsonb;
elsif act='annuler_operation' then
 -- Correction traçable : l'opération reste au journal, marquée annulée avec son motif et son auteur.
 select * into fin from public.brodia_finances where id=(p->>'operation')::uuid and atelier_id=aid for update;
 if not found or fin.annulee then raise exception 'Opération introuvable ou déjà annulée';end if;
 if fin.type not in ('depense','recette') then raise exception 'Un paiement de commande se corrige par un remboursement';end if;
 if length(trim(coalesce(p->>'motif','')))<3 then raise exception 'Motif obligatoire';end if;
 update public.brodia_finances set annulee=true,annule_le=now(),annule_par=p_user,motif_annulation=left(trim(p->>'motif'),200) where id=fin.id;
 return '{}'::jsonb;
elsif act='import_clients' then
 -- Import d'anciens clients : fiches sans compte, jamais rattachées automatiquement à un utilisateur.
 if jsonb_typeof(p->'clients')<>'array' or jsonb_array_length(p->'clients')>500 then raise exception 'Liste invalide (500 clients maximum)';end if;
 for e in select value from jsonb_array_elements(p->'clients') loop
  tel:=regexp_replace(coalesce(e->>'telephone',''),'[^0-9+]','','g');
  if length(trim(coalesce(e->>'prenom','')))<1 or length(trim(coalesce(e->>'nom','')))<1 or tel!~'^\+?[0-9]{7,15}$' or coalesce(e->>'sexe','') not in ('homme','femme') then continue;end if;
  if exists(select 1 from public.atelier_clients where atelier_id=aid and regexp_replace(telephone,'[^0-9]','','g')=regexp_replace(tel,'[^0-9]','','g')) then continue;end if;
  insert into public.atelier_clients(atelier_id,user_id,nom,prenom,telephone,sexe,created_by,origine) values(aid,null,left(trim(e->>'nom'),100),left(trim(e->>'prenom'),100),tel,e->>'sexe',p_user,'direct');
  n:=n+1;
 end loop;
 return jsonb_build_object('importes',n);
end if;raise exception 'Action inconnue';end $$;

revoke all on function public.brodia_saas(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.brodia_saas(uuid,jsonb) to service_role;
revoke all on function public.brodia_directory(text) from public;
grant execute on function public.brodia_directory(text) to anon,authenticated,service_role;
revoke all on function public.brodia_garde_disponibilite() from public,anon,authenticated;
