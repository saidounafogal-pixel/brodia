-- Après migrations dans une transaction annulée.

do $test$
declare u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();u3 uuid:=gen_random_uuid(); a1 uuid;c1 uuid;t1 uuid;b1 uuid;f1 uuid;o1 uuid;inv uuid; req uuid:=gen_random_uuid();res jsonb;denied boolean;
begin
 insert into auth.users(id,email) values(u1,u1||'@test.invalid'),(u2,u2||'@test.invalid'),(u3,u3||'@test.invalid');
 select id into b1 from public.catalogue_items where published limit 1;
 if b1 is null then raise exception 'Aucune broderie publiée pour le test';end if;
 a1=(public.carnet_action(u1,'creer','{"nom":"Atelier Test"}')->>'id')::uuid;
 c1=(public.carnet_action(u1,'client',jsonb_build_object('atelier',a1,'nom','Test','prenom','Client','telephone','22790000000','sexe','homme'))->>'id')::uuid;
 inv=(public.carnet_action(u1,'inviter',jsonb_build_object('atelier',a1,'type','client','client',c1))->>'code')::uuid;
 perform public.carnet_action(u2,'rejoindre',jsonb_build_object('code',inv));
 insert into public.tenues(titre,type,sexe,description,photo_path,broderie_item_id,mesures_requises,publiee) values('Tenue de test','boubou','homme','Test','https://example.invalid/test.webp',b1,array['cou','poitrine'],true) returning id into t1;
 perform public.tenue_action(u1,'offre',jsonb_build_object('atelier',a1,'tenue',t1,'prix',20000,'delai',7,'actif',true));
 res=public.tenue_action(u2,'eligibilite',jsonb_build_object('tenue',t1));
 if (res->0->>'mesures')::boolean is distinct from false then raise exception 'Éligibilité incorrecte';end if;
 denied=false;begin perform public.tenue_action(u2,'commander',jsonb_build_object('atelier',a1,'tenue',t1,'requete',req,'tissu','Coton','couleur','#18334e','fil','#d8b36a','note','Test'));exception when others then denied=true;end;
 if not denied then raise exception 'Commande sans mesures autorisée';end if;
 f1=(public.carnet_action(u1,'mesure',jsonb_build_object('atelier',a1,'client',c1,'modele','boubou','requete',gen_random_uuid(),'mesures','{"cou":40,"poitrine":100}'::jsonb))->>'id')::uuid;
 res=public.tenue_action(u2,'eligibilite',jsonb_build_object('tenue',t1));
 if (res->0->>'mesures')::boolean is distinct from true then raise exception 'Mesures non reconnues';end if;
 res=public.tenue_action(u2,'commander',jsonb_build_object('atelier',a1,'tenue',t1,'requete',req,'tissu','Coton','couleur','#18334e','fil','#d8b36a','note','Test'));
 perform public.tenue_action(u2,'commander',jsonb_build_object('atelier',a1,'tenue',t1,'requete',req,'tissu','Coton','couleur','#18334e','fil','#d8b36a','note','Test'));
 select id into o1 from public.commandes_atelier where requete_catalogue=req;
 if (select count(*) from public.commandes_atelier where requete_catalogue=req)<>1 then raise exception 'Doublon';end if;
 if not exists(select 1 from public.commandes_atelier where id=o1 and prix_total=20000 and fiche_mesures_id=f1 and decision='attente') then raise exception 'Commande incorrecte';end if;
 denied=false;begin perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','recue'));exception when others then denied=true;end;
 if not denied then raise exception 'Production sans acceptation';end if;
 denied=false;begin perform public.tenue_action(u1,'decider',jsonb_build_object('atelier',a1,'commande',o1,'decision','acceptee'));exception when others then denied=true;end;
 if not denied then raise exception 'Acceptation sans achat';end if;
 denied=false;begin perform public.tenue_action(u3,'photo_lire',jsonb_build_object('atelier',a1,'commande',o1));exception when others then denied=true;end;
 if not denied then raise exception 'Photo exposée';end if;
 -- Achat fictif en transaction annulée, sans appel au débit de crédits.
 insert into public.purchases(user_id,item_id,price_credits) values(u1,b1,0);
 perform public.tenue_action(u1,'decider',jsonb_build_object('atelier',a1,'commande',o1,'decision','acceptee'));
 if not exists(select 1 from public.commandes_atelier where id=o1 and decision='acceptee') then raise exception 'Acceptation non enregistrée';end if;
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','recue'));
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','coupe'));
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','broderie'));
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','couture'));
 if not exists(select 1 from public.commandes_atelier where id=o1 and etape='finition') then raise exception 'Finition non enregistrée';end if;
 perform public.tenue_action(u1,'photo_autoriser',jsonb_build_object('atelier',a1,'commande',o1));
 -- Vérifie uniquement la métadonnée de photo : aucun objet n'est écrit dans Storage.
 perform public.tenue_action(u1,'photo_joindre',jsonb_build_object('atelier',a1,'commande',o1,'path',a1::text||'/'||o1::text||'/test.webp'));
 res=public.tenue_action(u2,'photo_lire',jsonb_build_object('atelier',a1,'commande',o1));
 if res->>'path' is distinct from a1::text||'/'||o1::text||'/test.webp' then raise exception 'Photo client indisponible';end if;
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','finition'));
 if not exists(select 1 from public.commandes_atelier where id=o1 and etape='prete') then raise exception 'Commande prête non enregistrée';end if;
 perform public.carnet_action(u1,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','prete'));
 if not exists(select 1 from public.commandes_atelier where id=o1 and etape='livree') then raise exception 'Livraison non enregistrée';end if;
 if (select count(*) from public.notifications where user_id=u2 and link='/atelier')<7 then raise exception 'Notifications incomplètes';end if;
 if exists(select 1 from storage.buckets where id='ateliers' and public) then raise exception 'Bucket public';end if;
 -- Deuxième demande, refusée.
 req=gen_random_uuid();
 perform public.tenue_action(u2,'commander',jsonb_build_object('atelier',a1,'tenue',t1,'requete',req,'tissu','Coton','couleur','#18334e','fil','#d8b36a','note','Test refus'));
 select id into o1 from public.commandes_atelier where requete_catalogue=req;
 perform public.tenue_action(u1,'decider',jsonb_build_object('atelier',a1,'commande',o1,'decision','refusee','motif','Test'));
 if not exists(select 1 from public.notifications where user_id=u2 and link='/atelier') then raise exception 'Notification absente';end if;
 if has_table_privilege('authenticated','public.tenues','select') or has_function_privilege('authenticated','public.tenue_action(uuid,text,jsonb)','execute') then raise exception 'Accès brut';end if;
end $test$;
