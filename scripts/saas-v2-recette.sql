-- Run on staging or in a transaction; no fixture data retained.
begin;

do $$
declare u uuid:=gen_random_uuid();v uuid:=gen_random_uuid();w uuid:=gen_random_uuid();adm uuid:=gen_random_uuid();fid uuid;a uuid;b uuid;item uuid;ord uuid;req uuid:=gen_random_uuid();j jsonb;n integer;begin
insert into auth.users(id,email) values(u,'recette-'||u||'@example.invalid'),(v,'recette-'||v||'@example.invalid'),(w,'recette-'||w||'@example.invalid'),(adm,'recette-'||adm||'@example.invalid');
insert into public.user_roles(user_id,role) values(adm,'admin') on conflict do nothing;
perform public.brodia_profile(u,'{"type":"atelier","region":"NE-8","ville":"Niamey"}');perform public.brodia_profile(v,'{"type":"atelier","region":"NE-4","ville":"Maradi"}');perform public.brodia_profile(w,'{"type":"client","region":"NE-8","ville":"Niamey"}');
a:=(public.carnet_action(u,'creer','{"nom":"Test A","ville":"Niamey","region":"NE-8","whatsapp":"+22790000000"}')->>'id')::uuid;
b:=(public.carnet_action(v,'creer','{"nom":"Test B","ville":"Maradi","region":"NE-4","whatsapp":"+22790000001"}')->>'id')::uuid;
update public.ateliers set annuaire_public=true,annuaire_verifie=true where id in(a,b);
if not exists(select 1 from jsonb_array_elements(public.brodia_directory('NE-8')) x where x->>'id'=a::text) or exists(select 1 from jsonb_array_elements(public.brodia_directory('NE-8')) x where x->>'id'=b::text) then raise exception 'Filtre régional';end if;
perform public.atelier_rejoindre_lien(w,jsonb_build_object('slug',(select slug from public.ateliers where id=a),'nom','Test','prenom','Client','telephone','+22790000002','sexe','homme','origine','brodia'));
perform public.atelier_rejoindre_lien(w,jsonb_build_object('slug',(select slug from public.ateliers where id=b),'nom','Test','prenom','Client','telephone','+22790000002','sexe','homme'));
if (public.mon_espace(w)->'atelier'->>'id')<>b::text then raise exception 'Atelier actif';end if;
select id into item from public.catalogue_items where published limit 1;
if item is null then raise exception 'Catalogue vide';end if;
j:=jsonb_build_object('modele',item,'atelier',a,'requete',req,'tissu','coton','couleur','#ffffff','fil','#000000','note','test');
perform public.client_commander(w,j);perform public.client_commander(w,j);
select count(*) into n from public.commandes_atelier where requete_catalogue=req;
if n<>1 then raise exception 'Doublon';end if;
select id into ord from public.commandes_atelier where requete_catalogue=req and statut='nouvelle' and atelier_id=a;
if ord is null then raise exception 'Statut/atelier';end if;
perform public.commande_workflow(u,jsonb_build_object('commande',ord,'atelier',a,'vers','confirmee','prix',20000));
j:=jsonb_build_object('action','operation','atelier',a,'commande',ord,'type','encaissement','mode','mobile','montant',5000,'requete',gen_random_uuid());
perform public.brodia_saas(u,j);perform public.brodia_saas(u,j);
perform public.brodia_saas(u,jsonb_build_object('action','operation','atelier',a,'commande',ord,'type','remboursement','mode','especes','montant',2000,'requete',gen_random_uuid()));
if (select acompte from public.commandes_atelier where id=ord)<>3000 then raise exception 'Acompte';end if;
if (select count(*) from public.brodia_finances where commande_id=ord)<>2 then raise exception 'Journal';end if;
begin perform public.brodia_saas(v,jsonb_build_object('action','finance','atelier',a));raise exception 'TEST ECHEC';exception when others then if sqlerrm<>'Accès réservé au gérant' then raise;end if;end;
perform public.brodia_saas(u,jsonb_build_object('action','facture','atelier',a,'reference','test-'||gen_random_uuid()));
select id into fid from public.brodia_factures where atelier_id=a;
begin perform public.brodia_saas(v,jsonb_build_object('action','valider_facture','facture',fid,'valider',true));raise exception 'TEST ECHEC';exception when others then if sqlerrm<>'Accès réservé au gérant' then raise;end if;end;
perform public.brodia_saas(adm,jsonb_build_object('action','valider_facture','facture',fid,'valider',true));
if public.brodia_statut(a)<>'actif' then raise exception 'Abonnement';end if;
update public.brodia_abonnements set paye_fin=null,essai_fin=now()-interval '10 days' where atelier_id=a;
begin perform public.client_commander(w,j||jsonb_build_object('modele',item,'requete',gen_random_uuid()));raise exception 'TEST ECHEC';exception when others then if sqlerrm<>'Abonnement expiré' then raise;end if;end;
end $$;
select 'OK: regional, multi-atelier, demande unique, finance, isolation, expiration' as resultat;
rollback;
