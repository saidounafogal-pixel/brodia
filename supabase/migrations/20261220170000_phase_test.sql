-- Phase de test : tout est gratuit pour les ateliers, avec des garde-fous par jour (heure de Niamey).
-- Pour sortir de la phase de test : update app_settings set value=jsonb_set(value,'{actif}','false') where key='phase_test';
insert into public.app_settings(key,value) values('phase_test','{"actif":true,"dst_par_jour":2,"numerisations_par_jour":2}'::jsonb)
on conflict (key) do nothing;

create or replace function public.brodia_phase_test(_user_id uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
 select case when coalesce((s.value->>'actif')::boolean,false) then jsonb_build_object('actif',true,
  'dst_par_jour',(s.value->>'dst_par_jour')::int,
  'dst_restants',greatest(0,(s.value->>'dst_par_jour')::int-(select count(*) from public.purchases p where p.user_id=_user_id and (p.created_at at time zone 'Africa/Niamey')::date=(now() at time zone 'Africa/Niamey')::date)),
  'numerisations_par_jour',(s.value->>'numerisations_par_jour')::int,
  'numerisations_restantes',greatest(0,(s.value->>'numerisations_par_jour')::int-(select count(*) from public.designs d where d.user_id=_user_id and (d.created_at at time zone 'Africa/Niamey')::date=(now() at time zone 'Africa/Niamey')::date)))
 else jsonb_build_object('actif',false) end
 from (select (select value from public.app_settings where key='phase_test') value) s $$;
revoke all on function public.brodia_phase_test(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.buy_item(_user_id uuid, _item_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare price int; pub boolean; adm boolean := public.has_role(_user_id, 'admin'); t jsonb;
begin
  if exists (select 1 from public.purchases where user_id = _user_id and item_id = _item_id) then return 'DEJA_ACHETE'; end if;
  select price_credits, published into price, pub from public.catalogue_items where id = _item_id for update;
  if not found or not pub then raise exception 'MODELE_INDISPONIBLE'; end if;
  -- L'administrateur a des crédits illimités : accès gratuit, ni débit ni vente comptée.
  if adm then
    insert into public.purchases(user_id, item_id, price_credits) values (_user_id, _item_id, 0);
    return 'OK';
  end if;
  -- Phase de test : gratuit, limité à N nouveaux modèles par jour.
  perform pg_advisory_xact_lock(hashtextextended('achat:'||_user_id,0));
  t := public.brodia_phase_test(_user_id);
  if (t->>'actif')::boolean then
    if (t->>'dst_restants')::int <= 0 then raise exception 'LIMITE_TEST'; end if;
    insert into public.purchases(user_id, item_id, price_credits) values (_user_id, _item_id, 0);
    update public.catalogue_items set sales_count = sales_count + 1 where id = _item_id;
    return 'OK';
  end if;
  update public.profiles set credits = credits - price, updated_at = now() where id = _user_id and credits >= price;
  if not found then raise exception 'CREDITS_EPUISES'; end if;
  insert into public.purchases(user_id, item_id, price_credits) values (_user_id, _item_id, price);
  insert into public.credit_ledger(user_id, delta, reason, ref) values (_user_id, -price, 'achat_catalogue', 'buy:' || _user_id || ':' || _item_id);
  update public.catalogue_items set sales_count = sales_count + 1 where id = _item_id;
  return 'OK';
end $function$;

CREATE OR REPLACE FUNCTION public.start_design(_user_id uuid, _title text, _width_mm numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d uuid; adm boolean := public.has_role(_user_id, 'admin'); t jsonb; gratuit boolean := false;
begin
  if not adm then
    perform pg_advisory_xact_lock(hashtextextended('design:'||_user_id,0));
    t := public.brodia_phase_test(_user_id);
    if (t->>'actif')::boolean then
      if (t->>'numerisations_restantes')::int <= 0 then raise exception 'LIMITE_TEST'; end if;
      gratuit := true;
    else
      update public.profiles set credits = credits - 1, updated_at = now() where id = _user_id and credits > 0;
      if not found then raise exception 'CREDITS_EPUISES'; end if;
    end if;
  end if;
  insert into public.designs(user_id, title, width_mm) values (_user_id, coalesce(nullif(_title, ''), 'Broderie'), _width_mm) returning id into d;
  if not adm and not gratuit then
    insert into public.credit_ledger(user_id, delta, reason, design_id, ref) values (_user_id, -1, 'numerisation', d, 'num:' || d);
  end if;
  return d;
end $function$;

CREATE OR REPLACE FUNCTION public.mon_espace(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('espace',public.espace_utilisateur(p_user),'region',(select region from public.brodia_preferences where user_id=p_user),'type_compte',(select type_compte from public.brodia_preferences where user_id=p_user),
  'fidele',exists(select 1 from public.atelier_clients where user_id=p_user and origine='direct'),'test',public.brodia_phase_test(p_user),'atelier',(
  select jsonb_build_object('id',a.id,'nom',a.nom,'slug',a.slug,'couleur',a.couleur,'logo',a.logo_path,'whatsapp',a.whatsapp,'role',x.role,'mode',a.mode_catalogue)
  from (select atelier_id,role::text as role,0 as o from public.atelier_membres where user_id=p_user
        union all select atelier_id,'client',1 from public.atelier_clients where user_id=p_user) x
  join public.ateliers a on a.id=x.atelier_id and a.statut='actif' order by x.o, (a.id=(select atelier_actif from public.brodia_preferences where user_id=p_user)) desc nulls last,a.id limit 1))
$function$;
