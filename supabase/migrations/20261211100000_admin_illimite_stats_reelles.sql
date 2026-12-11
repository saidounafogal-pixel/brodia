-- Administrateur illimité au catalogue ; statistiques sans les comptes admin ; coût IA réel (cost_usd).
CREATE OR REPLACE FUNCTION public.admin_stats_base(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t0 timestamptz := now() - make_interval(days => p_days);
  tp timestamptz := now() - make_interval(days => 2 * p_days);
  pin numeric; pout numeric; taux numeric; r jsonb;
  -- Les comptes administrateurs (tests du fondateur) sont exclus des chiffres commerciaux.
  adm uuid[] := array(select user_id from public.user_roles where role = 'admin');
begin
  select coalesce((select (value #>> '{}')::numeric from app_settings where key='prix_ia_entree_usd_mtok'), 3),
         coalesce((select (value #>> '{}')::numeric from app_settings where key='prix_ia_sortie_usd_mtok'), 15),
         coalesce((select (value #>> '{}')::numeric from app_settings where key='taux_usd_xof'), 600)
    into pin, pout, taux;

  r := jsonb_build_object(
    'periode', p_days,
    'argent', (select jsonb_build_object(
        'revenus', coalesce(sum(amount_xof) filter (where created_at >= t0), 0),
        'revenus_prec', coalesce(sum(amount_xof) filter (where created_at >= tp and created_at < t0), 0),
        'revenus_total', coalesce(sum(amount_xof), 0),
        'ventes', count(*) filter (where created_at >= t0),
        'ventes_prec', count(*) filter (where created_at >= tp and created_at < t0),
        'ventes_total', count(*),
        'payeurs', count(distinct user_id) filter (where created_at >= t0),
        'payeurs_total', count(distinct user_id),
        'clients_fideles', (select count(*) from (select user_id from payments where status='succeeded' and user_id <> all(adm) group by user_id having count(*) > 1) x),
        'revenus_jour', coalesce(sum(amount_xof) filter (where created_at >= date_trunc('day', now())), 0)
      ) from payments where status = 'succeeded' and user_id <> all(adm)),
    'commandes', (select jsonb_build_object(
        'en_attente', count(*) filter (where status='pending'),
        'echouees', count(*) filter (where status in ('failed','cancelled') and created_at >= t0),
        'a_verifier', count(*) filter (where status='review'),
        'creees', count(*) filter (where created_at >= t0),
        'payees', count(*) filter (where status='completed' and created_at >= t0)
      ) from orders where user_id <> all(adm)),
    'utilisateurs', jsonb_build_object(
        'total', (select count(*) from profiles where id <> all(adm)),
        'nouveaux', (select count(*) from profiles where created_at >= t0 and id <> all(adm)),
        'nouveaux_prec', (select count(*) from profiles where created_at >= tp and created_at < t0 and id <> all(adm)),
        'nouveaux_jour', (select count(*) from profiles where created_at >= date_trunc('day', now()) and id <> all(adm)),
        'actifs_jour', (select count(*) from activity_days where day = (now() at time zone 'utc')::date and user_id <> all(adm)),
        'actifs_7j', (select count(distinct user_id) from activity_days where day > (now() at time zone 'utc')::date - 7 and user_id <> all(adm)),
        'actifs_30j', (select count(distinct user_id) from activity_days where day > (now() at time zone 'utc')::date - 30 and user_id <> all(adm)),
        'actifs_periode', (select count(distinct user_id) from activity_days where day >= t0::date and user_id <> all(adm)),
        'avec_whatsapp', (select count(*) from profiles where phone is not null and phone <> '' and id <> all(adm)),
        'suspendus', (select count(*) from auth.users where banned_until is not null and banned_until > now() and id <> all(adm)),
        'via_google', (select count(*) from auth.users where raw_app_meta_data->>'provider' = 'google' and id <> all(adm)),
        'sans_credit', (select count(*) from profiles where credits <= 0 and id <> all(adm))
      ),
    'numerisations', (select jsonb_build_object(
        'lancees', count(*) filter (where created_at >= t0),
        'lancees_prec', count(*) filter (where created_at >= tp and created_at < t0),
        'reussies', count(*) filter (where status='pret' and created_at >= t0),
        'remboursees', count(*) filter (where credit_refunded and created_at >= t0),
        'abandonnees', count(*) filter (where status='analyse' and not credit_refunded and created_at >= t0 and created_at < now() - interval '1 hour'),
        'total_reussies', count(*) filter (where status='pret'),
        'points_moyens', coalesce(round(avg(points) filter (where status='pret' and created_at >= t0)), 0),
        'utilisateurs', count(distinct user_id) filter (where created_at >= t0)
      ) from designs where user_id <> all(adm)),
    'catalogue', jsonb_build_object(
        'modeles', (select count(*) from catalogue_items),
        'publies', (select count(*) from catalogue_items where published),
        'vedettes', (select count(*) from catalogue_items where featured),
        'achats', (select count(*) from purchases where created_at >= t0 and user_id <> all(adm)),
        'achats_prec', (select count(*) from purchases where created_at >= tp and created_at < t0 and user_id <> all(adm)),
        'achats_total', (select count(*) from purchases where user_id <> all(adm)),
        'credits_depenses', (select coalesce(sum(price_credits), 0) from purchases where created_at >= t0 and user_id <> all(adm)),
        'acheteurs', (select count(distinct user_id) from purchases where created_at >= t0 and user_id <> all(adm))
      ),
    'ia', (select jsonb_build_object(
        'appels', count(*),
        'echecs', count(*) filter (where not ok),
        'jetons_entree', coalesce(sum(input_tokens), 0),
        'jetons_sortie', coalesce(sum(output_tokens), 0),
        'cout_usd', round(coalesce(sum(coalesce(cost_usd, input_tokens / 1e6 * pin + output_tokens / 1e6 * pout)), 0), 4),
        'cout_reel_part', round(100.0 * count(*) filter (where cost_usd is not null) / nullif(count(*), 0)),
        'cout_tests_admin_xof', round(coalesce(sum(coalesce(cost_usd, input_tokens / 1e6 * pin + output_tokens / 1e6 * pout)) filter (where user_id = any(adm)), 0) * taux),
        'cout_xof', round(coalesce(sum(coalesce(cost_usd, input_tokens / 1e6 * pin + output_tokens / 1e6 * pout)), 0) * taux),
        'duree_moy_ms', coalesce(round(avg(duration_ms)), 0),
        'broderies', count(distinct design_id),
        'par_modele', coalesce((select jsonb_agg(jsonb_build_object('modele', m, 'appels', n)) from (select coalesce(model,'?') m, count(*) n from ai_calls where created_at >= t0 group by 1 order by 2 desc) z), '[]'::jsonb),
        'prix', jsonb_build_object('entree', pin, 'sortie', pout, 'taux', taux)
      ) from ai_calls where created_at >= t0),
    'credits', jsonb_build_object(
        'en_circulation', (select coalesce(sum(credits), 0) from profiles where id <> all(adm)),
        'emis', (select coalesce(sum(delta), 0) from credit_ledger where delta > 0 and created_at >= t0 and user_id <> all(adm)),
        'consommes', (select coalesce(-sum(delta), 0) from credit_ledger where delta < 0 and created_at >= t0 and user_id <> all(adm)),
        'par_motif', coalesce((select jsonb_agg(jsonb_build_object('motif', reason, 'total', s, 'operations', n) order by abs(s) desc) from (select reason, sum(delta) s, count(*) n from credit_ledger where created_at >= t0 and user_id <> all(adm) group by reason) z), '[]'::jsonb)
      ),
    'series', coalesce((select jsonb_agg(jsonb_build_object(
        'jour', d::date,
        'revenus', (select coalesce(sum(amount_xof), 0) from payments where status='succeeded' and user_id <> all(adm) and created_at >= d and created_at < d + interval '1 day'),
        'inscrits', (select count(*) from profiles where id <> all(adm) and created_at >= d and created_at < d + interval '1 day'),
        'actifs', (select count(*) from activity_days where day = d::date and user_id <> all(adm)),
        'numerisations', (select count(*) from designs where status='pret' and user_id <> all(adm) and created_at >= d and created_at < d + interval '1 day'),
        'achats', (select count(*) from purchases where user_id <> all(adm) and created_at >= d and created_at < d + interval '1 day'),
        'cout_ia_xof', (select round(coalesce(sum(coalesce(cost_usd, input_tokens/1e6*pin + output_tokens/1e6*pout)),0)*taux) from ai_calls where created_at >= d and created_at < d + interval '1 day')
      ) order by d) from generate_series(date_trunc('day', now()) - make_interval(days => least(p_days, 365) - 1), date_trunc('day', now()), interval '1 day') d), '[]'::jsonb),
    'packs', coalesce((select jsonb_agg(jsonb_build_object('code', cp.code, 'nom', cp.name, 'ventes', coalesce(x.n, 0), 'revenus', coalesce(x.s, 0)) order by cp.sort_order)
        from credit_packs cp left join (select o.pack_code, count(*) n, sum(p.amount_xof) s from payments p join orders o on o.id = p.order_id where p.status='succeeded' and p.user_id <> all(adm) and p.created_at >= t0 group by 1) x on x.pack_code = cp.code), '[]'::jsonb),
    'top_modeles', coalesce((select jsonb_agg(jsonb_build_object('id', ci.id, 'titre', ci.title, 'ventes', x.n, 'credits', x.s, 'apercu', ci.preview_path) order by x.n desc)
        from (select item_id, count(*) n, sum(price_credits) s from purchases where created_at >= t0 and user_id <> all(adm) group by 1 order by 2 desc limit 8) x join catalogue_items ci on ci.id = x.item_id), '[]'::jsonb),
    'pays', coalesce((select jsonb_agg(jsonb_build_object('pays', c, 'n', n) order by n desc) from (select coalesce(country, '?') c, count(*) n from profiles where id <> all(adm) group by 1) z), '[]'::jsonb),
    'alertes', jsonb_build_object(
        'webhooks_a_revoir', (select count(*) from webhook_raw_logs where needs_manual_review),
        'appels_ia_echoues_24h', (select count(*) from ai_calls where not ok and created_at >= now() - interval '1 day'),
        'commandes_a_verifier', (select count(*) from orders where status='review')
      )
  );
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_stats(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t0 timestamptz := now() - make_interval(days => p_days); x jsonb;
  adm uuid[] := array(select user_id from public.user_roles where role = 'admin');
begin
  x := jsonb_build_object(
    -- Géographie : utilisateurs, activité et argent par pays
    'par_pays', coalesce((select jsonb_agg(z order by (z->>'revenus_total')::int desc, (z->>'inscrits')::int desc) from (
        select jsonb_build_object(
          'pays', coalesce(pr.country, '?'),
          'inscrits', count(*),
          'nouveaux', count(*) filter (where pr.created_at >= t0),
          'actifs_30j', count(*) filter (where exists (select 1 from activity_days a where a.user_id = pr.id and a.day > (now() at time zone 'utc')::date - 30)),
          'payeurs', count(*) filter (where exists (select 1 from payments p where p.user_id = pr.id and p.status = 'succeeded')),
          'revenus', coalesce(sum((select sum(amount_xof) from payments p where p.user_id = pr.id and p.status = 'succeeded' and p.created_at >= t0)), 0),
          'revenus_total', coalesce(sum((select sum(amount_xof) from payments p where p.user_id = pr.id and p.status = 'succeeded')), 0),
          'numerisations', coalesce(sum((select count(*) from designs d where d.user_id = pr.id and d.status = 'pret' and d.created_at >= t0)), 0)
        ) z from profiles pr where pr.id <> all(adm) group by coalesce(pr.country, '?')) q), '[]'::jsonb),

    -- Entonnoir : parmi les inscrits de la période, combien vont jusqu'au paiement
    'entonnoir', (select jsonb_build_object(
        'inscrits', count(*),
        'actifs', count(*) filter (where exists (select 1 from activity_days a where a.user_id = pr.id)),
        'ont_numerise', count(*) filter (where exists (select 1 from designs d where d.user_id = pr.id and d.status = 'pret')),
        'ont_achete', count(*) filter (where exists (select 1 from purchases u where u.user_id = pr.id)),
        'ont_paye', count(*) filter (where exists (select 1 from payments p where p.user_id = pr.id and p.status = 'succeeded')),
        'ont_rachete', count(*) filter (where (select count(*) from payments p where p.user_id = pr.id and p.status = 'succeeded') > 1)
      ) from profiles pr where pr.created_at >= t0 and pr.id <> all(adm)),

    -- Rétention : revient-on après l'inscription ?
    'retention', jsonb_build_object(
        'j1', (select round(100.0 * count(*) filter (where exists (select 1 from activity_days a where a.user_id = pr.id and a.day >= pr.created_at::date + 1)) / nullif(count(*), 0), 1)
               from profiles pr where pr.id <> all(adm) and pr.created_at < now() - interval '1 day' and pr.created_at >= now() - interval '91 days'),
        'j7', (select round(100.0 * count(*) filter (where exists (select 1 from activity_days a where a.user_id = pr.id and a.day >= pr.created_at::date + 7)) / nullif(count(*), 0), 1)
               from profiles pr where pr.id <> all(adm) and pr.created_at < now() - interval '7 days' and pr.created_at >= now() - interval '97 days'),
        'j30', (select round(100.0 * count(*) filter (where exists (select 1 from activity_days a where a.user_id = pr.id and a.day >= pr.created_at::date + 30)) / nullif(count(*), 0), 1)
               from profiles pr where pr.id <> all(adm) and pr.created_at < now() - interval '30 days' and pr.created_at >= now() - interval '120 days')
      ),

    -- Meilleurs clients (valeur à vie)
    'top_clients', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'nom', pr.full_name, 'atelier', pr.atelier, 'pays', pr.country, 'phone', pr.phone, 'total', t.s, 'achats', t.n) order by t.s desc)
        from (select user_id, sum(amount_xof) s, count(*) n from payments where status = 'succeeded' and user_id <> all(adm) group by 1 order by 2 desc limit 10) t join profiles pr on pr.id = t.user_id), '[]'::jsonb),

    -- Heures d'activité (heure de Niamey, UTC+1) : quand les clients numérisent et paient
    'heures', coalesce((select jsonb_agg(jsonb_build_object('h', h, 'numerisations', coalesce(d.n, 0), 'paiements', coalesce(p.n, 0)) order by h)
        from generate_series(0, 23) h
        left join (select extract(hour from created_at at time zone 'Africa/Niamey')::int hh, count(*) n from designs where created_at >= t0 and user_id <> all(adm) group by 1) d on d.hh = h
        left join (select extract(hour from created_at at time zone 'Africa/Niamey')::int hh, count(*) n from payments where status = 'succeeded' and created_at >= t0 and user_id <> all(adm) group by 1) p on p.hh = h), '[]'::jsonb),

    -- Argent : nouveaux payeurs vs clients qui reviennent
    'argent_plus', (select jsonb_build_object(
        'nouveaux_payeurs', count(distinct user_id) filter (where premier >= t0),
        'revenus_rachats', coalesce(sum(amount_xof) filter (where created_at >= t0 and created_at > premier), 0)
      ) from (select p.*, min(created_at) over (partition by user_id) premier from payments p where status = 'succeeded' and user_id <> all(adm)) z)
  );
  return public.admin_stats_base(p_days) || x;
end $function$;

CREATE OR REPLACE FUNCTION public.buy_item(_user_id uuid, _item_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare price int; pub boolean; adm boolean := public.has_role(_user_id, 'admin');
begin
  if exists (select 1 from public.purchases where user_id = _user_id and item_id = _item_id) then return 'DEJA_ACHETE'; end if;
  select price_credits, published into price, pub from public.catalogue_items where id = _item_id for update;
  if not found or not pub then raise exception 'MODELE_INDISPONIBLE'; end if;
  -- L'administrateur a des crédits illimités : accès gratuit, ni débit ni vente comptée.
  if adm then
    insert into public.purchases(user_id, item_id, price_credits) values (_user_id, _item_id, 0);
    return 'OK';
  end if;
  update public.profiles set credits = credits - price, updated_at = now() where id = _user_id and credits >= price;
  if not found then raise exception 'CREDITS_EPUISES'; end if;
  insert into public.purchases(user_id, item_id, price_credits) values (_user_id, _item_id, price);
  insert into public.credit_ledger(user_id, delta, reason, ref) values (_user_id, -price, 'achat_catalogue', 'buy:' || _user_id || ':' || _item_id);
  update public.catalogue_items set sales_count = sales_count + 1 where id = _item_id;
  return 'OK';
end $function$;
