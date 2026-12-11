-- Catalogue commun de tenues. Aucune modification du moteur ou des achats de broderie.
create table if not exists public.tenues(
 id uuid primary key default gen_random_uuid(), titre text not null check(length(titre) between 2 and 120),
 type text not null check(type in ('boubou','grand_boubou','caftan','chemise_pantalon','tenue_femme','jupe_pagne','robe')),
 sexe text not null check(sexe in ('homme','femme','enfant')), description text not null default '',
 photo_path text not null, broderie_item_id uuid not null references public.catalogue_items(id),
 mesures_requises text[] not null check(cardinality(mesures_requises)>0), publiee boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.atelier_offres(
 atelier_id uuid not null references public.ateliers(id), tenue_id uuid not null references public.tenues(id),
 prix_couture integer not null check(prix_couture>=0), delai integer not null check(delai between 1 and 90),
 actif boolean not null default true, primary key(atelier_id,tenue_id)
);
alter table public.commandes_atelier add column if not exists tenue_id uuid references public.tenues(id);
alter table public.commandes_atelier add column if not exists personnalisation jsonb;
alter table public.commandes_atelier add column if not exists decision text not null default 'acceptee' check(decision in ('attente','acceptee','refusee'));
alter table public.commandes_atelier add column if not exists requete_catalogue uuid unique;
alter table public.commandes_atelier add column if not exists motif_refus text;
alter table public.commandes_atelier add column if not exists photo_finie_path text;
alter table public.tenues enable row level security;
alter table public.atelier_offres enable row level security;
revoke all on public.tenues,public.atelier_offres from public,anon,authenticated;
grant select,insert,update,delete on public.tenues,public.atelier_offres to service_role;
create or replace function public.tenues_publiques() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'titre',t.titre,'type',t.type,'sexe',t.sexe,'description',t.description,'photo',t.photo_path,'broderie',jsonb_build_object('id',b.id,'titre',b.title,'apercu',b.preview_path,'credits',b.price_credits,'slug',b.slug)) order by t.created_at desc),'[]'::jsonb)
 from public.tenues t join public.catalogue_items b on b.id=t.broderie_item_id where t.publiee and b.published
$$;
revoke all on function public.tenues_publiques() from public,anon,authenticated;
grant execute on function public.tenues_publiques() to service_role;
create or replace function public.tenue_action(p_user uuid,p_action text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
#variable_conflict use_column
declare t public.tenues%rowtype; a public.ateliers%rowtype; c public.atelier_clients%rowtype; f public.fiches_mesures%rowtype; offre public.atelier_offres%rowtype; o public.commandes_atelier%rowtype; aid uuid; tid uuid; bid uuid; prix integer;
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 if p_action='admin_creer' then
 if not exists(select 1 from public.user_roles where user_id=p_user and role='admin') then raise exception 'Accès refusé';end if;
 insert into public.tenues(titre,type,sexe,description,photo_path,broderie_item_id,mesures_requises)
 values(p->>'titre',p->>'type',p->>'sexe',p->>'description',p->>'photo',(p->>'broderie')::uuid,array(select jsonb_array_elements_text(p->'mesures'))) returning * into t;
 return jsonb_build_object('id',t.id);
 elsif p_action='admin_liste' then
 if not exists(select 1 from public.user_roles where user_id=p_user and role='admin') then raise exception 'Accès refusé';end if;
 return coalesce((select jsonb_agg(to_jsonb(t)) from public.tenues t),'[]'::jsonb);
 elsif p_action='admin_publier' then
 if not exists(select 1 from public.user_roles where user_id=p_user and role='admin') then raise exception 'Accès refusé';end if;
 update public.tenues set publiee=(p->>'publiee')::boolean where id=(p->>'tenue')::uuid;
 return '{}'::jsonb;
 end if;
 if p_action='eligibilite' then
 tid=(p->>'tenue')::uuid;
 select t.* into t from public.tenues t join public.catalogue_items b on b.id=t.broderie_item_id where t.id=tid and t.publiee and b.published;
 if not found then raise exception 'Tenue indisponible';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nom',a.nom,'whatsapp',a.whatsapp,'prix',ofr.prix_couture,'delai',ofr.delai,'mesures',exists(select 1 from public.fiches_mesures f where f.client_id=c.id and f.atelier_id=a.id and f.modele=t.type and f.prise_le>=now()-interval '6 months' and f.mesures ?& t.mesures_requises))) from public.atelier_clients c join public.ateliers a on a.id=c.atelier_id join public.atelier_offres ofr on ofr.atelier_id=a.id and ofr.tenue_id=tid and ofr.actif where c.user_id=p_user and a.statut='actif'),'[]'::jsonb);
 end if;
 aid=(p->>'atelier')::uuid;
 select * into a from public.ateliers where id=aid and statut='actif' for update;
 if not found then raise exception 'Atelier indisponible';end if;
 if p_action='photo_autoriser' or p_action='photo_joindre' or p_action='photo_lire' then
 select * into o from public.commandes_atelier where id=(p->>'commande')::uuid and atelier_id=aid;
 if not found then raise exception 'Commande indisponible';end if;
 if p_action='photo_lire' then
 if not exists(select 1 from public.atelier_membres where atelier_id=aid and user_id=p_user) and not exists(select 1 from public.atelier_clients where id=o.client_id and user_id=p_user) then raise exception 'Accès refusé';end if;
 return jsonb_build_object('path',o.photo_finie_path);
 end if;
 if not exists(select 1 from public.atelier_membres where atelier_id=aid and user_id=p_user) or o.decision<>'acceptee' or o.etape not in ('finition','prete','livree') then raise exception 'Action non autorisée';end if;
 if p_action='photo_autoriser' then return jsonb_build_object('ok',true);end if;
 if p->>'path' not like aid::text||'/'||o.id::text||'/%' then raise exception 'Chemin invalide';end if;
 update public.commandes_atelier set photo_finie_path=p->>'path' where id=o.id;
 select * into c from public.atelier_clients where id=o.client_id;
 if c.user_id is not null and o.etape in ('prete','livree') then insert into public.notifications(user_id,title,body,link) values(c.user_id,'Photo de votre tenue','Découvrez la photo de votre tenue terminée : '||o.numero,'/atelier');end if;
 return jsonb_build_object('ancien',o.photo_finie_path);
 end if;
 if p_action='offres' or p_action='offre' or p_action='decider' then
 if not exists(select 1 from public.atelier_membres where atelier_id=aid and user_id=p_user and role='gerant') then raise exception 'Accès réservé au gérant';end if;
 if p_action='offres' then return coalesce((select jsonb_agg(to_jsonb(ofr)) from public.atelier_offres ofr where atelier_id=aid),'[]'::jsonb);end if;
 if p_action='offre' then
 insert into public.atelier_offres(atelier_id,tenue_id,prix_couture,delai,actif) values(aid,(p->>'tenue')::uuid,(p->>'prix')::integer,(p->>'delai')::integer,(p->>'actif')::boolean)
 on conflict(atelier_id,tenue_id) do update set prix_couture=excluded.prix_couture,delai=excluded.delai,actif=excluded.actif;
 return '{}'::jsonb;
 end if;
 select * into o from public.commandes_atelier where id=(p->>'commande')::uuid and atelier_id=aid and decision='attente' for update;
 if not found then raise exception 'Commande indisponible';end if;
 select * into c from public.atelier_clients where id=o.client_id;
 if p->>'decision'='acceptee' then
 if not exists(select 1 from public.catalogue_items where id=o.broderie_item_id and published) and not exists(select 1 from public.purchases where item_id=o.broderie_item_id and user_id=p_user) then raise exception 'Broderie indisponible';end if;
 -- Le gérant acquiert le fichier via le parcours existant avant acceptation.
 if not exists(select 1 from public.purchases where item_id=o.broderie_item_id and user_id=p_user) then raise exception 'Acquérez la broderie dans le catalogue avant acceptation';end if;
 update public.commandes_atelier set decision='acceptee',date_promise=coalesce((p->>'date')::date,date_promise) where id=o.id;
 else update public.commandes_atelier set decision='refusee',motif_refus=p->>'motif' where id=o.id;end if;
 if c.user_id is not null then insert into public.notifications(user_id,title,body,link) values(c.user_id,'Commande '||o.numero,case when p->>'decision'='acceptee' then 'Votre commande est acceptée.' else 'Votre atelier ne peut pas accepter cette commande : '||coalesce(p->>'motif','') end,'/atelier');end if;
 return '{}'::jsonb;
 end if;
 if p_action<>'commander' then raise exception 'Action inconnue';end if;
 select * into c from public.atelier_clients where atelier_id=aid and user_id=p_user;
 if not found then raise exception 'Inscription à l’atelier nécessaire';end if;
 select * into o from public.commandes_atelier where requete_catalogue=(p->>'requete')::uuid;
 if found then if o.client_id<>c.id or o.atelier_id<>aid then raise exception 'Requête invalide';end if;return jsonb_build_object('numero',o.numero);end if;
 tid=(p->>'tenue')::uuid;
 select t.* into t from public.tenues t join public.catalogue_items b on b.id=t.broderie_item_id where t.id=tid and t.publiee and b.published;
 if not found then raise exception 'Tenue indisponible';end if;
 select * into offre from public.atelier_offres where atelier_id=aid and tenue_id=tid and actif;
 if not found then raise exception 'Tenue non proposée par cet atelier';end if;
 select * into f from public.fiches_mesures where atelier_id=aid and client_id=c.id and modele=t.type and prise_le>=now()-interval '6 months' and mesures ?& t.mesures_requises order by prise_le desc limit 1;
 if not found then raise exception 'Veuillez passer à l’atelier pour vos mensurations';end if;
 update public.ateliers set compteur=compteur+1 where id=aid returning * into a;
 insert into public.commandes_atelier(numero,atelier_id,client_id,fiche_mesures_id,modele,description,date_promise,prix_total,broderie_item_id,tenue_id,personnalisation,decision,requete_catalogue,etapes_historique)
 values(upper(left(regexp_replace(a.nom,'[^a-zA-Z0-9]','','g'),3))||'-'||lpad(a.compteur::text,greatest(4,length(a.compteur::text)),'0'),aid,c.id,f.id,t.type,t.titre,current_date+offre.delai,offre.prix_couture,t.broderie_item_id,t.id,jsonb_build_object('tissu',p->>'tissu','couleur',p->>'couleur','fil',p->>'fil','note',p->>'note','photo',t.photo_path,'titre',t.titre),'attente',(p->>'requete')::uuid,jsonb_build_array(jsonb_build_object('etape','recue','date',now(),'auteur',p_user))) returning * into o;
 insert into public.notifications(user_id,title,body,link) select user_id,'Nouvelle demande de couture',o.numero||' : '||t.titre,'/atelier' from public.atelier_membres where atelier_id=aid and role='gerant';
 return jsonb_build_object('numero',o.numero);
end $$;
revoke all on function public.tenue_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.tenue_action(uuid,text,jsonb) to service_role;
-- Interdit de commencer une commande avant décision, même via le carnet historique.
create or replace function public.tenue_garde_etape() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.etape<>old.etape and old.decision<>'acceptee' then raise exception 'Acceptez la demande avant la production';end if;
 return new;
end $$;
drop trigger if exists tenue_garde_etape on public.commandes_atelier;
create trigger tenue_garde_etape before update on public.commandes_atelier for each row execute function public.tenue_garde_etape();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('ateliers','ateliers',false,2000000,array['image/webp']) on conflict(id) do update set public=false,file_size_limit=2000000,allowed_mime_types=array['image/webp'];
drop policy if exists ateliers_serveur_uniquement on storage.objects;
create policy ateliers_serveur_uniquement on storage.objects as restrictive for all to anon,authenticated using(bucket_id<>'ateliers') with check(bucket_id<>'ateliers');
