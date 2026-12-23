-- Numérisation : échec après validation du dessin, journalisé avec le dessin pour le reproduire.
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind = any (array['analyse','correction','fils','fils_auto','controle','localiser','inventaire','vectoriser','reconstituer','fiche','geometrie','echec']));
