-- En cours › « Produire » (Francois, 18 décembre 2026) : la file de travail des tâches qu'une session Claude peut faire seule.
-- La console ajoute une demande; la tâche planifiée « Produire les tâches » la prend, la fait sans rien publier, puis la marque prête.
-- Publication, base de données et dépenses attendent toujours le oui de Francois. Lue et écrite par la fonction console (clé secrète) et la tâche planifiée.
create table public.console_production (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  liste text not null check (liste ~ '^[a-z]{2,20}$'),
  tache text not null check (char_length(tache) between 3 and 1000),
  ou text check (char_length(ou) <= 200),
  taille text check (char_length(taille) <= 40),
  statut text not null default 'demandee' check (statut in ('demandee','en_cours','prete','bloquee','faite','annulee')),
  demande_par uuid,
  debut timestamptz,
  fin timestamptz,
  resume text check (char_length(resume) <= 4000),
  attend text check (char_length(attend) <= 1000),
  branche text check (char_length(branche) <= 200)
);
create unique index console_production_une_active on public.console_production (liste, lower(tache)) where statut in ('demandee','en_cours','prete','bloquee');
create index console_production_statut on public.console_production (statut, cree);
alter table public.console_production enable row level security;
revoke all on public.console_production from anon, authenticated;
