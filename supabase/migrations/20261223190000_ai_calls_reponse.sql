-- Diagnostic des numérisations : garder la réponse brute de l'IA quand l'appel échoue.
alter table public.ai_calls add column if not exists reponse text;
comment on column public.ai_calls.reponse is 'Réponse brute de l''IA quand l''appel échoue (diagnostic des numérisations), tronquée à 200 000 caractères.';
