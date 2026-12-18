-- Recettes envoyées au Commis (Francois, 18 décembre 2026) : « Console, puis tout le monde ».
-- Une recette écrite à ajouter@lecommis.ai (fonction ajout-courriel) ou ajoutée dans la console entre dans le circuit,
-- Catalogue du Commis : recu → banque → creation → produit → publie, ou ecarte (le même circuit que La Donne et Le Fanion).
-- La fiche est préparée par un agent (console-recette-fiche) et n'arrive dans l'app que sur le geste « Publier » de Francois :
-- elle entre alors dans recettes_catalogue, que tous les foyers lisent (à côté des 25 recettes du fichier recettes.json).
-- Écriture : la console seulement (fonction console-recettes, clé de service) et ajout-courriel (clé de service).
create table if not exists public.recettes_circuit (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(nom) between 1 and 120),
  site text check (site is null or length(site) <= 1000),
  texte text check (texte is null or length(texte) <= 20000),       -- le courriel tel quel (ingrédients, étapes)
  de text check (de is null or length(de) <= 254),                   -- l'adresse de qui l'a envoyée
  foyer_id uuid references public.foyers(id) on delete set null,
  etape text not null default 'recu' check (etape in ('recu', 'banque', 'creation', 'produit', 'publie', 'ecarte')),
  fiche jsonb check (fiche is null or octet_length(fiche::text) < 60000),
  prep jsonb check (prep is null or octet_length(prep::text) < 20000),
  correction jsonb check (correction is null or octet_length(correction::text) < 5000),
  recette_id text,
  note text check (note is null or length(note) <= 2000),
  cree timestamptz not null default now(),
  maj timestamptz not null default now()
);
alter table public.recettes_circuit enable row level security;
revoke all on public.recettes_circuit from anon, authenticated;

-- Les recettes publiées : lues par tous les foyers actifs, comme les spéciaux de la semaine
create table if not exists public.recettes_catalogue (
  id text primary key check (length(id) between 1 and 80),
  fiche jsonb not null check (octet_length(fiche::text) < 60000),
  publie_le timestamptz not null default now()
);
alter table public.recettes_catalogue enable row level security;
revoke all on public.recettes_catalogue from anon, authenticated;
grant select on public.recettes_catalogue to authenticated;
drop policy if exists foyer_lecture on public.recettes_catalogue;
create policy foyer_lecture on public.recettes_catalogue for select to authenticated using (private.foyer_actif());
