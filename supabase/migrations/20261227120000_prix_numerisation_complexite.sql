-- Prix des numérisations calculé par le système selon la complexité (décision du fondateur du 27/12/2026).
-- Lancement : 1 crédit d'acompte (start_design, inchangé, rendu en cas d'échec).
-- Téléchargement : le reste du prix calculé par le serveur depuis le DST enregistré.

-- 1. Facturation : l'acompte n'est déduit que s'il a réellement été pris ; phase de test = gratuit.
create or replace function public.facturer_design(_design_id uuid, _prix integer, _cout_usd numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid; reste integer; solde integer; acompte integer; t jsonb;
begin
  if _prix is null or _prix < 1 or _prix > 100 then raise exception 'PRIX_INVALIDE'; end if;
  select user_id into u from public.designs where id = _design_id and status = 'pret' for update;
  if u is null then raise exception 'INTROUVABLE'; end if;
  update public.designs set prix_credits = _prix, cout_usd = _cout_usd, updated_at = now() where id = _design_id;
  if exists (select 1 from public.designs where id = _design_id and paye) then
    return jsonb_build_object('prix', _prix, 'paye', true);
  end if;
  if public.has_role(u, 'admin') then
    update public.designs set paye = true where id = _design_id;
    return jsonb_build_object('prix', _prix, 'paye', true, 'admin', true);
  end if;
  t := public.brodia_phase_test(u);
  if coalesce((t->>'actif')::boolean, false) then
    update public.designs set paye = true where id = _design_id;
    return jsonb_build_object('prix', _prix, 'paye', true, 'gratuit', true);
  end if;
  acompte := case when exists (select 1 from public.credit_ledger where ref = 'num:' || _design_id) then 1 else 0 end;
  reste := greatest(0, _prix - acompte);
  update public.profiles set credits = credits - reste, updated_at = now() where id = u and credits >= reste returning credits into solde;
  if not found then
    select credits into solde from public.profiles where id = u;
    return jsonb_build_object('prix', _prix, 'paye', false, 'reste', reste, 'solde', solde);
  end if;
  if reste > 0 then
    insert into public.credit_ledger(user_id, delta, reason, design_id, ref) values (u, -reste, 'numerisation', _design_id, 'fin:' || _design_id);
  end if;
  update public.designs set paye = true where id = _design_id;
  return jsonb_build_object('prix', _prix, 'paye', true, 'solde', solde, 'debite', reste);
end $$;
revoke all on function public.facturer_design(uuid, integer, numeric) from public, anon, authenticated;
grant execute on function public.facturer_design(uuid, integer, numeric) to service_role;

-- 2. Numérisations déjà terminées : payées selon l'ancienne règle (1 crédit au lancement), accès conservé.
update public.designs set paye = true where status = 'pret' and not paye;

-- 3. Coefficients par défaut, modifiables dans l'administration.
insert into public.app_settings(key, value, updated_at)
values ('tarif_numerisation', '{"base":1,"par10kPoints":0.7,"parCouleurSup":0.5,"par100Coupes":0.4,"parEmplacementSup":1,"parDollarIA":4,"min":2,"max":20}'::jsonb, now())
on conflict (key) do nothing;
