-- Phase 2 : espaces (atelier / client), vitrine d'atelier, catalogue client, workflow de commande en 13 états.
-- Aucun changement du moteur, des tarifs ni de buy_item.

-- 1. Espace de l'utilisateur, calculé côté serveur.
create or replace function public.espace_utilisateur(p_user uuid) returns text language sql stable security invoker set search_path='' as $$
 select case
  when p_user is null then 'visiteur'
  when exists(select 1 from public.user_roles where user_id=p_user and role='admin') then 'admin'
  when exists(select 1 from public.atelier_membres where user_id=p_user) then 'atelier'
  when exists(select 1 from public.atelier_clients where user_id=p_user) then 'client'
  else 'atelier' end
$$;
revoke all on function public.espace_utilisateur(uuid) from public,anon,authenticated;
grant execute on function public.espace_utilisateur(uuid) to service_role;

-- 2. Vitrine et réglages d'atelier.
alter table public.ateliers add column if not exists description text not null default '';
alter table public.ateliers add column if not exists horaires text not null default '';
alter table public.ateliers add column if not exists specialites text not null default '';
alter table public.ateliers add column if not exists mode_catalogue text not null default 'les_deux';
do $$ begin
 alter table public.ateliers add constraint ateliers_mode_catalogue_check check(mode_catalogue in ('broderies','tenues','les_deux'));
exception when duplicate_object then null; end $$;

-- 3. Workflow de commande.
alter table public.commandes_atelier add column if not exists statut text;
alter table public.commandes_atelier add column if not exists acompte_demande integer check(acompte_demande>=0);
alter table public.commandes_atelier add column if not exists devis_note text;
alter table public.commandes_atelier add column if not exists prioritaire boolean not null default false;
alter table public.commandes_atelier add column if not exists recu_client_le timestamptz;
update public.commandes_atelier set statut=case
 when decision='refusee' then 'annulee'
 when decision='attente' then 'nouvelle'
 when etape='recue' then 'confirmee' when etape='coupe' then 'production' when etape='finition' then 'finitions'
 else etape end where statut is null;
alter table public.commandes_atelier alter column statut set default 'confirmee';
alter table public.commandes_atelier alter column statut set not null;
do $$ begin
 alter table public.commandes_atelier add constraint commandes_statut_check check(statut in ('nouvelle','etude','precisions','devis','confirmee','acompte','production','broderie','couture','finitions','prete','livree','annulee'));
exception when duplicate_object then null; end $$;

-- Les anciennes colonnes (decision, etape) restent synchronisées pour les écrans existants.
create or replace function public.commande_sync_statut() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.statut:=case when new.decision='attente' then 'nouvelle' when new.decision='refusee' then 'annulee' else coalesce(nullif(new.statut,'confirmee'),case new.etape when 'recue' then 'confirmee' when 'coupe' then 'production' when 'finition' then 'finitions' else new.etape end) end;
  return new;
 end if;
 if new.statut is distinct from old.statut then
  new.decision:=case when new.statut in ('nouvelle','etude','precisions','devis') then 'attente' when new.statut='annulee' then 'refusee' else 'acceptee' end;
  new.etape:=case new.statut when 'production' then 'coupe' when 'broderie' then 'broderie' when 'couture' then 'couture' when 'finitions' then 'finition' when 'prete' then 'prete' when 'livree' then 'livree' else old.etape end;
 elsif new.etape is distinct from old.etape or new.decision is distinct from old.decision then
  new.statut:=case when new.decision='refusee' then 'annulee' when new.decision='attente' then old.statut
   else case new.etape when 'recue' then case when old.statut in ('confirmee','acompte') then old.statut else 'confirmee' end when 'coupe' then 'production' when 'finition' then 'finitions' else new.etape end end;
 end if;
 return new;
end $$;
drop trigger if exists commande_sync_statut on public.commandes_atelier;
create trigger commande_sync_statut before insert or update on public.commandes_atelier for each row execute function public.commande_sync_statut();

-- Transitions autorisées, contrôlées en base.
create or replace function public.commande_workflow(p_user uuid,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.commandes_atelier%rowtype; c public.atelier_clients%rowtype; r text; vers text; ok boolean:=false; acquis boolean;
 lib jsonb:='{"nouvelle":"Nouvelle demande","etude":"En cours d''étude","precisions":"En attente de précisions","devis":"Devis envoyé","confirmee":"Commande confirmée","acompte":"En attente d''acompte","production":"En production","broderie":"Broderie en cours","couture":"Couture en cours","finitions":"Finitions","prete":"Prête à récupérer","livree":"Livrée","annulee":"Annulée"}';
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into o from public.commandes_atelier where id=(p->>'commande')::uuid and atelier_id=(p->>'atelier')::uuid for update;
 if not found then raise exception 'Commande indisponible'; end if;
 select m.role into r from public.atelier_membres m where m.atelier_id=o.atelier_id and m.user_id=p_user;
 select * into c from public.atelier_clients where id=o.client_id;
 if r is null then
  if c.user_id is distinct from p_user then raise exception 'Accès refusé'; end if;
  r:='client';
 end if;
 vers:=p->>'vers';

 if p->>'op'='priorite' then
  if r='client' then raise exception 'Accès refusé'; end if;
  update public.commandes_atelier set prioritaire=not prioritaire where id=o.id;
  return '{}'::jsonb;
 end if;
 if p->>'op'='reception' then
  if r<>'client' or o.statut<>'livree' then raise exception 'Action non autorisée'; end if;
  update public.commandes_atelier set recu_client_le=now() where id=o.id;
  insert into public.notifications(user_id,title,body,link) select user_id,'Réception confirmée',o.numero||' : le client a confirmé la réception.','/atelier' from public.atelier_membres where atelier_id=o.atelier_id and role='gerant';
  return '{}'::jsonb;
 end if;

 if r='client' then
  ok:=(o.statut='devis' and vers in ('confirmee','acompte','annulee'))
   or (o.statut in ('nouvelle','etude','precisions') and vers='annulee');
  if o.statut='devis' and vers in ('confirmee','acompte') then
   vers:=case when coalesce(o.acompte_demande,0)>o.acompte then 'acompte' else 'confirmee' end;
  end if;
 else
  ok:=case o.statut
   when 'nouvelle' then vers in ('etude','precisions','devis','confirmee','acompte','annulee')
   when 'etude' then vers in ('precisions','devis','confirmee','acompte','annulee')
   when 'precisions' then vers in ('etude','devis','confirmee','annulee')
   when 'devis' then vers in ('etude','annulee')
   when 'confirmee' then vers in ('acompte','production','broderie','annulee')
   when 'acompte' then vers in ('confirmee','production','annulee')
   when 'production' then vers in ('broderie','couture','annulee')
   when 'broderie' then vers in ('couture','annulee')
   when 'couture' then vers in ('finitions','annulee')
   when 'finitions' then vers in ('prete')
   when 'prete' then vers in ('livree')
   else false end;
  -- Seul le gérant fixe les conditions commerciales ou annule.
  if r='employe' and vers in ('devis','confirmee','acompte','annulee') then raise exception 'Action réservée au gérant'; end if;
 end if;
 if not ok then raise exception 'Transition non autorisée'; end if;
 if vers='annulee' and r<>'client' and length(trim(coalesce(p->>'note','')))<2 then raise exception 'Motif obligatoire'; end if;
 if vers='devis' and (p->>'prix') is null then raise exception 'Prix obligatoire'; end if;

 -- La broderie doit être dans la bibliothèque d'un gérant avant la production brodée (aucun achat automatique).
 if o.broderie_item_id is not null and vers in ('broderie','couture','finitions','prete') and o.statut in ('confirmee','acompte','production') then
  select exists(select 1 from public.purchases pu join public.atelier_membres m on m.user_id=pu.user_id and m.role='gerant' where m.atelier_id=o.atelier_id and pu.item_id=o.broderie_item_id) into acquis;
  if not acquis then raise exception 'Broderie à acquérir'; end if;
 end if;

 update public.commandes_atelier set
  statut=vers,
  prix_total=case when vers='devis' or (r<>'client' and p ? 'prix' and (p->>'prix') is not null) then (p->>'prix')::integer else prix_total end,
  acompte_demande=case when p ? 'acompte_demande' and r<>'client' then nullif((p->>'acompte_demande')::integer,0) else acompte_demande end,
  acompte=case when r<>'client' and (p->>'acompte_recu') is not null then (p->>'acompte_recu')::integer else acompte end,
  date_promise=case when r<>'client' and (p->>'date') is not null then (p->>'date')::date else date_promise end,
  devis_note=case when vers in ('devis','precisions') then nullif(trim(coalesce(p->>'note','')),'') else devis_note end,
  motif_refus=case when vers='annulee' then coalesce(nullif(trim(coalesce(p->>'note','')),''),'Annulée par le client') else motif_refus end,
  etapes_historique=etapes_historique||jsonb_build_array(jsonb_build_object('statut',vers,'de',o.statut,'date',now(),'auteur',p_user,'role',r,'note',nullif(trim(coalesce(p->>'note','')),'')))
 where id=o.id;
 if nullif(trim(coalesce(p->>'note','')),'') is not null and vers in ('precisions','devis','annulee') then
  insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,r<>'client','message',trim(p->>'note'));
 end if;
 if r='client' then
  insert into public.notifications(user_id,title,body,link) select user_id,'Commande '||o.numero,(lib->>vers),'/atelier' from public.atelier_membres where atelier_id=o.atelier_id and role='gerant';
 elsif c.user_id is not null then
  insert into public.notifications(user_id,title,body,link) values(c.user_id,'Commande '||o.numero,(lib->>vers)||case when vers='devis' then ' : '||(p->>'prix')||' FCFA, à valider.' when vers='precisions' then ' : '||coalesce(p->>'note','') else '' end,'/atelier');
 end if;
 return jsonb_build_object('statut',vers);
end $$;
revoke all on function public.commande_workflow(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.commande_workflow(uuid,jsonb) to service_role;

-- 4. Réglages de vitrine (gérant) et catalogue client de l'atelier.
create or replace function public.vitrine_action(p_user uuid,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.ateliers%rowtype; r text;
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into a from public.ateliers where id=(p->>'atelier')::uuid and statut='actif';
 if not found then raise exception 'Atelier indisponible'; end if;
 select role into r from public.atelier_membres where atelier_id=a.id and user_id=p_user;
 if p->>'action'='enregistrer' then
  if r is distinct from 'gerant' then raise exception 'Accès réservé au gérant'; end if;
  update public.ateliers set description=left(coalesce(p->>'description',''),600),horaires=left(coalesce(p->>'horaires',''),200),
   specialites=left(coalesce(p->>'specialites',''),300),adresse=left(coalesce(p->>'adresse',''),200),ville=left(coalesce(p->>'ville',''),100),
   mode_catalogue=p->>'mode' where id=a.id;
  return '{}'::jsonb;
 end if;
 if r is null and not exists(select 1 from public.atelier_clients where atelier_id=a.id and user_id=p_user) then raise exception 'Accès refusé'; end if;
 -- Le client ne reçoit ni crédits ni chemin de fichier machine.
 return jsonb_build_object(
  'atelier',jsonb_build_object('id',a.id,'nom',a.nom,'slug',a.slug,'couleur',a.couleur,'ville',a.ville,'adresse',a.adresse,'whatsapp',a.whatsapp,'description',a.description,'horaires',a.horaires,'specialites',a.specialites,'mode',a.mode_catalogue),
  'modeles',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'titre',t.titre,'type',t.type,'sexe',t.sexe,'description',t.description,'photo',t.photo_path,
    'broderie',jsonb_build_object('id',b.id,'titre',b.title,'apercu',b.preview_path,'slug',b.slug),'prix',ofr.prix_couture,'delai',ofr.delai) order by t.created_at desc)
   from public.atelier_offres ofr join public.tenues t on t.id=ofr.tenue_id join public.catalogue_items b on b.id=t.broderie_item_id
   where ofr.atelier_id=a.id and ofr.actif and t.publiee and b.published),'[]'::jsonb));
end $$;
revoke all on function public.vitrine_action(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.vitrine_action(uuid,jsonb) to service_role;

-- Manifeste public d'un atelier (nom et couleur seulement).
create or replace function public.atelier_manifeste(p_slug text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('nom',nom,'couleur',couleur) from public.ateliers where slug=p_slug and statut='actif'
$$;
revoke all on function public.atelier_manifeste(text) from public,anon,authenticated;
grant execute on function public.atelier_manifeste(text) to service_role;
