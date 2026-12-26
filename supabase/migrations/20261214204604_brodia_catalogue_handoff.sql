-- Transit des fichiers commerciaux, jamais accessibles aux clients.
create table if not exists public.brodia_catalogue_handoff (
 reference text primary key check(reference ~ '^BRD-[0-9]{3,8}$'),
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'version'='1'),
 created_at timestamptz not null default now()
);
alter table public.brodia_catalogue_handoff enable row level security;
revoke all on public.brodia_catalogue_handoff from public, anon, authenticated;
grant select, insert, update, delete on public.brodia_catalogue_handoff to service_role;
comment on table public.brodia_catalogue_handoff is 'Transit privé des lots d’import catalogue. Aucun accès anon/authenticated. Supprimer le lot après import vérifié.';
