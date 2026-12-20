-- Notification atelier : ouvre directement la commande et signale si les mesures manquent.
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
  select user_id,'Nouvelle commande '||o.numero,c.prenom||' '||c.nom||' : '||b.title||case when f is null then ' · mesures à prendre' else '' end,'/atelier?tab=commandes&o='||o.id from public.atelier_membres where atelier_id=a.id;
 return jsonb_build_object('numero',o.numero);
end $function$;
