-- Rattrapage des paiements Chariow toutes les 10 minutes (à mettre à jour avec le nouveau domaine).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('chariow-reconcile','*/10 * * * *',$$select net.http_post(url:='https://brodia.saidounafogal.workers.dev/api/public/chariow/reconcile',headers:='{"content-type":"application/json"}'::jsonb,body:='{}'::jsonb)$$);
