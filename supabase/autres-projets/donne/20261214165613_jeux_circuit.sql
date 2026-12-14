-- Appliquée à la base d'essai du bêta de La Donne (yeunemayvjikivhykzjg) le 14 décembre 2026. À reprendre dans le dépôt de La Donne.
-- Circuit d'ajout de jeux de La Donne, géré depuis la console de L'Établi (14 décembre 2026, demande de Francois).
-- Même circuit que les Terrains du Fanion : Reçus → Banque → Création → Produits → Publiés, ou Écartés.
-- Une demande d'un organisateur (jeux_proposes) y entre à l'étape « recu »; l'équipe peut aussi y ajouter un jeu.
-- La fiche est préparée par un agent (règles reformulées, jamais copiées) et n'arrive dans l'app (table jeux, « approuve »)
-- que sur le geste « Publier » de Francois. Lecture et écriture : la console seulement (fonction console-jeux, clé de service).
create table if not exists public.jeux_circuit (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(nom) between 1 and 80),
  site text check (site is null or length(site) <= 500),
  demande uuid unique references public.jeux_proposes(id) on delete set null,
  etape text not null default 'recu' check (etape in ('recu', 'banque', 'creation', 'produit', 'publie', 'ecarte')),
  fiche jsonb check (fiche is null or octet_length(fiche::text) < 60000),
  prep jsonb check (prep is null or octet_length(prep::text) < 20000),
  correction jsonb check (correction is null or octet_length(correction::text) < 5000),
  jeu_id text,
  note text check (note is null or length(note) <= 2000),
  cree timestamptz not null default now(),
  maj timestamptz not null default now()
);
alter table public.jeux_circuit enable row level security;
revoke all on public.jeux_circuit from anon, authenticated;
grant select on public.jeux_circuit to authenticated;
-- L'équipe de La Donne peut le lire dans l'app (rien d'autre); la console passe par la clé de service.
create policy lire_equipe on public.jeux_circuit for select to authenticated using (public.est_admin());
