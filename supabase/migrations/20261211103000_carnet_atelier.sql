-- Carnet d'atelier : accès exclusivement via le serveur authentifié.
-- Ne pas appliquer en production avant les tests d'isolation et la validation.
create table if not exists public.ateliers (
 id uuid primary key default gen_random_uuid(), nom text not null check(length(nom) between 2 and 100),
 slug text not null unique, logo_path text, couleur text not null default '#e8bc69' check(couleur ~ '^#[0-9a-fA-F]{6}$'),
 ville text not null default '', pays text not null default 'NE', whatsapp text not null default '', adresse text not null default '',
 owner_id uuid not null references auth.users(id), statut text not null default 'actif' check(statut in ('actif','suspendu')),
 compteur bigint not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.atelier_membres (
 atelier_id uuid not null references public.ateliers(id), user_id uuid not null references auth.users(id),
 role text not null check(role in ('gerant','employe')), created_at timestamptz not null default now(), primary key(atelier_id,user_id)
);
create table if not exists public.atelier_clients (
 id uuid primary key default gen_random_uuid(), atelier_id uuid not null references public.ateliers(id),
 user_id uuid references auth.users(id), nom text not null, prenom text not null, telephone text not null,
 sexe text not null check(sexe in ('homme','femme')), note text not null default '', created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(atelier_id,id),
 unique(atelier_id,user_id)
);
create table if not exists public.fiches_mesures (
 id uuid primary key default gen_random_uuid(), client_id uuid not null, atelier_id uuid not null,
 modele text not null check(modele in ('boubou','grand_boubou','caftan','chemise_pantalon','tenue_femme','jupe_pagne','robe','libre')),
 mesures jsonb not null check(jsonb_typeof(mesures)='object'), unite text not null default 'cm' check(unite='cm'),
 prise_par uuid not null references auth.users(id), prise_le timestamptz not null default now(), version integer not null check(version>0),
 requete_id uuid not null unique, unique(client_id,modele,version), unique(atelier_id,client_id,id),
 foreign key(atelier_id,client_id) references public.atelier_clients(atelier_id,id)
);
create table if not exists public.commandes_atelier (
 id uuid primary key default gen_random_uuid(), numero text not null, atelier_id uuid not null, client_id uuid not null,
 fiche_mesures_id uuid not null, modele text not null, description text not null default '', photo_modele_path text,
 tissu_fourni boolean not null default false, prix_total integer check(prix_total>=0), acompte integer not null default 0 check(acompte>=0),
 reste integer generated always as (prix_total-acompte) stored, date_promise date not null,
 etape text not null default 'recue' check(etape in ('recue','coupe','broderie','couture','finition','prete','livree')),
 etapes_historique jsonb not null default '[]', broderie_item_id uuid, created_at timestamptz not null default now(),
 check((prix_total is null and acompte=0) or (prix_total is not null and acompte<=prix_total)),
 unique(atelier_id,numero), foreign key(atelier_id,client_id,fiche_mesures_id) references public.fiches_mesures(atelier_id,client_id,id)
);
create table if not exists public.commande_messages (
 id uuid primary key default gen_random_uuid(), commande_id uuid not null references public.commandes_atelier(id),
 auteur_id uuid not null references auth.users(id), de_atelier boolean not null, type text not null check(type in ('message','relance')),
 corps text not null check(length(corps)<=1000), created_at timestamptz not null default now()
);
create table if not exists public.invitations_atelier (
 code uuid primary key default gen_random_uuid(), atelier_id uuid not null references public.ateliers(id),
 type text not null check(type in ('client','employe')), client_id uuid, cree_par uuid not null references auth.users(id),
 expire timestamptz not null default now()+interval '24 hours', utilisations integer not null default 0 check(utilisations between 0 and 1),
 foreign key(atelier_id,client_id) references public.atelier_clients(atelier_id,id),
 check((type='client')=(client_id is not null))
);
create index if not exists atelier_membres_uid on public.atelier_membres(user_id);
create index if not exists atelier_clients_uid on public.atelier_clients(user_id);
create index if not exists atelier_clients_atelier on public.atelier_clients(atelier_id);
create index if not exists commandes_atelier_date on public.commandes_atelier(atelier_id,date_promise);
create index if not exists commande_messages_date on public.commande_messages(commande_id,created_at);
-- Aucune lecture brute, même par un employé : la projection serveur masque l'argent.
do $$ declare t text; begin
 foreach t in array array['ateliers','atelier_membres','atelier_clients','fiches_mesures','commandes_atelier','commande_messages','invitations_atelier'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select, insert, update, delete on public.%I to service_role',t);
 end loop;
end $$;
-- Aucun SECURITY DEFINER : seule la clé de service du serveur peut invoquer cette fonction.
create or replace function public.carnet_action(p_user uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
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
 insert into public.ateliers(nom,slug,owner_id,ville,whatsapp) values(trim(p->>'nom'),lower(regexp_replace(trim(p->>'nom'),'[^a-zA-Z0-9]+','-','g'))||'-'||left(gen_random_uuid()::text,8),p_user,coalesce(p->>'ville',''),coalesce(p->>'whatsapp','')) returning * into a;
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
end $$;
revoke all on function public.carnet_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.carnet_action(uuid,text,jsonb) to service_role;

create or replace function public.carnet_invitation(p_slug text,p_code uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('nom',a.nom,'couleur',a.couleur,'slug',a.slug,'type',i.type)
 from public.invitations_atelier i join public.ateliers a on a.id=i.atelier_id
 where i.code=p_code and a.slug=p_slug and a.statut='actif' and i.expire>now() and i.utilisations=0
$$;
revoke all on function public.carnet_invitation(text,uuid) from public,anon,authenticated;
grant execute on function public.carnet_invitation(text,uuid) to service_role;
