-- Console › Développement (Francois, 18 décembre 2026) : la réponse du matin à « on fait quoi », gardée avec sa date.
-- Lue et écrite seulement par la fonction « console » (clé secrète), pour le propriétaire de la console.
create table public.console_developpement (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  texte text not null check (char_length(texte) between 1 and 20000),
  par text not null default 'Claude' check (char_length(par) between 1 and 80)
);
create index console_developpement_cree on public.console_developpement (cree desc);
alter table public.console_developpement enable row level security;
revoke all on public.console_developpement from anon, authenticated;
