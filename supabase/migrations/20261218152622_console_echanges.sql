-- Console › Échanges (Francois, 18 décembre 2026) : « une seule console, plusieurs intelligences, un seul décideur ».
-- ChatGPT (par MCP) et Claude proposent, analysent et se répondent; Francois seul approuve ou refuse.
-- Propositions : idée, recommandation, cahier des charges, scénario d'animation, mandat.
-- Contributions : l'historique complet d'un dossier (proposition ou trouvaille), en ajout seulement : rien n'est réécrit.
-- Lues et écrites seulement par les fonctions « console » et « console-mcp » (clé secrète); aucun accès anon / authenticated.
create table public.console_propositions (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  auteur text not null check (auteur in ('chatgpt', 'claude', 'francois')),
  sorte text not null check (sorte in ('idee', 'recommandation', 'cahier', 'animation', 'mandat')),
  app text check (app ~ '^[a-z]{2,20}$'),
  titre text not null check (char_length(titre) between 1 and 200),
  texte text not null check (char_length(texte) between 1 and 40000),
  statut text not null default 'ouverte' check (statut in ('ouverte', 'a_approuver', 'approuvee', 'refusee', 'realisee', 'retiree')),
  decision_le timestamptz,
  decision_par uuid,
  decision_note text check (char_length(decision_note) <= 2000)
);
create table public.console_contributions (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  proposition uuid references public.console_propositions (id) on delete cascade,
  trouvaille uuid references public.console_trouvailles (id) on delete cascade,
  auteur text not null check (auteur in ('chatgpt', 'claude', 'francois')),
  sorte text not null check (sorte in ('commentaire', 'analyse', 'objection', 'recommandation', 'avancement', 'decision')),
  texte text not null check (char_length(texte) between 1 and 20000),
  check ((proposition is not null) <> (trouvaille is not null))
);
create index console_propositions_statut on public.console_propositions (statut, maj desc);
create index console_contributions_proposition on public.console_contributions (proposition, cree);
create index console_contributions_trouvaille on public.console_contributions (trouvaille, cree);
alter table public.console_propositions enable row level security;
alter table public.console_contributions enable row level security;
revoke all on public.console_propositions, public.console_contributions from anon, authenticated;
