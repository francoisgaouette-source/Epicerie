-- Boîte à idées de L'Établi (letabli.ai, section « Une idée pour L'Établi? »).
-- Projet Supabase « HoldingAI Compte » (wwakxuzuhmdmweluafiz). À appliquer seulement avec l'accord de Francois.
-- Les visiteurs peuvent DÉPOSER une idée (sans compte) ; personne ne peut lire les idées par l'API publique.
-- Francois les lit dans la console (ou dans Supabase).

create table public.idees (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  probleme text not null check (char_length(probleme) between 20 and 2000),
  contexte text not null default '' check (char_length(contexte) <= 1000),
  frequence text not null default '' check (frequence in ('', 'chaque jour', 'chaque semaine', 'chaque mois', 'quelques fois par année')),
  solution_actuelle text not null default '' check (char_length(solution_actuelle) <= 1000),
  prenom text not null default '' check (char_length(prenom) <= 60),
  courriel text not null default '' check (courriel = '' or (char_length(courriel) <= 200 and courriel ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  visibilite text not null default 'privee' check (visibilite in ('privee', 'publiable')),
  statut text not null default 'recue' check (statut in ('recue', 'a_explorer', 'en_validation', 'en_developpement', 'disponible', 'non_retenue')),
  source text not null default 'letabli.ai' check (char_length(source) <= 60)
);

alter table public.idees enable row level security;

-- Déposer seulement : le statut reste « reçue » au dépôt.
create policy deposer on public.idees for insert to anon, authenticated
  with check (statut = 'recue');

revoke all on public.idees from anon, authenticated;
grant insert (probleme, contexte, frequence, solution_actuelle, prenom, courriel, visibilite, source) on public.idees to anon, authenticated;
