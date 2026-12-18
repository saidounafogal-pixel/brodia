
-- BrodIA SaaS : migration additive (ne supprime aucune donnée historique).
create table public.brodia_regions(code text primary key, nom text not null);
insert into public.brodia_regions values ('NE-1','Agadez'),('NE-2','Diffa'),('NE-3','Dosso'),('NE-4','Maradi'),('NE-5','Tahoua'),('NE-6','Tillabéri'),('NE-7','Zinder'),('NE-8','Niamey');
create table public.brodia_preferences(user_id uuid primary key references auth.users(id) on delete cascade, type_compte text not null check(type_compte in ('client','atelier')), region text references public.brodia_regions, ville text not null default '', atelier_actif uuid references public.ateliers(id) on delete set null);
-- Compatibilité comptes existants : les utilisateurs sans choix antérieur restent professionnels.
insert into public.brodia_preferences(user_id,type_compte)
select u.id,case when exists(select 1 from public.atelier_membres m where m.user_id=u.id) then 'atelier' when exists(select 1 from public.atelier_clients c where c.user_id=u.id) then 'client' else 'atelier' end from auth.users u;
alter table public.ateliers add column region text references public.brodia_regions, add column annuaire_verifie boolean not null default false, add column annuaire_public boolean not null default false;
alter table public.atelier_clients add column origine text not null default 'direct' check(origine in ('direct','brodia'));
create table public.brodia_abonnements(atelier_id uuid primary key references public.ateliers(id) on delete cascade, essai_fin timestamptz not null default now()+interval '30 days', paye_fin timestamptz, suspendu boolean not null default false);
insert into public.brodia_abonnements(atelier_id) select id from public.ateliers;
create table public.brodia_factures(id uuid primary key default gen_random_uuid(), atelier_id uuid not null references public.ateliers(id), reference text not null unique, montant integer not null default 5000 check(montant=5000), statut text not null default 'attente' check(statut in ('attente','validee','refusee')), cree_le timestamptz not null default now(), traite_le timestamptz, traite_par uuid references auth.users(id));
create unique index brodia_facture_pending on public.brodia_factures(atelier_id) where statut='attente';
create table public.brodia_finances(id uuid primary key default gen_random_uuid(), atelier_id uuid not null references public.ateliers(id), commande_id uuid references public.commandes_atelier(id), type text not null check(type in ('encaissement','remboursement','depense','recette')), montant integer not null check(montant>0 and montant<=100000000), libelle text not null, mode text not null default 'especes' check(mode in ('especes','mobile','virement','autre')), date_operation date not null default current_date, auteur uuid references auth.users(id), requete uuid not null unique default gen_random_uuid(), cree_le timestamptz not null default now());
create index brodia_finances_atelier on public.brodia_finances(atelier_id,date_operation desc);
create table public.brodia_favoris(user_id uuid not null references auth.users(id) on delete cascade, item_id uuid not null references public.catalogue_items(id) on delete cascade, primary key(user_id,item_id));
create table public.brodia_avis(commande_id uuid primary key references public.commandes_atelier(id), atelier_id uuid not null references public.ateliers(id), note integer not null check(note between 1 and 5), commentaire text not null default '', cree_le timestamptz not null default now());
alter table public.brodia_regions enable row level security; revoke all on public.brodia_regions from anon, authenticated; grant select,insert,update,delete on public.brodia_regions to service_role;
alter table public.brodia_preferences enable row level security; revoke all on public.brodia_preferences from anon, authenticated; grant select,insert,update,delete on public.brodia_preferences to service_role;
alter table public.brodia_abonnements enable row level security; revoke all on public.brodia_abonnements from anon, authenticated; grant select,insert,update,delete on public.brodia_abonnements to service_role;
alter table public.brodia_factures enable row level security; revoke all on public.brodia_factures from anon, authenticated; grant select,insert,update,delete on public.brodia_factures to service_role;
alter table public.brodia_finances enable row level security; revoke all on public.brodia_finances from anon, authenticated; grant select,insert,update,delete on public.brodia_finances to service_role;
alter table public.brodia_favoris enable row level security; revoke all on public.brodia_favoris from anon, authenticated; grant select,insert,update,delete on public.brodia_favoris to service_role;
alter table public.brodia_avis enable row level security; revoke all on public.brodia_avis from anon, authenticated; grant select,insert,update,delete on public.brodia_avis to service_role;
create function public.brodia_trial() returns trigger language plpgsql set search_path='' as $$ begin insert into public.brodia_abonnements(atelier_id) values(new.id);return new;end $$;
create trigger brodia_trial after insert on public.ateliers for each row execute function public.brodia_trial();
create function public.brodia_statut(aid uuid) returns text language sql stable set search_path='' as $$
select coalesce((select case when suspendu then 'suspendu' when paye_fin>now() then 'actif' when essai_fin>now() then 'essai' when greatest(essai_fin,coalesce(paye_fin,essai_fin))+interval '7 days'>now() then 'grace' else 'expire' end from public.brodia_abonnements where atelier_id=aid),'expire')
$$;
create function public.brodia_guard_order() returns trigger language plpgsql set search_path='' as $$ begin if public.brodia_statut(new.atelier_id) not in ('essai','actif','grace') then raise exception 'Abonnement expiré';end if;return new;end $$;
create trigger brodia_guard_order before insert on public.commandes_atelier for each row execute function public.brodia_guard_order();
create function public.brodia_capture_cash() returns trigger language plpgsql set search_path='' as $$
declare delta integer;begin
delta:=coalesce(new.acompte,0)-case when tg_op='UPDATE' then coalesce(old.acompte,0) else 0 end;
if delta<>0 then
insert into public.brodia_finances(atelier_id,commande_id,type,montant,libelle,mode,auteur,requete)
values(new.atelier_id,new.id,case when delta>0 then 'encaissement' else 'remboursement' end,abs(delta),'Commande '||new.numero,coalesce(nullif(current_setting('brodia.mode',true),''),'autre'),nullif(current_setting('brodia.auteur',true),'')::uuid,coalesce(nullif(current_setting('brodia.requete',true),'')::uuid,gen_random_uuid()));
end if;return new;end $$;
create trigger brodia_capture_cash after insert or update of acompte on public.commandes_atelier for each row execute function public.brodia_capture_cash();
create function public.brodia_profile(p_user uuid,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare typ text:=p->>'type'; aid uuid;begin
if p_user is null then raise exception 'Connexion requise';end if;
if p->>'action'='selection' then
aid:=(p->>'atelier')::uuid;
if not exists(select 1 from public.atelier_clients where atelier_id=aid and user_id=p_user) or not exists(select 1 from public.ateliers where id=aid and statut='actif') then raise exception 'Accès refusé';end if;
insert into public.brodia_preferences(user_id,type_compte,atelier_actif) values(p_user,'client',aid) on conflict(user_id) do update set atelier_actif=excluded.atelier_actif;
else
if typ not in ('client','atelier') or not exists(select 1 from public.brodia_regions where code=p->>'region') or length(trim(coalesce(p->>'ville','')))<2 then raise exception 'Informations incomplètes';end if;
if typ='client' and exists(select 1 from public.atelier_membres where user_id=p_user) then raise exception 'Compte atelier';end if;
if typ='atelier' and exists(select 1 from public.atelier_clients where user_id=p_user) then raise exception 'Compte client';end if;
insert into public.brodia_preferences(user_id,type_compte,region,ville) values(p_user,typ,p->>'region',left(trim(p->>'ville'),100)) on conflict(user_id) do update set region=excluded.region,ville=excluded.ville;
end if;return public.mon_espace(p_user);end $$;
create function public.brodia_directory(p_region text default null) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(x) order by livrees desc,note desc nulls last,nom),'[]'::jsonb) from (
select a.id,a.nom,a.slug,a.logo_path as logo,a.ville,a.region,a.description,a.specialites,
(select count(*) from public.commandes_atelier o where o.atelier_id=a.id and o.statut='livree') livrees,
(select round(avg(v.note),1) from public.brodia_avis v where v.atelier_id=a.id) note,
(select count(*) from public.brodia_avis v where v.atelier_id=a.id) avis
from public.ateliers a where a.statut='actif' and a.annuaire_public and a.annuaire_verifie and a.region is not null and (p_region is null or a.region=p_region) and public.brodia_statut(a.id) in ('essai','actif','grace')
) x $$;
CREATE OR REPLACE FUNCTION public.espace_utilisateur(p_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select case
  when p_user is null then 'visiteur'
  when exists(select 1 from public.user_roles where user_id=p_user and role='admin') then 'admin'
  when exists(select 1 from public.atelier_membres where user_id=p_user) then 'atelier'
  when exists(select 1 from public.atelier_clients where user_id=p_user) then 'client'
  else coalesce((select type_compte from public.brodia_preferences where user_id=p_user),'visiteur') end
$function$
;
CREATE OR REPLACE FUNCTION public.mon_espace(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('espace',public.espace_utilisateur(p_user),'region',(select region from public.brodia_preferences where user_id=p_user),'type_compte',(select type_compte from public.brodia_preferences where user_id=p_user),'atelier',(
  select jsonb_build_object('id',a.id,'nom',a.nom,'slug',a.slug,'couleur',a.couleur,'logo',a.logo_path,'whatsapp',a.whatsapp,'role',x.role,'mode',a.mode_catalogue)
  from (select atelier_id,role::text as role,0 as o from public.atelier_membres where user_id=p_user
        union all select atelier_id,'client',1 from public.atelier_clients where user_id=p_user) x
  join public.ateliers a on a.id=x.atelier_id and a.statut='actif' order by x.o, (a.id=(select atelier_actif from public.brodia_preferences where user_id=p_user)) desc nulls last,a.id limit 1))
$function$
;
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
 insert into public.atelier_clients(atelier_id,user_id,nom,prenom,telephone,sexe,created_by,origine) values(a.id,p_user,left(nom,100),left(prenom,100),p->>'telephone',p->>'sexe',p_user,case when p->>'origine'='brodia' and a.annuaire_public and a.annuaire_verifie then 'brodia' else 'direct' end) on conflict (atelier_id,user_id) do nothing;
 perform public.brodia_profile(p_user,jsonb_build_object('action','selection','atelier',a.id));
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouveau client',prenom||' '||nom||' a rejoint votre atelier.','/atelier?tab=clients' from public.atelier_membres where atelier_id=a.id and role='gerant';
 return jsonb_build_object('id',a.id);
end $function$
;
CREATE OR REPLACE FUNCTION public.client_commander(p_user uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare c public.atelier_clients%rowtype; a public.ateliers%rowtype; b public.catalogue_items%rowtype; t public.tenues%rowtype; o public.commandes_atelier%rowtype; f uuid; note text:=left(trim(coalesce(p->>'note','')),1000);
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
 select * into b from public.catalogue_items where id=(p->>'modele')::uuid and published;
 if not found then raise exception 'Modèle indisponible'; end if;
 select * into t from public.tenues where broderie_item_id=b.id and publiee order by created_at desc limit 1;
 select id into f from public.fiches_mesures where client_id=c.id and atelier_id=c.atelier_id order by prise_le desc limit 1;
 update public.ateliers set compteur=compteur+1 where id=c.atelier_id and statut='actif' returning * into a;
 if not found then raise exception 'Atelier indisponible'; end if;
 insert into public.commandes_atelier(numero,atelier_id,client_id,fiche_mesures_id,modele,description,date_promise,broderie_item_id,tenue_id,personnalisation,decision,statut,requete_catalogue,etapes_historique)
 values(upper(left(regexp_replace(a.nom,'[^a-zA-Z0-9]','','g'),3))||'-'||lpad(a.compteur::text,greatest(4,length(a.compteur::text)),'0'),
  a.id,c.id,f,coalesce(t.type,'boubou'),b.title,current_date+14,b.id,t.id,
  jsonb_build_object('titre',b.title,'photo',coalesce(t.photo_path,b.preview_path),'tissu',left(coalesce(p->>'tissu',''),60),'couleur',p->>'couleur','fil',p->>'fil','note',note),
  'attente','nouvelle',(p->>'requete')::uuid,
  jsonb_build_array(jsonb_build_object('statut','nouvelle','date',now(),'auteur',p_user,'role','client')))
 returning * into o;
 if note<>'' then
  insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,false,'message',note);
 end if;
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouvelle commande '||o.numero,c.prenom||' '||c.nom||' : '||b.title,'/atelier?tab=commandes' from public.atelier_membres where atelier_id=a.id;
 return jsonb_build_object('numero',o.numero);
end $function$
;
CREATE OR REPLACE FUNCTION public.carnet_action(p_user uuid, p_action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare a public.ateliers%rowtype; c public.atelier_clients%rowtype; f public.fiches_mesures%rowtype; o public.commandes_atelier%rowtype;
 i public.invitations_atelier%rowtype; aid uuid; cid uuid; role_atelier text; etapes text[]:=array['recue','coupe','broderie','couture','finition','prete','livree'];
 suivant text; admin_ok boolean; result jsonb; v integer; prix integer; ac integer;
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 if p_action='liste' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'nom',x.nom,'slug',x.slug,'couleur',x.couleur,'role',x.role,'statut',x.statut)) from
 (select a.id,a.nom,a.slug,a.couleur,a.statut,m.role from public.ateliers a join public.atelier_membres m on m.atelier_id=a.id where m.user_id=p_user
 union all select a.id,a.nom,a.slug,a.couleur,a.statut,'client' from public.ateliers a join public.atelier_clients c on c.atelier_id=a.id where c.user_id=p_user and not exists(select 1 from public.atelier_membres m where m.atelier_id=a.id and m.user_id=p_user)) x),'[]'::jsonb);
 elsif p_action='creer' then
 if public.espace_utilisateur(p_user) not in ('atelier','admin') then raise exception 'Compte professionnel requis'; end if;
 if not exists(select 1 from public.brodia_regions where code=p->>'region') or length(trim(coalesce(p->>'ville','')))<2 then raise exception 'Région et ville obligatoires'; end if;
 insert into public.ateliers(nom,slug,owner_id,ville,whatsapp,region) values(trim(p->>'nom'),lower(regexp_replace(trim(p->>'nom'),'[^a-zA-Z0-9]+','-','g'))||'-'||left(gen_random_uuid()::text,8),p_user,coalesce(p->>'ville',''),coalesce(p->>'whatsapp',''),p->>'region') returning * into a;
 insert into public.atelier_membres values(a.id,p_user,'gerant',now()); return jsonb_build_object('id',a.id);
 elsif p_action='rejoindre' then
 select * into i from public.invitations_atelier where code=(p->>'code')::uuid for update;
 if not found or i.expire<now() or i.utilisations<>0 then raise exception 'Invitation expirée ou utilisée'; end if;
 select * into a from public.ateliers where id=i.atelier_id and statut='actif' for update;
 if not found then raise exception 'Atelier indisponible'; end if;
 if i.type='client' then
 update public.atelier_clients set user_id=p_user,updated_at=now() where atelier_id=a.id and id=i.client_id and user_id is null;
 if not found then raise exception 'Client déjà rattaché'; end if;
 else insert into public.atelier_membres(atelier_id,user_id,role) values(a.id,p_user,'employe'); end if;
 update public.invitations_atelier set utilisations=1 where code=i.code;
 return jsonb_build_object('id',a.id);
 elsif p_action in ('admin_liste','admin_statut') then
 select exists(select 1 from public.user_roles r where r.user_id=p_user and r.role='admin') into admin_ok;
 if not admin_ok then raise exception 'Accès réservé'; end if;
 if p_action='admin_statut' then update public.ateliers set statut=p->>'statut' where id=(p->>'atelier')::uuid; return '{}'::jsonb; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nom',a.nom,'statut',a.statut,'clients',(select count(*) from public.atelier_clients c where c.atelier_id=a.id),'encours',(select count(*) from public.commandes_atelier o where o.atelier_id=a.id and etape not in ('prete','livree')),'retard',(select count(*) from public.commandes_atelier o where o.atelier_id=a.id and etape not in ('prete','livree') and date_promise<current_date))) from public.ateliers a),'[]'::jsonb);
 end if;
 aid=(p->>'atelier')::uuid;
 select * into a from public.ateliers where id=aid and statut='actif' for update;
 if not found then raise exception 'Atelier indisponible'; end if;
 select m.role into role_atelier from public.atelier_membres m where m.atelier_id=aid and m.user_id=p_user;
 if role_atelier is null and exists(select 1 from public.atelier_clients c where c.atelier_id=aid and c.user_id=p_user) then role_atelier='client'; end if;
 if role_atelier is null then raise exception 'Accès refusé'; end if;
 if p_action='ouvrir' then
 return jsonb_build_object('atelier',jsonb_build_object('id',a.id,'nom',a.nom,'couleur',a.couleur,'slug',a.slug,'whatsapp',a.whatsapp),'role',role_atelier,
 'clients',coalesce((select jsonb_agg(to_jsonb(c)-'note') from public.atelier_clients c where c.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'mesures',coalesce((select jsonb_agg(to_jsonb(f) order by f.prise_le desc) from public.fiches_mesures f join public.atelier_clients c on c.id=f.client_id where f.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'commandes',coalesce((select jsonb_agg(case when role_atelier='employe' then to_jsonb(o)-'prix_total'-'acompte'-'reste' else to_jsonb(o) end order by o.date_promise) from public.commandes_atelier o join public.atelier_clients c on c.id=o.client_id where o.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'messages',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.commande_messages m join public.commandes_atelier o on o.id=m.commande_id join public.atelier_clients c on c.id=o.client_id where o.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb));
 elsif p_action='client' and role_atelier in ('gerant','employe') then
 insert into public.atelier_clients(atelier_id,nom,prenom,telephone,sexe,created_by) values(aid,trim(p->>'nom'),trim(p->>'prenom'),p->>'telephone',p->>'sexe',p_user) returning * into c;
 return jsonb_build_object('id',c.id);
 elsif p_action='reglages' and role_atelier='gerant' then
 update public.ateliers set nom=trim(p->>'nom'),couleur=p->>'couleur',whatsapp=p->>'whatsapp' where id=aid; return '{}'::jsonb;
 elsif p_action='inviter' and role_atelier='gerant' then
 insert into public.invitations_atelier(atelier_id,type,client_id,cree_par) values(aid,p->>'type',nullif(p->>'client','')::uuid,p_user) returning * into i;
 return jsonb_build_object('code',i.code,'expire',i.expire);
 elsif p_action in ('mesure','commande') and role_atelier in ('gerant','employe') then
 cid=(p->>'client')::uuid;
 select * into c from public.atelier_clients where atelier_id=aid and id=cid for update;
 if not found then raise exception 'Client introuvable'; end if;
 if p_action='mesure' then
 select * into f from public.fiches_mesures where requete_id=(p->>'requete')::uuid;
 if found then
 if f.atelier_id<>aid or f.client_id<>cid or f.prise_par<>p_user then raise exception 'Requête invalide'; end if;
 return jsonb_build_object('id',f.id); end if;
 if jsonb_typeof(p->'mesures')<>'object' or p->'mesures'='{}'::jsonb or exists(select 1 from jsonb_each(p->'mesures') e where jsonb_typeof(e.value)<>'number' or (e.value::text)::numeric<=0 or (e.value::text)::numeric>300) then raise exception 'Mesures invalides'; end if;
 select coalesce(max(version),0)+1 into v from public.fiches_mesures where client_id=cid and modele=p->>'modele';
 insert into public.fiches_mesures(client_id,atelier_id,modele,mesures,prise_par,version,requete_id) values(cid,aid,p->>'modele',p->'mesures',p_user,v,(p->>'requete')::uuid) returning * into f;
 return jsonb_build_object('id',f.id);
 else
 select * into f from public.fiches_mesures where atelier_id=aid and client_id=cid and id=(p->>'fiche')::uuid;
 if not found then raise exception 'Fiche introuvable'; end if;
 prix=case when role_atelier='gerant' then nullif(p->>'prix','')::integer else null end;
 ac=case when role_atelier='gerant' then coalesce((p->>'acompte')::integer,0) else 0 end;
 update public.ateliers set compteur=compteur+1 where id=aid returning * into a;
 insert into public.commandes_atelier(numero,atelier_id,client_id,fiche_mesures_id,modele,description,date_promise,prix_total,acompte,etapes_historique)
 values(upper(left(regexp_replace(a.nom,'[^a-zA-Z0-9]','','g'),3))||'-'||lpad(a.compteur::text,greatest(4,length(a.compteur::text)),'0'),aid,cid,f.id,f.modele,coalesce(p->>'description',''),(p->>'date')::date,prix,ac,jsonb_build_array(jsonb_build_object('etape','recue','date',now(),'auteur',p_user))) returning * into o;
 return jsonb_build_object('id',o.id,'numero',o.numero);
 end if;
 elsif p_action in ('avancer','message','relance') then
 select * into o from public.commandes_atelier where atelier_id=aid and id=(p->>'commande')::uuid for update;
 if not found then raise exception 'Commande introuvable'; end if;
 select * into c from public.atelier_clients where id=o.client_id and atelier_id=aid;
 if role_atelier='client' and c.user_id is distinct from p_user then raise exception 'Accès refusé'; end if;
 if p_action='avancer' and role_atelier in ('gerant','employe') then
 if o.etape is distinct from p->>'etape' then raise exception 'Commande modifiée, actualisez'; end if;
 suivant=etapes[array_position(etapes,o.etape)+1]; if suivant is null then raise exception 'Commande déjà livrée'; end if;
 update public.commandes_atelier set etape=suivant,etapes_historique=etapes_historique||jsonb_build_array(jsonb_build_object('etape',suivant,'date',now(),'auteur',p_user)) where id=o.id;
 if c.user_id is not null then insert into public.notifications(user_id,title,body,link) values(c.user_id,'Votre commande '||o.numero,'Nouvelle étape : '||suivant,'/atelier'); end if;
 return '{}'::jsonb;
 elsif p_action='message' or (p_action='relance' and role_atelier='client') then
 if p_action='relance' and (o.date_promise>current_date+1 or o.etape in ('prete','livree') or exists(select 1 from public.commande_messages where commande_id=o.id and type='relance' and created_at>now()-interval '24 hours')) then raise exception 'Relance indisponible'; end if;
 insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,role_atelier<>'client',p_action,coalesce(p->>'corps',''));
 if role_atelier='client' then
 insert into public.notifications(user_id,title,body,link) select user_id,case when p_action='relance' then 'Relance client' else 'Message client' end,o.numero||' : '||left(coalesce(p->>'corps',''),120),'/atelier' from public.atelier_membres where atelier_id=aid;
 elsif c.user_id is not null then insert into public.notifications(user_id,title,body,link) values(c.user_id,'Message de votre atelier',o.numero||' : '||left(coalesce(p->>'corps',''),120),'/atelier'); end if;
 return '{}'::jsonb;
 end if;
 end if;
 raise exception 'Action non autorisée';
end $function$
;
CREATE OR REPLACE FUNCTION public.commande_workflow(p_user uuid, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 if r<>'gerant' and (p->>'prix' is not null or p->>'acompte_recu' is not null or p->>'acompte_demande' is not null) then raise exception 'Action réservée au gérant';end if;
 perform set_config('brodia.auteur',p_user::text,true);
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
  if r='employe' and vers in ('devis','confirmee','acompte','annulee') then raise exception 'Action réservée au gérant'; end if;
 end if;
 if not ok then raise exception 'Transition non autorisée'; end if;
 if vers='annulee' and r<>'client' and length(trim(coalesce(p->>'note','')))<2 then raise exception 'Motif obligatoire'; end if;
 if vers='devis' and (p->>'prix') is null then raise exception 'Prix obligatoire'; end if;
 if o.broderie_item_id is not null and vers in ('broderie','couture','finitions','prete') and o.statut in ('confirmee','acompte','production') then
  select exists(select 1 from public.purchases pu join public.atelier_membres m on m.user_id=pu.user_id and m.role='gerant' where m.atelier_id=o.atelier_id and pu.item_id=o.broderie_item_id) into acquis;
  if not acquis then raise exception 'Broderie à acquérir'; end if;
 end if;
 update public.commandes_atelier set
  statut=vers,
  decision=case when vers='annulee' then 'refusee' when vers in ('confirmee','acompte','production') then 'acceptee' else decision end,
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
end $function$
;

create function public.brodia_saas(p_user uuid,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare act text:=p->>'action'; aid uuid:=nullif(p->>'atelier','')::uuid; admin_ok boolean; gerant boolean; o public.commandes_atelier%rowtype; facture public.brodia_factures%rowtype; montant integer; typ text; mode text; req uuid;begin
if p_user is null then raise exception 'Connexion requise';end if;
select exists(select 1 from public.user_roles where user_id=p_user and role='admin') into admin_ok;
select exists(select 1 from public.atelier_membres where user_id=p_user and atelier_id=aid and role='gerant') into gerant;
if act='admin' and admin_ok then
 return jsonb_build_object('ateliers',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select a.id,a.nom,a.region,a.ville,a.annuaire_verifie,a.annuaire_public,public.brodia_statut(a.id) statut,b.essai_fin,b.paye_fin,(select count(*) from public.atelier_clients c where c.atelier_id=a.id and c.origine='brodia') acquisition from public.ateliers a join public.brodia_abonnements b on b.atelier_id=a.id order by a.nom) x),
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
 return jsonb_build_object('abonnement',(select to_jsonb(b)||jsonb_build_object('statut',public.brodia_statut(aid)) from public.brodia_abonnements b where b.atelier_id=aid),'localisation',(select jsonb_build_object('region',a.region,'ville',a.ville,'public',a.annuaire_public,'verifie',a.annuaire_verifie) from public.ateliers a where a.id=aid),'factures',(select coalesce(jsonb_agg(to_jsonb(f) order by cree_le desc),'[]') from public.brodia_factures f where f.atelier_id=aid));
elsif act='localisation' then
 if not exists(select 1 from public.brodia_regions where code=p->>'region') or length(trim(coalesce(p->>'ville','')))<2 then raise exception 'Région et ville obligatoires';end if;
 update public.ateliers set annuaire_verifie=case when region is distinct from p->>'region' or ville is distinct from trim(p->>'ville') then false else annuaire_verifie end,region=p->>'region',ville=left(trim(p->>'ville'),100),annuaire_public=(p->>'public')::boolean where id=aid;return '{}'::jsonb;
elsif act='facture' then
 if length(trim(coalesce(p->>'reference','')))<5 then raise exception 'Référence de paiement obligatoire';end if;
 insert into public.brodia_factures(atelier_id,reference) values(aid,left(trim(p->>'reference'),100));return '{}'::jsonb;
elsif act='finance' then
 return jsonb_build_object('operations',(select coalesce(jsonb_agg(to_jsonb(x) order by date_operation desc,cree_le desc),'[]') from public.brodia_finances x where x.atelier_id=aid),
 'reste',(select coalesce(sum(greatest(0,coalesce(reste,0))),0) from public.commandes_atelier where atelier_id=aid and statut not in ('annulee','nouvelle','etude','precisions','devis')),
 'commandes',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'numero',numero,'prix_total',prix_total,'acompte',acompte,'reste',reste,'statut',statut)),'[]') from public.commandes_atelier where atelier_id=aid and prix_total is not null));
elsif act='operation' then
 montant:=(p->>'montant')::integer;typ:=p->>'type';mode:=p->>'mode';req:=(p->>'requete')::uuid;
 if montant is null or montant<=0 or montant>100000000 or mode not in ('especes','mobile','virement','autre') then raise exception 'Opération invalide';end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,0));
 if exists(select 1 from public.brodia_finances where requete=req and atelier_id=aid) then return '{}'::jsonb;end if;
 if typ in ('encaissement','remboursement') then
  select * into o from public.commandes_atelier where id=(p->>'commande')::uuid and atelier_id=aid for update;
  if not found or (typ='encaissement' and (o.statut in ('annulee','nouvelle','etude','precisions','devis') or o.prix_total is null or montant>o.prix_total-o.acompte)) or (typ='remboursement' and montant>o.acompte) then raise exception 'Montant ou commande invalide';end if;
  perform set_config('brodia.mode',mode,true);perform set_config('brodia.auteur',p_user::text,true);
  perform set_config('brodia.requete',req::text,true);
  update public.commandes_atelier set acompte=acompte+case when typ='encaissement' then montant else -montant end where id=o.id;
 else
  if typ not in ('depense','recette') or length(trim(coalesce(p->>'libelle','')))<2 then raise exception 'Libellé obligatoire';end if;
  insert into public.brodia_finances(atelier_id,type,montant,libelle,mode,auteur,requete) values(aid,typ,montant,left(trim(p->>'libelle'),200),mode,p_user,req);
 end if; return '{}'::jsonb;
end if;raise exception 'Action inconnue';end $$;
revoke all on function public.brodia_trial() from public,anon,authenticated;grant execute on function public.brodia_trial() to service_role;
revoke all on function public.brodia_statut(uuid) from public,anon,authenticated;grant execute on function public.brodia_statut(uuid) to service_role;
revoke all on function public.brodia_guard_order() from public,anon,authenticated;grant execute on function public.brodia_guard_order() to service_role;
revoke all on function public.brodia_capture_cash() from public,anon,authenticated;grant execute on function public.brodia_capture_cash() to service_role;
revoke all on function public.brodia_profile(uuid,jsonb) from public,anon,authenticated;grant execute on function public.brodia_profile(uuid,jsonb) to service_role;
revoke all on function public.brodia_directory(text) from public,anon,authenticated;grant execute on function public.brodia_directory(text) to service_role;
revoke all on function public.brodia_saas(uuid,jsonb) from public,anon,authenticated;grant execute on function public.brodia_saas(uuid,jsonb) to service_role;
revoke all on function public.espace_utilisateur(uuid) from public,anon,authenticated;grant execute on function public.espace_utilisateur(uuid) to service_role;
revoke all on function public.mon_espace(uuid) from public,anon,authenticated;grant execute on function public.mon_espace(uuid) to service_role;
revoke all on function public.atelier_rejoindre_lien(uuid,jsonb) from public,anon,authenticated;grant execute on function public.atelier_rejoindre_lien(uuid,jsonb) to service_role;
revoke all on function public.client_commander(uuid,jsonb) from public,anon,authenticated;grant execute on function public.client_commander(uuid,jsonb) to service_role;
revoke all on function public.carnet_action(uuid,text,jsonb) from public,anon,authenticated;grant execute on function public.carnet_action(uuid,text,jsonb) to service_role;
revoke all on function public.commande_workflow(uuid,jsonb) from public,anon,authenticated;grant execute on function public.commande_workflow(uuid,jsonb) to service_role;
