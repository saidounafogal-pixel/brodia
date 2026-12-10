-- A appliquer avant d'utiliser l'import de fichiers maîtres.
-- Seul le serveur service_role peut accéder aux fichiers ; les liens signés
-- sont générés après vérification de l'achat. Aucun changement de crédits.
insert into storage.buckets (id, name, public, file_size_limit)
values ('catalogue-maitres','catalogue-maitres',false,1000000)
on conflict (id) do update set public=false, file_size_limit=1000000;

-- Une politique restrictive bloque même une ancienne politique permissive générale.
drop policy if exists "catalogue_maitres_serveur_uniquement" on storage.objects;
create policy "catalogue_maitres_serveur_uniquement"
on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'catalogue-maitres')
with check (bucket_id <> 'catalogue-maitres');
