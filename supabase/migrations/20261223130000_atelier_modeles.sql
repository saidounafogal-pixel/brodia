-- Catalogue personnalisé des ateliers.
-- Chaque atelier peut ajouter ses propres modèles (photos / mockups, sans fichier DST) et
-- masquer des modèles BrodIA dans le catalogue que voient ses clients.
-- Accès uniquement par le serveur (service_role) : RLS activé sans politique, comme les autres tables atelier.

create table if not exists public.atelier_modeles(
  id uuid primary key default gen_random_uuid(),
  atelier_id uuid not null references public.ateliers(id) on delete cascade,
  titre text not null check (char_length(titre) between 2 and 120),
  type text not null default 'boubou',
  description text not null default '' check (char_length(description) <= 1500),
  photos text[] not null check (cardinality(photos) between 1 and 4),
  actif boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists atelier_modeles_atelier_idx on public.atelier_modeles(atelier_id, created_at desc);
alter table public.atelier_modeles enable row level security;
revoke all on public.atelier_modeles from public, anon, authenticated;
grant select, insert, update, delete on public.atelier_modeles to service_role;

-- Modèles BrodIA masqués par l'atelier dans son catalogue client.
alter table public.ateliers add column if not exists catalogue_masques uuid[] not null default '{}';

-- Commande d'un client : modèle BrodIA (p.modele) ou modèle de l'atelier (p.modele_atelier).
create or replace function public.client_commander(p_user uuid, p jsonb)
 returns jsonb language plpgsql set search_path to ''
as $function$
declare c public.atelier_clients%rowtype; a public.ateliers%rowtype; b public.catalogue_items%rowtype; t public.tenues%rowtype; am public.atelier_modeles%rowtype; o public.commandes_atelier%rowtype; f uuid; note text:=left(trim(coalesce(p->>'note','')),1000);
 v_titre text; v_photo text; v_type text; v_fil text;
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into c from public.atelier_clients where user_id=p_user and (p->>'atelier' is null or atelier_id=(p->>'atelier')::uuid) order by (atelier_id=(select atelier_actif from public.brodia_preferences where user_id=p_user)) desc nulls last,created_at limit 1;
 if not found then raise exception 'Inscription à l''atelier nécessaire'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p->>'requete',0));
 select * into o from public.commandes_atelier where requete_catalogue=(p->>'requete')::uuid;
 if found then
  if o.client_id<>c.id then raise exception 'Requête invalide'; end if;
  return jsonb_build_object('numero',o.numero);
 end if;
 if p->>'modele_atelier' is not null then
  select * into am from public.atelier_modeles where id=(p->>'modele_atelier')::uuid and atelier_id=c.atelier_id and actif;
  if not found then raise exception 'Modèle indisponible'; end if;
  v_titre:=am.titre; v_photo:=am.photos[1]; v_type:=am.type; v_fil:=nullif(p->>'fil','');
 else
  select * into b from public.catalogue_items where id=(p->>'modele')::uuid and published;
  if not found then raise exception 'Modèle indisponible'; end if;
  if exists(select 1 from public.ateliers x where x.id=c.atelier_id and b.id=any(x.catalogue_masques)) then raise exception 'Modèle indisponible'; end if;
  select * into t from public.tenues where broderie_item_id=b.id and publiee order by created_at desc limit 1;
  v_titre:=b.title; v_photo:=coalesce(t.photo_path,b.preview_path); v_type:=coalesce(t.type,'boubou'); v_fil:=p->>'fil';
 end if;
 select id into f from public.fiches_mesures where client_id=c.id and atelier_id=c.atelier_id order by prise_le desc limit 1;
 update public.ateliers set compteur=compteur+1 where id=c.atelier_id and statut='actif' returning * into a;
 if not found then raise exception 'Atelier indisponible'; end if;
 insert into public.commandes_atelier(numero,atelier_id,client_id,fiche_mesures_id,modele,description,date_promise,broderie_item_id,tenue_id,personnalisation,decision,statut,requete_catalogue,etapes_historique)
 values(upper(left(regexp_replace(a.nom,'[^a-zA-Z0-9]','','g'),3))||'-'||lpad(a.compteur::text,greatest(4,length(a.compteur::text)),'0'),
  a.id,c.id,f,v_type,v_titre,current_date+14,b.id,t.id,
  jsonb_strip_nulls(jsonb_build_object('titre',v_titre,'photo',v_photo,'tissu',left(coalesce(p->>'tissu',''),60),'couleur',p->>'couleur','fil',v_fil,'note',note,'modele_atelier',am.id)),
  'attente','nouvelle',(p->>'requete')::uuid,
  jsonb_build_array(jsonb_build_object('statut','nouvelle','date',now(),'auteur',p_user,'role','client')))
 returning * into o;
 if note<>'' then
  insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,false,'message',note);
 end if;
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouvelle commande '||o.numero,c.prenom||' '||c.nom||' : '||v_titre||case when f is null then ' · mesures à prendre' else '' end,'/atelier?tab=commandes&o='||o.id from public.atelier_membres where atelier_id=a.id;
 return jsonb_build_object('numero',o.numero);
end $function$;
revoke execute on function public.client_commander(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.client_commander(uuid,jsonb) to service_role;
