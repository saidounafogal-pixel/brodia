-- Structure SaaS : lien unique par atelier, commande client depuis le catalogue global, identité visuelle de l'atelier.

-- Une commande client peut arriver avant la prise de mesures.
alter table public.commandes_atelier alter column fiche_mesures_id drop not null;

-- Espace de l'utilisateur et son atelier (couleurs, logo) en un seul appel.
create or replace function public.mon_espace(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('espace',public.espace_utilisateur(p_user),'atelier',(
  select jsonb_build_object('id',a.id,'nom',a.nom,'slug',a.slug,'couleur',a.couleur,'logo',a.logo_path,'whatsapp',a.whatsapp,'role',x.role,'mode',a.mode_catalogue)
  from (select atelier_id,role::text as role,0 as o from public.atelier_membres where user_id=p_user
        union all select atelier_id,'client',1 from public.atelier_clients where user_id=p_user) x
  join public.ateliers a on a.id=x.atelier_id and a.statut='actif' order by x.o limit 1))
$$;
revoke all on function public.mon_espace(uuid) from public,anon,authenticated;
grant execute on function public.mon_espace(uuid) to service_role;

-- Informations publiques d'un atelier pour sa page d'accueil (aucune donnée personnelle).
create or replace function public.atelier_public(p_slug text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('nom',nom,'couleur',couleur,'logo',logo_path,'ville',ville) from public.ateliers where slug=p_slug and statut='actif'
$$;
revoke all on function public.atelier_public(text) from public,anon,authenticated;
grant execute on function public.atelier_public(text) to service_role;

-- Le client rejoint l'atelier par son lien : une nouvelle fiche client est créée, jamais de rattachement par téléphone.
create or replace function public.atelier_rejoindre_lien(p_user uuid,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.ateliers%rowtype; nom text:=trim(coalesce(p->>'nom','')); prenom text:=trim(coalesce(p->>'prenom',''));
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into a from public.ateliers where slug=p->>'slug' and statut='actif';
 if not found then raise exception 'Atelier introuvable'; end if;
 if exists(select 1 from public.atelier_membres where atelier_id=a.id and user_id=p_user)
  or exists(select 1 from public.atelier_clients where atelier_id=a.id and user_id=p_user) then
  return jsonb_build_object('id',a.id,'deja',true);
 end if;
 if exists(select 1 from public.atelier_clients where user_id=p_user) then raise exception 'Compte déjà rattaché à un autre atelier'; end if;
 if exists(select 1 from public.atelier_membres where user_id=p_user) then raise exception 'Compte atelier'; end if;
 if length(nom)<1 or length(prenom)<1 or coalesce(p->>'telephone','')!~'^\+?[0-9]{7,15}$' or p->>'sexe' not in ('homme','femme') then raise exception 'Informations incomplètes'; end if;
 insert into public.atelier_clients(atelier_id,user_id,nom,prenom,telephone,sexe,created_by) values(a.id,p_user,left(nom,100),left(prenom,100),p->>'telephone',p->>'sexe',p_user);
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouveau client',prenom||' '||nom||' a rejoint votre atelier.','/atelier?tab=clients' from public.atelier_membres where atelier_id=a.id and role='gerant';
 return jsonb_build_object('id',a.id);
end $$;
revoke all on function public.atelier_rejoindre_lien(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.atelier_rejoindre_lien(uuid,jsonb) to service_role;

-- Commande d'un client depuis le catalogue global, sans offre préalable de l'atelier.
create or replace function public.client_commander(p_user uuid,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.atelier_clients%rowtype; a public.ateliers%rowtype; b public.catalogue_items%rowtype; t public.tenues%rowtype; o public.commandes_atelier%rowtype; f uuid; note text:=left(trim(coalesce(p->>'note','')),1000);
begin
 if p_user is null then raise exception 'Connexion requise'; end if;
 select * into c from public.atelier_clients where user_id=p_user order by created_at limit 1;
 if not found then raise exception 'Inscription à l''atelier nécessaire'; end if;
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
 insert into public.commandes_atelier(numero,atelier_id,client_id,fiche_mesures_id,modele,description,date_promise,broderie_item_id,tenue_id,personnalisation,decision,requete_catalogue,etapes_historique)
 values(upper(left(regexp_replace(a.nom,'[^a-zA-Z0-9]','','g'),3))||'-'||lpad(a.compteur::text,greatest(4,length(a.compteur::text)),'0'),
  a.id,c.id,f,coalesce(t.type,'boubou'),b.title,current_date+14,b.id,t.id,
  jsonb_build_object('titre',b.title,'photo',coalesce(t.photo_path,b.preview_path),'tissu',left(coalesce(p->>'tissu',''),60),'couleur',p->>'couleur','fil',p->>'fil','note',note),
  'attente',(p->>'requete')::uuid,
  jsonb_build_array(jsonb_build_object('statut','nouvelle','date',now(),'auteur',p_user,'role','client')))
 returning * into o;
 if note<>'' then
  insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,false,'message',note);
 end if;
 insert into public.notifications(user_id,title,body,link)
  select user_id,'Nouvelle commande '||o.numero,c.prenom||' '||c.nom||' : '||b.title,'/atelier?tab=commandes' from public.atelier_membres where atelier_id=a.id;
 return jsonb_build_object('numero',o.numero);
end $$;
revoke all on function public.client_commander(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.client_commander(uuid,jsonb) to service_role;

-- Une nouvelle fiche de mesures est rattachée aux commandes du client qui n'ont pas encore démarré.
create or replace function public.commande_lier_fiche() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.commandes_atelier set fiche_mesures_id=new.id
 where client_id=new.client_id and atelier_id=new.atelier_id and (fiche_mesures_id is null or statut in ('nouvelle','etude','precisions','devis','confirmee','acompte'));
 return new;
end $$;
drop trigger if exists commande_lier_fiche on public.fiches_mesures;
create trigger commande_lier_fiche after insert on public.fiches_mesures for each row execute function public.commande_lier_fiche();
