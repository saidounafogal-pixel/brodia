-- Visiteurs: ne jamais appeler has_role, dont EXECUTE est révoqué pour anon.
drop policy if exists "catalogue: lecture des modèles publiés" on public.catalogue_items;
drop policy if exists "catalogue: visiteurs et clients" on public.catalogue_items;
drop policy if exists "catalogue: administrateurs" on public.catalogue_items;
create policy "catalogue: visiteurs et clients" on public.catalogue_items for select to anon,authenticated using (published);
create policy "catalogue: administrateurs" on public.catalogue_items for select to authenticated using (public.has_role((select auth.uid()),'admin'::public.app_role));
