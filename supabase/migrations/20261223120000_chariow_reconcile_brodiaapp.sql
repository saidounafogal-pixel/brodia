-- Rapprochement Chariow : appel sur le nouveau domaine principal brodiaapp.com.
select cron.schedule('chariow-reconcile','*/10 * * * *',$$select net.http_post(url:='https://brodiaapp.com/api/public/chariow/reconcile',headers:='{"content-type":"application/json"}'::jsonb,body:='{}'::jsonb)$$);
