-- Le catalogue client montre par défaut les tenues portées (mockups) ; l'atelier peut passer aux broderies seules.
alter table public.ateliers alter column mode_catalogue set default 'tenues';
update public.ateliers set mode_catalogue='tenues' where mode_catalogue='les_deux';
