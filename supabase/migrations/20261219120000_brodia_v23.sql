-- BrodIA 2.3 : fiche client centrale, mesures configurables, messagerie client, localisation, feuille de route en 3 étapes.
alter table public.ateliers
  add column if not exists latitude double precision check (latitude between -90 and 90),
  add column if not exists longitude double precision check (longitude between -180 and 180),
  add column if not exists mesures_config jsonb not null default '{}'::jsonb check (jsonb_typeof(mesures_config)='object');
-- Messages rattachés au client (fil atelier <-> client), en plus des messages d'une commande.
alter table public.commande_messages alter column commande_id drop not null;
alter table public.commande_messages add column if not exists client_id uuid references public.atelier_clients(id) on delete cascade;
alter table public.commande_messages drop constraint if exists commande_messages_cible_check;
alter table public.commande_messages add constraint commande_messages_cible_check check (commande_id is not null or client_id is not null);
alter table public.commande_messages drop constraint if exists commande_messages_type_check;
alter table public.commande_messages add constraint commande_messages_type_check check (type in ('message','relance','localisation'));
create index if not exists commande_messages_client_idx on public.commande_messages(client_id) where client_id is not null;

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
 return jsonb_build_object('atelier',jsonb_build_object('id',a.id,'nom',a.nom,'couleur',a.couleur,'slug',a.slug,'whatsapp',a.whatsapp,'logo_path',a.logo_path,'adresse',a.adresse,'ville',a.ville,'horaires',a.horaires,'latitude',a.latitude,'longitude',a.longitude,'mesures_config',a.mesures_config),'role',role_atelier,
 'clients',coalesce((select jsonb_agg(to_jsonb(c)-'note') from public.atelier_clients c where c.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'mesures',coalesce((select jsonb_agg(to_jsonb(f) order by f.prise_le desc) from public.fiches_mesures f join public.atelier_clients c on c.id=f.client_id where f.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'commandes',coalesce((select jsonb_agg(case when role_atelier='employe' then to_jsonb(o)-'prix_total'-'acompte'-'reste' else to_jsonb(o) end order by o.date_promise) from public.commandes_atelier o join public.atelier_clients c on c.id=o.client_id where o.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb),
 'messages',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('client_id',c.id) order by m.created_at) from public.commande_messages m left join public.commandes_atelier o on o.id=m.commande_id join public.atelier_clients c on c.id=coalesce(m.client_id,o.client_id) where c.atelier_id=aid and (role_atelier<>'client' or c.user_id=p_user)),'[]'::jsonb));
 elsif p_action='client' and role_atelier in ('gerant','employe') then
 insert into public.atelier_clients(atelier_id,nom,prenom,telephone,sexe,created_by) values(aid,trim(p->>'nom'),trim(p->>'prenom'),p->>'telephone',p->>'sexe',p_user) returning * into c;
 return jsonb_build_object('id',c.id);
 elsif p_action='reglages' and role_atelier='gerant' then
 update public.ateliers set nom=trim(p->>'nom'),couleur=p->>'couleur',whatsapp=p->>'whatsapp' where id=aid; return '{}'::jsonb;
 elsif p_action='inviter' and role_atelier='gerant' then
 insert into public.invitations_atelier(atelier_id,type,client_id,cree_par) values(aid,p->>'type',nullif(p->>'client','')::uuid,p_user) returning * into i;
 return jsonb_build_object('code',i.code,'expire',i.expire);
 elsif p_action='mesures_config' and role_atelier='gerant' then
 if jsonb_typeof(p->'config')<>'object' or jsonb_typeof(coalesce(p->'config'->'masquees','[]'))<>'array' or jsonb_typeof(coalesce(p->'config'->'perso','[]'))<>'array' or jsonb_array_length(coalesce(p->'config'->'perso','[]'))>30 then raise exception 'Configuration invalide'; end if;
 update public.ateliers set mesures_config=jsonb_build_object('masquees',coalesce(p->'config'->'masquees','[]'),'perso',coalesce(p->'config'->'perso','[]')) where id=aid; return '{}'::jsonb;
 elsif p_action='localisation_atelier' and role_atelier='gerant' then
 if (p->>'latitude')::double precision not between -90 and 90 or (p->>'longitude')::double precision not between -180 and 180 then raise exception 'Position invalide'; end if;
 update public.ateliers set latitude=(p->>'latitude')::double precision,longitude=(p->>'longitude')::double precision,adresse=left(trim(coalesce(p->>'adresse',adresse)),200) where id=aid; return '{}'::jsonb;
 elsif p_action='mesure_supprimer' and role_atelier in ('gerant','employe') then
 select * into f from public.fiches_mesures where atelier_id=aid and id=(p->>'fiche')::uuid;
 if not found then raise exception 'Fiche introuvable'; end if;
 if exists(select 1 from public.commandes_atelier where fiche_mesures_id=f.id) then raise exception 'Fiche utilisée par une commande'; end if;
 delete from public.fiches_mesures where id=f.id; return '{}'::jsonb;
 elsif p_action='message_client' then
 select * into c from public.atelier_clients where atelier_id=aid and id=(p->>'client')::uuid;
 if not found or (role_atelier='client' and c.user_id is distinct from p_user) then raise exception 'Accès refusé'; end if;
 if coalesce(p->>'type','message')='localisation' then
 if role_atelier='client' or a.latitude is null then raise exception 'Localisation indisponible'; end if;
 insert into public.commande_messages(client_id,auteur_id,de_atelier,type,corps) values(c.id,p_user,true,'localisation',jsonb_build_object('lat',a.latitude,'lng',a.longitude,'adresse',a.adresse,'ville',a.ville,'nom',a.nom,'note',left(coalesce(p->>'corps',''),300))::text);
 else
 if length(trim(coalesce(p->>'corps','')))<1 then raise exception 'Message vide'; end if;
 insert into public.commande_messages(client_id,auteur_id,de_atelier,type,corps) values(c.id,p_user,role_atelier<>'client','message',left(trim(p->>'corps'),1000));
 end if;
 if role_atelier='client' then
 insert into public.notifications(user_id,title,body,link) select user_id,'Message de '||c.prenom||' '||c.nom,left(coalesce(p->>'corps',''),120),'/atelier?tab=clients&c='||c.id from public.atelier_membres where atelier_id=aid;
 elsif c.user_id is not null then
 insert into public.notifications(user_id,title,body,link) values(c.user_id,'Message de '||a.nom,case when p->>'type'='localisation' then 'L''atelier vous a envoyé sa localisation.' else left(coalesce(p->>'corps',''),120) end,'/atelier?tab=atelier');
 end if;
 return '{}'::jsonb;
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
end $function$;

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
   when 'nouvelle' then vers in ('etude','precisions','devis','confirmee','acompte','production','annulee')
   when 'etude' then vers in ('precisions','devis','confirmee','acompte','production','annulee')
   when 'precisions' then vers in ('etude','devis','confirmee','production','annulee')
   when 'devis' then vers in ('etude','annulee')
   when 'confirmee' then vers in ('acompte','production','broderie','annulee')
   when 'acompte' then vers in ('confirmee','production','annulee')
   when 'production' then vers in ('broderie','couture','prete','annulee')
   when 'broderie' then vers in ('couture','prete','annulee')
   when 'couture' then vers in ('finitions','prete','annulee')
   when 'finitions' then vers in ('prete')
   when 'prete' then vers in ('livree')
   else false end;
  if r='employe' and (vers in ('devis','confirmee','acompte','annulee') or (vers='production' and o.statut in ('nouvelle','etude','precisions'))) then raise exception 'Action réservée au gérant'; end if;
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
 if nullif(trim(coalesce(p->>'note','')),'') is not null and vers in ('precisions','devis','annulee','production','prete','livree') then
  insert into public.commande_messages(commande_id,auteur_id,de_atelier,type,corps) values(o.id,p_user,r<>'client','message',trim(p->>'note'));
 end if;
 if r='client' then
  insert into public.notifications(user_id,title,body,link) select user_id,'Commande '||o.numero,(lib->>vers),'/atelier' from public.atelier_membres where atelier_id=o.atelier_id and role='gerant';
 elsif c.user_id is not null then
  insert into public.notifications(user_id,title,body,link) values(c.user_id,'Commande '||o.numero,(lib->>vers)||case when vers='devis' then ' : '||(p->>'prix')||' FCFA, à valider.' when vers='precisions' then ' : '||coalesce(p->>'note','') else '' end,'/atelier');
 end if;
 return jsonb_build_object('statut',vers);
end $function$;

revoke all on function public.carnet_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.carnet_action(uuid,text,jsonb) to service_role;
revoke all on function public.commande_workflow(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.commande_workflow(uuid,jsonb) to service_role;

-- Une nouvelle fiche ne remplace les mesures d'une commande pas encore en confection que pour la même tenue.
create or replace function public.commande_lier_fiche() returns trigger language plpgsql set search_path to '' as $function$
begin
 update public.commandes_atelier set fiche_mesures_id=new.id
 where client_id=new.client_id and atelier_id=new.atelier_id
  and (fiche_mesures_id is null or (statut in ('nouvelle','etude','precisions','devis','confirmee','acompte') and modele=new.modele));
 return new;
end $function$;
