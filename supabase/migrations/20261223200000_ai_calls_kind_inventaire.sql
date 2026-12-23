-- Numérisation : nouvelle étape « inventaire avant dessin » journalisée.
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind = any (array['analyse','correction','fils','fils_auto','controle','localiser','inventaire','vectoriser','reconstituer','fiche','geometrie']));
