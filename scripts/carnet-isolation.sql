-- Exécuter dans une transaction annulée après la migration, sur environnement de test.

do $test$
declare u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();u3 uuid:=gen_random_uuid();u4 uuid:=gen_random_uuid();a1 uuid;a2 uuid;c1 uuid;c2 uuid;f1 uuid;o1 uuid;invite uuid;res jsonb;denied boolean;
begin
 insert into auth.users(id,email) values(u1,u1||'@test.invalid'),(u2,u2||'@test.invalid'),(u3,u3||'@test.invalid'),(u4,u4||'@test.invalid');
 a1=(public.carnet_action(u1,'creer','{"nom":"Test A"}')->>'id')::uuid;
 a2=(public.carnet_action(u2,'creer','{"nom":"Test B"}')->>'id')::uuid;
 c1=(public.carnet_action(u1,'client',jsonb_build_object('atelier',a1,'nom','Test','prenom','Un','telephone','22790000000','sexe','homme'))->>'id')::uuid;
 c2=(public.carnet_action(u2,'client',jsonb_build_object('atelier',a2,'nom','Test','prenom','Deux','telephone','22790000000','sexe','homme'))->>'id')::uuid;
 f1=(public.carnet_action(u1,'mesure',jsonb_build_object('atelier',a1,'client',c1,'requete',gen_random_uuid(),'modele','boubou','mesures','{"cou":40}'::jsonb))->>'id')::uuid;
 o1=(public.carnet_action(u1,'commande',jsonb_build_object('atelier',a1,'client',c1,'fiche',f1,'date',current_date,'prix',20000,'acompte',10000))->>'id')::uuid;
 invite=(public.carnet_action(u1,'inviter',jsonb_build_object('atelier',a1,'type','client','client',c1))->>'code')::uuid;
 perform public.carnet_action(u3,'rejoindre',jsonb_build_object('code',invite));
 invite=(public.carnet_action(u2,'inviter',jsonb_build_object('atelier',a2,'type','client','client',c2))->>'code')::uuid;
 perform public.carnet_action(u3,'rejoindre',jsonb_build_object('code',invite));
 invite=(public.carnet_action(u1,'inviter',jsonb_build_object('atelier',a1,'type','employe'))->>'code')::uuid;
 perform public.carnet_action(u4,'rejoindre',jsonb_build_object('code',invite));
 res=public.carnet_action(u4,'ouvrir',jsonb_build_object('atelier',a1));
 if (res->'commandes'->0) ? 'prix_total' then raise exception 'Fuite financière'; end if;
 denied=false;begin perform public.carnet_action(u4,'ouvrir',jsonb_build_object('atelier',a2));exception when others then denied=true;end;
 if not denied then raise exception 'Fuite inter atelier';end if;
 res=public.carnet_action(u3,'ouvrir',jsonb_build_object('atelier',a2));
 if jsonb_array_length(res->'commandes')<>0 then raise exception 'Fuite de commandes';end if;
 denied=false;begin perform public.carnet_action(u3,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','recue'));exception when others then denied=true;end;
 if not denied then raise exception 'Client peut changer étape';end if;
 perform public.carnet_action(u4,'avancer',jsonb_build_object('atelier',a1,'commande',o1,'etape','recue'));
 if not exists(select 1 from public.notifications where user_id=u3 and link='/atelier') then raise exception 'Notification absente';end if;
 if has_table_privilege('authenticated','public.atelier_clients','select') or has_function_privilege('authenticated','public.carnet_action(uuid,text,jsonb)','execute') then raise exception 'Accès brut';end if;
end $test$;
