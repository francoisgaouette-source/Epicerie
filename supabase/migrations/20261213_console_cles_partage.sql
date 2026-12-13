-- Bouton de partage « L'Établi » (raccourci Apple sur l'iPhone et l'iPad) : la clé qui permet d'envoyer une trouvaille sans courriel.
-- Ajout seulement : aucune donnée existante n'est modifiée.
-- On ne garde que l'empreinte de la clé (SHA-256) : la clé elle-même n'est montrée qu'une fois, dans la console.
create table if not exists public.console_cles_partage (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  admin uuid not null,
  empreinte text not null unique check (empreinte ~ '^[0-9a-f]{64}$'),
  fin text not null check (length(fin) between 1 and 8),
  annulee timestamptz,
  utilisee timestamptz
);
create index if not exists console_cles_partage_admin on public.console_cles_partage (admin) where annulee is null;
-- Lue et écrite seulement par les fonctions de la console (clé de service) : aucune politique, donc aucun accès direct.
alter table public.console_cles_partage enable row level security;
revoke all on public.console_cles_partage from anon, authenticated;
comment on table public.console_cles_partage is 'Clés du raccourci « L''Établi » (menu Partager) : une seule active par compte de la console. Empreinte seulement.';
